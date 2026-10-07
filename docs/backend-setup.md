# BoshPlus backend: accounts and cloud sync

What this is: real accounts (Clerk) and a database (Supabase Postgres) so a student's progress, mistakes, settings and
(optionally) saved chats follow them to a new phone. The AI routes (tutor, scan, voice) already ran on the server; they
now also know *which student* is asking, so limits count per account.

## What is built, and what is not

| Layer | Status |
|---|---|
| Server: checks a student's Clerk login (`src/server/auth.ts`) | Built, tested (forged, edited, expired and wrong-algorithm tokens are refused) |
| Server: `/api/sync` (read, save, delete one document, delete the account) | Built, tested |
| Database: `supabase/migrations/0001_user_data.sql` | Built, tested on a real Postgres (`npm run test:db`) |
| App: merge rules, sync engine, retry/backoff, account switching, wipe on sign-out | Built, tested (including two simulated phones edited and cut off at random) |
| End to end: real client code, real server routes, real SQL | Verified locally with the stand-in stack below |
| **App: Clerk sign-up / log-in / log-out / delete-account screens** | **Not built yet.** Needs your Clerk key to test against. The current sign-up is still the placeholder. |
| **App: starting the sync after sign-in, "Back up my chats" switch, "Last synced" line** | **Not built yet** (the code exists: `startSync()` in `src/sync`; it waits for the sign-in screens) |
| Premium checked on the server, payments | Not started |

Until the sign-in screens exist the app behaves exactly as before; nothing syncs.

## What you need to do (about 20 minutes)

### 1. Supabase (the database)
1. Create a project at https://supabase.com (free tier is fine). Pick a region close to your students.
2. Open **SQL Editor**, paste the whole of `supabase/migrations/0001_user_data.sql`, run it.
3. **Project Settings > API Keys**: copy the **Project URL** and the **secret key** (`sb_secret_...`).
   The secret key is a password for the whole database: it goes only on the server, never in the app, never in git.

### 2. Clerk (the logins)
1. Create an application at https://dashboard.clerk.com. Turn on **Email** and **Password** sign-in. Keep **email verification code** on.
2. **API keys**: copy the **Publishable key** (`pk_test_...`). It is public.
3. Optional but recommended: on the same page, *Show JWT public key* and copy the PEM (`CLERK_JWT_KEY`): the server then
   checks logins without any network call. For **account deletion** to also remove the login from Clerk, copy the
   **Secret key** (`sk_test_...`) as `CLERK_SECRET_KEY` (server only). Without it, "Delete my account" still erases all the
   student's data, and the login itself stays until you remove it in the Clerk dashboard.

### 3. Put the keys in place
Local development: copy `.env.example` to `.env.local` (already git-ignored) and fill in:

```
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
# optional
CLERK_JWT_KEY=
CLERK_SECRET_KEY=
```

Production (EAS Hosting): add the same variables in the hosting environment (see `docs/deploy.md`). Only the publishable
key starts with `EXPO_PUBLIC_`; the others are server-only.

## Trying the backend without any account

`scripts/backend/local-stack.mjs` runs a real Postgres on your computer behind the same interface Supabase has, and makes
its own login keys. It prints the environment to start the app's server with. With the server running on port 8090:

```bash
node scripts/backend/local-stack.mjs                     # terminal 1: prints the environment for terminal 2
# terminal 2: start the app's server with that environment (the script prints the exact command)
SYNC_E2E_URL=http://localhost:8090 SYNC_E2E_KEYS=/path/printed/by/the/script.json npx jest src/__tests__/sync-e2e.test.ts
```

Other tests: `npx jest` (everything except the end-to-end one) and `npm run test:db` (the SQL).

## How sync works (short)

- One JSON document per student per area: `profile`, `progress`, `mistakes`, `settings`, and `chats` (only when the student turns the backup on).
- A save names the version it was based on. If another phone saved first the server answers 409 with its copy, and the app merges and tries again. Two phones can never silently overwrite each other.
- Merge rules (`src/sync/merge.ts`): progress only grows (XP, lessons, best scores take the higher side); mistakes and chats use a three-way merge so something deleted on one phone is not brought back by another; settings are merged per field, and a new phone takes the account's values.
- Not synced on purpose: AI consent and analytics choices (agreed per phone), the chat-backup switch, and Premium.
- Signing out saves first, then removes the student's data from the phone. A different account signing in on the same phone also starts from a clean slate, so nobody sees another student's data.

## Things to know

- **XP from two phones is not added together.** Each phone's total is its own running count, so the merge keeps the higher one. If a student earns XP offline on two phones at the same time, the smaller amount is absorbed. (Adding them properly needs per-phone counters; worth doing if this matters in practice.)
- **Chats are opt-in**, because they can hold personal details and students may be minors. When the switch goes off, the chats are deleted from the server.
- **Privacy policy**: with accounts, you store emails (in Clerk) and learning data (in Supabase). Update the in-app consent text and publish a privacy policy page before real students sign up. App stores require an in-app account-deletion option; the server side for it exists (`DELETE /api/sync`).
- **Security**: only the server talks to Supabase (with the secret key); the database refuses everyone else. The student is always whoever the verified login says, never anything the request claims.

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
| App: Clerk sign-up (with emailed code), log-in (new-phone code, forgotten password), log-out, delete account | Built. The decisions are tested with scripted stand-ins for Clerk (`src/auth/flows.ts`, `src/__tests__/auth-flows.test.ts`), and the compiler checks they fit Clerk's real types. **Not yet tried against a real Clerk account**: see "Trying it on a phone" below. |
| App: sync starts after sign-in, "Restoring your progress" on a new phone, "Back up my chats" switch, "Backed up ..." line, "Back up now" | Built (Settings > Your account) |
| Student forum (Profile > Community > Student Forum): `/api/community`, `supabase/migrations/0002_community.sql`, safety check in `src/server/community-safety.ts` | Built, tested on a real Postgres and end to end against the stand-in stack with the real Gemini check. Needs step 1b below on your Supabase. |
| Weekly League (Profile > Community > Weekly League): `/api/league`, `supabase/migrations/0003_league.sql` | Built, tested on a real Postgres and end to end against the stand-in stack. Opt-in: a student is listed only after tapping Join. Needs step 1c below on your Supabase. |
| Premium decided by the server: `/api/premium`, `supabase/migrations/0004_entitlements.sql` | Built, tested on a real Postgres and end to end against the stand-in stack. The app cannot switch Premium on; the owner grants it by hand (see "Giving someone Premium" below). Needs step 1d. |
| Website forms (waitlist, newsletter, contact, donations log): `website/lib/server/storage.ts`, `supabase/migrations/0012_website.sql` | Built, tested on a real Postgres. The website uses the same Supabase project: put `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `website/.env.local` (and in the website's Vercel project) and run 0012. The stats card's live numbers (students learning, questions answered: totals only) need 0013. |
| Taking payment (MTN MoMo / Orange Money) | Not started: needs a payment provider account |

Without `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` the app behaves exactly as it did before accounts: the old placeholder sign-up and
log-in run, and nothing syncs. With the key, the real screens replace them (the Google/Apple placeholder buttons disappear).

## Check your setup any time

```bash
npm run check:setup
```

It reads `.env.local` and tells you, with ticks and crosses, which keys are missing and which database migrations (0001 to 0013) have not
been run on your Supabase, and what to do about each. It only reads (it calls one harmless read-only function per migration) and never
prints a key.

## What you need to do (about 20 minutes)

### 1. Supabase (the database)
**Quickest:** open **SQL Editor**, paste the whole of `supabase/setup-all.sql` (every migration below, in order, in one file) and press Run. It is safe
to run again, so run it whenever a new migration is added. (After changing a migration, rebuild it: `node scripts/backend/build-setup-sql.mjs`.)
The numbered steps below do the same thing one file at a time; they must go in order, and each stops with a clear message if an earlier one is missing.

1. Create a project at https://supabase.com (free tier is fine). Pick a region close to your students.
2. Open **SQL Editor**, paste the whole of `supabase/migrations/0001_user_data.sql`, run it.
   1b. Then run **`supabase/migrations/0002_community.sql`** the same way (it needs 0001 first). It adds the student forum: posts, replies,
   likes and reports. Until you do, the forum shows an error instead of posts and everything else keeps working. It is safe to run twice.
   1c. Then run **`supabase/migrations/0003_league.sql`** the same way (it needs 0001 first, and adds no tables: it reads the progress,
   profile and settings that already sync). Until you do, the League shows an error and everything else keeps working. Safe to run twice.
   1d. Then run **`supabase/migrations/0004_entitlements.sql`** the same way (needs 0001 first). Until you do, the app treats everyone as a
   free student. Safe to run twice.
   1e. Then run **`supabase/migrations/0006_sync_revision.sql`** the same way (needs 0001 first). It lets a student's review schedule (spaced repetition) follow them to a new phone. Until you do, the schedule
   stays on the phone it was made on, and everything else keeps working. Safe to run twice.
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

## Trying it on a phone (the part only you can do)

I cannot create accounts or log in against your real Clerk project, so this is what to try, in order. Restart the dev
server first (`npx expo start --go --lan`) so the server routes pick up the Supabase keys from `.env.local`.

1. **Create an account**: finish onboarding, use a real email you can open. You should get a 6-digit code by email; enter it. You land on Home with your XP.
2. **Check the database**: in Supabase > Table Editor > `user_data`, a few rows (`profile`, `progress`, ...) should appear within about ten seconds.
3. **Profile > Settings > Your account** should say "Backed up just now".
4. **New phone**: log out (Settings > Your account > Log out), then log in again with the same email and password. Expect "Restoring your progress...", then Home with the same XP and mistakes. A phone Clerk has not seen before asks for an emailed code first.
5. **Wrong password**: the message must be the same whether the email has an account or not.
6. **Forgot password**: use a real email; check the code, set a new password, and you are logged in.
7. **Offline**: turn on airplane mode, earn some XP, open Settings: it should say there is no connection. Turn it off and tap "Back up now".
8. **Delete my account**: only on a test account. The rows in `user_data` must disappear. Without `CLERK_SECRET_KEY` on the server the app tries to remove the login from the phone's side; if your Clerk dashboard does not allow students to delete their own account (User & authentication > Account deletion), the login stays and the app says so.

Things to know about the first run:
- If the account already has a login but no saved profile (someone created it and quit before finishing), signing in sends them through the setup questions and then saves the profile without asking for a second sign-up.
- iOS may keep the Clerk login in the Keychain after the app is deleted. A reinstalled app can therefore start signed in but empty; it then restores from the account by itself.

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

## Giving someone Premium (until payments exist)

A student asks from the Premium screen ("Ask for early access" opens an e-mail that already contains their account id). In the Supabase
**SQL Editor** run, with their id (also in the Clerk dashboard under Users):

```sql
select public.entitlement_grant('user_2abc...', 30, 'manual', 'beta tester');   -- 30 more days (granting again adds up)
select public.entitlement_grant('user_2abc...', null, 'manual', 'founder');      -- no end date
select public.entitlement_get('user_2abc...');                                    -- look
select public.entitlement_revoke('user_2abc...');                                 -- take it away at once
```

The app notices within moments of opening the Premium screen, or the next time it comes to the front. Premium keeps working offline until
its end date. Deleting an account deletes its Premium record too. The app cannot grant itself Premium: it only asks `/api/premium`.

## HND past papers (real papers, reviewed)

Run `supabase/migrations/0008_hnd_bank.sql` (it is in `setup-all.sql`). The scanned papers are read, reviewed and published with the
Python tool in `services/hnd-bank` (see its README); students browse them in the app (Past Questions → "Real HND past papers",
HND students only) through `/api/hnd`. PDF downloads need the PDF service running (`HND_PDF_SERVICE_URL`, `HND_SERVICE_SECRET`)
and are Premium-only unless `HND_PDF_REQUIRES_PREMIUM=false`.

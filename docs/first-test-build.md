# Your first test build (Android)

Goal: an app file that a handful of real students can install on their Android phones, talking to a real server, with real
accounts. It is a **test build**, not a store release: nothing is submitted to Google Play, and no store account is needed.

Everything here is done from your own computer, with your own Expo account. Nothing in this guide needs a password to be
shared with anyone.

## What is already done

- The app's ID is `com.boshplus.app` (iPhone and Android). Do not change it after you publish anywhere.
- `eas.json` has three build profiles: `development`, `preview` (the test build: an installable `.apk`) and `production`.
- The `preview` profile carries the public Clerk key, so the app uses real accounts. A cloud build **stops with a clear
  message** if the Clerk key or the server address is missing (`scripts/check-build-env.js`), instead of giving you an app
  that silently has a login that does not check passwords, or AI features with nowhere to go.
- Reminder notifications have their Android icon (`assets/images/notification-icon.png`).
- `npx expo-doctor` passes all 21 checks.

## Steps

### 1. Create the Expo project (once)

```bash
npx eas-cli whoami          # check you are logged in, and as whom
npx eas-cli init            # choose the Expo account that should own BoshPlus
```

`init` adds a project to that account and writes its ID (and the owner) into `app.json`. Commit that change.

### 2. Give the server its keys

The AI features and cloud sync run on a server (EAS Hosting). It needs the keys that are in your `.env.local`. This script
copies them for you, so you never paste a secret:

```bash
scripts/set-server-env.sh --dry-run     # shows what it WOULD set; prints no values
scripts/set-server-env.sh               # sets them for real
```

EAS Hosting only accepts "plaintext" and "sensitive" variables (not "secret"), so keys are stored as *sensitive*.
Two optional extras are worth adding to `.env.local` first (see `.env.example`):

- `CLERK_SECRET_KEY`: without it, "Delete my account" erases a student's data but not their login.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: free at https://upstash.com. Without them the daily limits reset whenever the
  server restarts. Fine for a few testers, not for a launch.

### 3. Put the server online

```bash
npx expo export --platform web
npx eas-cli deploy --environment production --prod
```

The first time, it asks for a name for your address. If you choose `boshplus`, your server is `https://boshplus.expo.app`.
Check that it answers (a login is required, so a refusal is the *good* answer):

```bash
curl -i https://boshplus.expo.app/api/sync        # expect: HTTP 401 ... "unauthorized"
```

A `503` or `500` instead means a variable from step 2 is missing: open the deployment's logs in the Expo dashboard.

### 4. Tell the app where its server is

In `app.json`, give the `expo-router` plugin your address:

```json
["expo-router", { "origin": "https://boshplus.expo.app" }]
```

Replace the plain `"expo-router"` entry in `plugins` with that line. Commit it.

### 5. Build

```bash
npx eas-cli build --profile preview --platform android
```

The first time it offers to generate an Android signing key: say yes (Expo keeps it for you). It takes about 10 to 20 minutes.
At the end you get a link and a QR code. Open the link on an Android phone to download the `.apk` and install it (Android asks
to allow installs from your browser once).

### 6. Try it yourself first

| Check | Expect |
|---|---|
| Open the app, create an account with a real email | A 6-digit code arrives; after entering it you reach Home |
| Ask Professor Ollie a question | An answer arrives (this proves the server and the Gemini key) |
| Scan a question with the camera | Text is read from the photo |
| Switch on Settings → Study → Study reminder | Android asks to allow notifications; a time can be chosen |
| Log out, log back in | "Restoring your progress", and your XP is back |
| Look in Supabase → Table Editor → `user_data` | Rows for your account |

Then send the link to your first few students.

## If something goes wrong

- **The build stops at the start with a numbered list.** That is the safety check doing its job: do what each line says.
- **The app opens but the AI says it cannot connect.** The `origin` in `app.json` is missing or wrong, or the server's keys are
  missing. Rebuild after fixing `origin`; keys only need a redeploy (step 3).
- **Sign-up works in Expo Go but not in the installed app.** In the Clerk dashboard, open *Native applications* and add the
  Android app (package `com.boshplus.app`).
- **You changed a server file** (anything under `src/app/api`, `src/server`): redeploy with step 3. The phone app needs a new
  build only when app screens change.

## What this test build is not

- It uses your Clerk **development** instance. That is fine for a few testers; Clerk limits development instances and says
  not to use them for real launches. Before a wider launch, create a Clerk **production** instance (it needs a domain you own) and put its
  `pk_live_...` key in the `production` profile.
- It is not on Google Play. For the store you need a Google Play developer account (a one-time fee) and the `production`
  profile, which makes an `.aab`.
- It has no automatic updates: every change to the app means a new build for testers.

# Deploying BoshPlus

The app talks to server routes (`/api/tutor`, `/api/ocr`, `/api/transcribe`, `/api/speak`, `/api/practice`, and `/api/sync` for accounts: see `docs/backend-setup.md`). They hold the AI key, so they must run on a server you control, not inside the app. On your Mac they run inside `npx expo start`; for real students they have to be hosted. Expo's own option is EAS Hosting.

## 1. Host the API routes

```bash
npx expo export --platform web      # builds the web app and the server code into dist/
npx eas-cli login                   # once; needs your Expo account
npx eas-cli deploy                  # prints a preview URL; add --prod for the production deployment
```

`app.json` already sets `web.output` to `server`, which is what API routes need.

**Server secrets.** The server does not read `.env` files by itself in production. Add the variables from `.env.example` in the EAS Hosting environment settings (see https://docs.expo.dev/eas/hosting/): at minimum `GEMINI_API_KEY`, plus `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` and `AI_DAILY_BUDGET`, and for accounts `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (see `docs/backend-setup.md`). Without Redis the per-device limits live in memory and reset whenever the server restarts.

## 2. Point the app at the server

In `app.json`, set the `origin` of the expo-router plugin to your deployed URL, then build the app. Relative calls such as `fetch('/api/tutor')` then go to that server in production builds:

```json
["expo-router", { "origin": "https://your-app.expo.app" }]
```

BoshPlus's server is at **https://boshplus.expo.app** (production deployment on EAS Hosting), and `app.json` points there. During development the dev server is used whatever the `origin` says.

## 3. Build and release

```bash
npx eas-cli build --profile production --platform all
npx eas-cli submit --platform all
```

You will be asked to configure `eas.json` and your Apple / Google developer accounts the first time.

**For a first test with a few real students, follow `docs/first-test-build.md`**: it takes you through an Android test build step by step (no store account needed), and `eas.json` and the app ID are already set up for it.

## Study reminders

Study reminders and streak alerts are **local notifications**: the phone schedules and shows them itself, so they need no server, no push tokens and no Apple or Google push setup. They work in Expo Go and in store builds, and they are off until a student switches them on in Settings → Study (the first switch asks the phone for permission).

- **Android store builds:** add the `expo-notifications` plugin to `app.json` with a 96x96 all-white PNG with a transparent background as `icon` and a `color`; without it Android may show a plain grey square instead of the BoshPlus mark. Plugin options: https://docs.expo.dev/versions/v57.0.0/sdk/notifications/
- **After installing a library that has native code while the dev server is running** (this happened with `expo-notifications`), restart it with `npx expo start --clear` and fully reload the app. Hot reload can only load part of the new library and fails with `Requiring unknown module`; the app then behaves as if the library were missing.
- **Testing a reminder quickly:** reminders are planned in `src/reminders/plan.ts` and scheduled in `src/reminders/index.ts`. In development the terminal prints `[reminders] scheduled: ...` after a change.

## Before real students use it

These are not done yet and need your decision or your accounts:

| Item | Why it matters |
|---|---|
| **Real accounts (Clerk + Supabase)** | Built and tested: sign-up, log-in, password reset, cloud sync, log out and delete account. Before launch: (1) create a **production** Clerk instance (the app currently uses a development one) and put its keys in the build and server environments; (2) set `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` in the EAS build environment, because **a build without it silently ships the old placeholder login, which does not check passwords**; (3) add `CLERK_SECRET_KEY` to the server so "Delete my account" also removes the login. Follow `docs/backend-setup.md`. |
| **Paid Gemini key** | On Google's free tier, prompts, photos and voice notes may be used to improve Google's products. Students may be minors. |
| **Privacy policy and terms** | They exist inside the app (`src/legal/documents.ts`, opened from Settings and the sign-up screen) and describe what the app does today, but they were written by an AI assistant: have a qualified person review them, particularly for students aged 13 to 17. The app stores also want a public web page. Update the text in the same change whenever what the app collects changes. |
| **Redis counters** | Required for the limits to hold on a hosted server. |
| **French review** | The French interface text was written by an AI assistant and needs a native speaker's review. |
| **Content** | Lessons and questions need subject-expert review; only A Level Maths has lessons. |

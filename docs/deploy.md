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

(During development the dev server is used, so leave `origin` unset until you have a URL.)

## 3. Build and release

```bash
npx eas-cli build --profile production --platform all
npx eas-cli submit --platform all
```

You will be asked to configure `eas.json` and your Apple / Google developer accounts the first time.

## Before real students use it

These are not done yet and need your decision or your accounts:

| Item | Why it matters |
|---|---|
| **Real accounts (Clerk + Supabase)** | The server side is built and tested (login checking, `/api/sync`, the database); the sign-up / log-in screens are not yet. Sign-in is still a placeholder: the password is not checked and progress lives only on the phone. Follow `docs/backend-setup.md`. The AI routes already count limits per account once a student's login token is sent. |
| **Paid Gemini key** | On Google's free tier, prompts, photos and voice notes may be used to improve Google's products. Students may be minors. |
| **Privacy policy** | The in-app consent text (`consent.body` in `src/i18n/strings.ts`) is a draft. Have it reviewed, and publish a policy page for the app stores. |
| **Redis counters** | Required for the limits to hold on a hosted server. |
| **French review** | The French interface text was written by an AI assistant and needs a native speaker's review. |
| **Content** | Lessons and questions need subject-expert review; only A Level Maths has lessons. |

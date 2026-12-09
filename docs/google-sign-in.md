# Google sign-in on Android: the phone's own account picker

On Android, "Continue with Google" can use the phone's account picker instead of a browser page. The picker is a sheet over the app: the student taps their account and the app makes one request to Clerk. The browser way loads several pages from Clerk and Google first, which is slow on a phone network.

The code is in `src/auth/useSocialSignIn.ts`. The picker is used only when all three of these are true:

- the phone runs Android,
- the app is a real build (Expo Go doesn't include the module),
- `EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID` is set.

Otherwise, and on any phone where the picker can't be used (no Google account or Play services, or the Google setup is wrong), the browser sign-in runs as before. iPhones always use the browser.

Google sign-in needs Google keys of our own for this. A real app needs them before launch anyway: Clerk's shared keys only work on a development Clerk instance.

## 1. Google Cloud Console

Go to https://console.cloud.google.com, then create a project (e.g. "BoshPlus") or pick one.

1. **OAuth consent screen** (Google Auth Platform → Branding): app name BoshPlus, support email, logo if you like. Under Audience, choose External. Add your own Google address as a test user until the app is published.
2. **Credentials → Create credentials → OAuth client ID**, three times:
   - **Web application.** Name it "BoshPlus web (Clerk)". Under Authorized redirect URIs, paste the redirect URI that Clerk shows in step 2 below. Copy the **Client ID** and **Client secret**.
   - **Android.** Package name `com.boshplus.app`. For the SHA-1 fingerprint, see "Fingerprints" below. Make one Android client per signing key: the debug key, the EAS key, and the Play Store key.
   - **iOS** (optional, not used yet). Bundle ID `com.boshplus.app`.

## 2. Clerk Dashboard

1. Go to **Configure → SSO connections → Google**, or add it under "For all users".
2. Turn on **Enable for sign-up and sign-in** and **Use custom credentials**.
3. Copy the **Authorized Redirect URI** shown there into the Google *Web* client (step 1).
4. Paste the Web **Client ID** and **Client secret** and save.
5. Go to **Configure → Native applications → Android**. Add package name `com.boshplus.app` and the **SHA-256** fingerprint of each signing key.
6. Keep `boshplus://sso-callback` in the allowed redirect URLs. iPhones and the browser fallback still use it.

## 3. The app

Add the Web client ID to `.env.local`. It's public by design: Google writes it into the sign-in token as the "audience".

```
EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
```

For EAS builds, put the same variable in `eas.json` under `build.<profile>.env`, or add it as an EAS environment variable.

Then make an Android build. Expo Go can't show the picker:

```bash
npx expo run:android --device
```

or `npx eas-cli@latest build --platform android --profile preview`.

## Fingerprints

- **Local build** (`npx expo run:android`). It's signed with `android/app/debug.keystore`, which exists after prebuild:
  ```bash
  keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android
  ```
- **EAS build.** Run `npx eas-cli@latest credentials -p android` and open the build profile's keystore. It shows SHA-1 and SHA-256.
- **Play Store.** In Play Console go to Test and release → App integrity → App signing key certificate.

The Android OAuth client in Google needs SHA-1. Clerk's Android native application needs SHA-256.

## If it goes wrong

- Clerk answers `google_one_tap_token_invalid`: the Client ID in `.env.local` must be the *Web* one, and it must match the one saved in Clerk. The app then falls back to the browser, and a development build prints `[auth] Google account picker unusable (...)` in the terminal.
- The picker says the developer setup is wrong, or shows nothing: the Android client's package name or SHA-1 doesn't match the build that's installed.

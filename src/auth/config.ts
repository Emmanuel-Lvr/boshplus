/**
 * Whether real accounts are switched on. They are when the app was built with a Clerk publishable key
 * (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in .env.local); without one the app keeps its placeholder sign-in, so everything
 * still runs on a fresh checkout. The key is public: it ends up inside the app by design.
 *
 * Server-side rendering (the web build's first pass) has no device storage, so accounts stay off there.
 */
export const CLERK_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ?? '';

export const accountsEnabled: boolean = CLERK_PUBLISHABLE_KEY.startsWith('pk_') && typeof window !== 'undefined';

/**
 * The Google "Web application" client ID from Google Cloud (EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID in .env.local). With it,
 * an Android build signs in with Google through the phone's own account picker instead of a browser page. Public by design:
 * it is the "audience" Google writes into the sign-in token, not a secret.
 */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';

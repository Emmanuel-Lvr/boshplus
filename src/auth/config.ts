/**
 * Whether real accounts are switched on. They are when the app was built with a Clerk publishable key
 * (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in .env.local); without one the app keeps its placeholder sign-in, so everything
 * still runs on a fresh checkout. The key is public: it ends up inside the app by design.
 *
 * Server-side rendering (the web build's first pass) has no device storage, so accounts stay off there.
 */
export const CLERK_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ?? '';

export const accountsEnabled: boolean = CLERK_PUBLISHABLE_KEY.startsWith('pk_') && typeof window !== 'undefined';

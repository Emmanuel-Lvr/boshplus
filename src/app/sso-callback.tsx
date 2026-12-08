import { useRouter } from 'expo-router';
import { useEffect } from 'react';

/**
 * Google and Apple sign-in come back to `boshplus://sso-callback`. The browser sheet normally catches that link itself
 * (see src/auth/useSocialSignIn.ts), but some Android phones also hand it to the app, which would show "page not found".
 * This screen catches it and steps straight back to where the student was; the sign-in itself finishes on that screen.
 */
export default function SsoCallback() {
  const router = useRouter();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);
  return null;
}

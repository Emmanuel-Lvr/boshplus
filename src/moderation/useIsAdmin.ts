import { useEffect, useState } from 'react';

import { getAuthProvider } from '@/sync/auth';
import { moderationApi, type ModerationApi } from './api';

/** True only for the owner. Asks the server once; anyone who is not signed in is not asked (and so never an owner). */
export function useIsAdmin(api: ModerationApi = moderationApi): boolean {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (!getAuthProvider()?.userId()) return;
    let stale = false;
    api.isAdmin().then(
      (yes) => {
        if (!stale) setAdmin(yes);
      },
      () => undefined,
    );
    return () => {
      stale = true;
    };
  }, [api]);
  return admin;
}

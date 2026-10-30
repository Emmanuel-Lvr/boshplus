import { useCallback, useEffect, useRef, useState } from 'react';

import { t } from '@/i18n';
import { NotificationsError, notificationsApi, type NotificationJson, type NotificationsApi } from './api';
import { useUnreadStore } from './unread';

interface Loaded {
  items: NotificationJson[];
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
}

const asError = (e: unknown): NotificationsError => (e instanceof NotificationsError ? e : new NotificationsError(0, 'offline', t('notifications.offline')));

/**
 * The student's inbox. It loads the newest page when opened and pages on with `loadMore`. Opening a notification, marking all
 * read, deleting one and clearing change the list on screen at once and tell the server in the background; if the server
 * refuses, the list is reloaded so the screen never drifts from the truth.
 */
export function useInbox(api: NotificationsApi = notificationsApi) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<NotificationsError | null>(null);
  const [round, setRound] = useState(0);
  const next = useRef<string | null>(null);
  const generation = useRef(0);
  const setUnread = useUnreadStore((s) => s.set);

  useEffect(() => {
    const mine = ++generation.current;
    api.list().then(
      (page) => {
        if (mine !== generation.current) return;
        next.current = page.next;
        setUnread(page.unread);
        setError(null);
        setLoaded({ items: page.items, hasMore: page.next !== null, loadingMore: false, moreFailed: false });
      },
      (e) => {
        if (mine !== generation.current) return;
        // A reload that fails leaves what is on screen alone.
        setLoaded((prev) => {
          if (!prev) setError(asError(e));
          return prev;
        });
      },
    );
    return () => {
      generation.current += 1;
    };
  }, [api, round, setUnread]);

  const reload = useCallback(() => {
    setError(null);
    setRound((n) => n + 1);
  }, []);

  const loadMore = useCallback(async () => {
    const before = next.current;
    if (!before) return;
    const mine = generation.current;
    setLoaded((l) => (l && !l.loadingMore ? { ...l, loadingMore: true, moreFailed: false } : l));
    try {
      const page = await api.list(before);
      if (mine !== generation.current) return;
      next.current = page.next;
      setLoaded((l) => {
        if (!l) return l;
        const known = new Set(l.items.map((n) => n.id));
        return { ...l, items: [...l.items, ...page.items.filter((n) => !known.has(n.id))], hasMore: page.next !== null, loadingMore: false };
      });
    } catch {
      if (mine === generation.current) setLoaded((l) => (l ? { ...l, loadingMore: false, moreFailed: true } : l));
    }
  }, [api]);

  /** Runs a server call after the screen has already changed; on failure the list is reloaded. */
  const background = useCallback(
    (work: Promise<number | void>) => {
      work.then(
        (unread) => {
          if (typeof unread === 'number') setUnread(unread);
        },
        reload,
      );
    },
    [reload, setUnread],
  );

  const markRead = useCallback(
    (id: string) => {
      setLoaded((l) => (l ? { ...l, items: l.items.map((n) => (n.id === id && !n.read ? { ...n, read: true } : n)) } : l));
      background(api.markRead([id]));
    },
    [api, background],
  );

  const markAllRead = useCallback(() => {
    setLoaded((l) => (l ? { ...l, items: l.items.map((n) => (n.read ? n : { ...n, read: true })) } : l));
    setUnread(0);
    background(api.markRead(null));
  }, [api, background, setUnread]);

  const remove = useCallback(
    (id: string) => {
      setLoaded((l) => (l ? { ...l, items: l.items.filter((n) => n.id !== id) } : l));
      background(api.remove(id));
    },
    [api, background],
  );

  const clear = useCallback(() => {
    setLoaded((l) => (l ? { ...l, items: [], hasMore: false } : l));
    setUnread(0);
    background(api.clear());
  }, [api, background, setUnread]);

  return {
    status: error && !loaded ? ('error' as const) : loaded ? ('ready' as const) : ('loading' as const),
    items: loaded?.items ?? [],
    error,
    hasMore: loaded?.hasMore ?? false,
    loadingMore: loaded?.loadingMore ?? false,
    moreFailed: loaded?.moreFailed ?? false,
    unreadHere: (loaded?.items ?? []).filter((n) => !n.read).length,
    reload,
    loadMore,
    markRead,
    markAllRead,
    remove,
    clear,
  };
}

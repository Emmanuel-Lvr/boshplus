import { useCallback, useEffect, useRef, useState } from 'react';

import type { AcademicPath } from '@/academic';
import { CommunityError, communityApi, type CommunityApi, type ForumPost } from './api';
import { useForumSignal } from './signal';

interface Result {
  /** Which path, topic and search these posts answer. */
  key: string;
  posts: ForumPost[];
  error: CommunityError | null;
  hasMore: boolean;
  loadingMore: boolean;
  /** The last "show more" failed (shown under the list so the posts already there stay). */
  moreFailed: boolean;
}

const asError = (e: unknown): CommunityError => (e instanceof CommunityError ? e : new CommunityError(0, 'offline', 'Could not reach the community. Check your connection and try again.'));

/**
 * The forum feed of one course, topic and search. Changing any of them starts a fresh load (answers that arrive late for an
 * older choice are ignored). A "something changed" signal reloads quietly, keeping the posts on screen.
 *
 * `status` is worked out from what has arrived, not stored: until the answer for the current choice is in, it is 'loading'.
 */
export function useFeed(path: AcademicPath, topic: string, query: string, api: CommunityApi = communityApi) {
  const key = `${path}|${topic}|${query}`;
  const [result, setResult] = useState<Result | null>(null);
  const [retry, setRetry] = useState(0);
  const version = useForumSignal((s) => s.version);
  const next = useRef<string | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    const mine = ++generation.current;
    api.feed({ path, topic, q: query }).then(
      (page) => {
        if (mine !== generation.current) return;
        next.current = page.next;
        setResult({ key, posts: page.posts, error: null, hasMore: page.next !== null, loadingMore: false, moreFailed: false });
      },
      (e) => {
        if (mine !== generation.current) return;
        // A quiet reload that fails leaves the posts on screen alone.
        setResult((prev) => (prev && prev.key === key && !prev.error ? prev : { key, posts: [], error: asError(e), hasMore: false, loadingMore: false, moreFailed: false }));
      },
    );
    return () => {
      generation.current += 1;
    };
  }, [api, path, topic, query, key, version, retry]);

  const loadMore = useCallback(async () => {
    const before = next.current;
    if (!before) return;
    const mine = generation.current;
    setResult((r) => (r && !r.loadingMore ? { ...r, loadingMore: true, moreFailed: false } : r));
    try {
      const page = await api.feed({ path, topic, q: query, before });
      if (mine !== generation.current) return;
      next.current = page.next;
      setResult((r) => {
        if (!r) return r;
        const known = new Set(r.posts.map((p) => p.id));
        return { ...r, posts: [...r.posts, ...page.posts.filter((p) => !known.has(p.id))], hasMore: page.next !== null, loadingMore: false };
      });
    } catch {
      if (mine === generation.current) setResult((r) => (r ? { ...r, loadingMore: false, moreFailed: true } : r));
    }
  }, [api, path, topic, query]);

  /** Changes one post on screen (a like, for example) without reloading. */
  const patch = useCallback((id: string, change: Partial<ForumPost>) => {
    setResult((r) => (r ? { ...r, posts: r.posts.map((p) => (p.id === id ? { ...p, ...change } : p)) } : r));
  }, []);

  /** Starts over with the loading placeholders (the "Try again" button). */
  const reload = useCallback(() => {
    setResult(null);
    setRetry((n) => n + 1);
  }, []);

  const current = result && result.key === key ? result : null;
  return {
    posts: current?.posts ?? [],
    status: (!current ? 'loading' : current.error ? 'error' : 'ready') as 'loading' | 'ready' | 'error',
    error: current?.error ?? null,
    hasMore: current?.hasMore ?? false,
    loadingMore: current?.loadingMore ?? false,
    moreFailed: current?.moreFailed ?? false,
    reload,
    loadMore,
    patch,
  };
}

/** A value that follows `value` after it has stopped changing for `ms`. */
export function useDebounced<T>(value: T, ms: number): T {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setOut(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return out;
}

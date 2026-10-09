import { useCallback, useEffect, useState } from 'react';

import type { AcademicPath } from '@/academic';
import { CommunityError } from '@/community/api';
import { leagueApi, type LeagueApi, type LeagueBoard } from './api';

type Result = { path: AcademicPath; board?: LeagueBoard; error?: CommunityError };

const offline = () => new CommunityError(0, 'offline', 'Could not reach the league. Check your connection and try again.');

/**
 * This week's league board for a course. `status` is worked out from what has arrived, so a different course shows
 * 'loading' at once. `refresh()` reloads quietly (the board stays on screen); `reload()` starts over with the placeholders.
 */
export function useBoard(path: AcademicPath, api: LeagueApi = leagueApi) {
  const [result, setResult] = useState<Result | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let stale = false;
    api.board(path).then(
      (board) => {
        if (!stale) setResult({ path, board });
      },
      (e) => {
        // A quiet refresh that fails leaves the board on screen alone.
        if (!stale) setResult((prev) => (prev?.path === path && prev.board ? prev : { path, error: e instanceof CommunityError ? e : offline() }));
      },
    );
    return () => {
      stale = true;
    };
  }, [api, path, round]);

  const refresh = useCallback(() => setRound((n) => n + 1), []);
  const reload = useCallback(() => {
    setResult(null);
    setRound((n) => n + 1);
  }, []);

  const current = result?.path === path ? result : null;
  return {
    status: (!current ? 'loading' : current.board ? 'ready' : 'error') as 'loading' | 'ready' | 'error',
    board: current?.board ?? null,
    error: current?.error ?? null,
    refresh,
    reload,
  };
}

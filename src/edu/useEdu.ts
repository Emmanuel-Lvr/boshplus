import { useCallback, useEffect, useRef, useState } from 'react';

import { EduClientError, eduGet, isAbort, type EduParams } from './client';
import type { SourceCredit } from './types';

export interface EduProblem {
  code: string;
  message: string;
}

export interface EduState<T> {
  status: 'idle' | 'loading' | 'ready' | 'error';
  data: T | null;
  source: SourceCredit | null;
  error: EduProblem | null;
  reload: () => void;
}

const problemOf = (error: unknown): EduProblem => (error instanceof EduClientError ? { code: error.code, message: error.message } : { code: 'unknown', message: 'This could not be loaded. Try again.' });

/** A value that only changes once it has stopped changing for `ms` (search boxes: ask after the student stops typing). */
export function useDebounced<T>(value: T, ms = 400): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * Ask one source one question and follow the answer. Pass `op: null` to ask nothing (an empty search box). When the question
 * changes, the old request is cancelled.
 */
export function useEdu<T>(op: string | null, params: EduParams = {}): EduState<T> {
  const key = op ? `${op}|${JSON.stringify(params)}` : '';
  const [state, setState] = useState<{ key: string; status: EduState<T>['status']; data: T | null; source: SourceCredit | null; error: EduProblem | null }>({ key: '', status: 'idle', data: null, source: null, error: null });
  const [turn, setTurn] = useState(0);
  const latest = useRef({ op, params });
  // Declared before the asking effect, so it has the newest question by the time that one runs.
  useEffect(() => {
    latest.current = { op, params };
  });
  const freshNext = useRef(false);

  useEffect(() => {
    const { op: currentOp, params: currentParams } = latest.current;
    if (!currentOp) {
      setState({ key: '', status: 'idle', data: null, source: null, error: null });
      return;
    }
    const controller = new AbortController();
    const fresh = freshNext.current;
    freshNext.current = false;
    setState((old) => ({ key, status: 'loading', data: old.key === key ? old.data : null, source: old.key === key ? old.source : null, error: null }));
    eduGet<T>(currentOp, currentParams, { signal: controller.signal, fresh }).then(
      (answer) => setState({ key, status: 'ready', data: answer.data, source: answer.source, error: null }),
      (error) => {
        if (isAbort(error)) return;
        setState({ key, status: 'error', data: null, source: null, error: problemOf(error) });
      },
    );
    return () => controller.abort();
  }, [key, turn]);

  const reload = useCallback(() => {
    freshNext.current = true;
    setTurn((n) => n + 1);
  }, []);

  // While the question is changing, the old answer must not be shown under the new question.
  const current = state.key === key;
  return {
    status: !op ? 'idle' : current ? state.status : 'loading',
    data: current ? state.data : null,
    source: current ? state.source : null,
    error: current ? state.error : null,
    reload,
  };
}

interface Page<T> {
  items: T[];
  total?: number;
  more?: boolean;
  page: number;
  pageSize: number;
}

export interface EduPages<T> {
  status: 'idle' | 'loading' | 'ready' | 'error';
  items: T[];
  total: number | null;
  source: SourceCredit | null;
  error: EduProblem | null;
  hasMore: boolean;
  loadingMore: boolean;
  /** The last "show more" failed; the list so far is still shown. */
  moreFailed: boolean;
  loadMore: () => void;
  reload: () => void;
}

/** A list that arrives a page at a time (books, papers). The pages add up; a new question starts again from page 1. */
export function useEduPages<T>(op: string | null, params: EduParams = {}): EduPages<T> {
  const key = op ? `${op}|${JSON.stringify(params)}` : '';
  const first = useEdu<Page<T>>(op, { ...params, page: 1 });
  const [extra, setExtra] = useState<{ key: string; items: T[]; page: number; more: boolean | null; loading: boolean; failed: boolean }>({ key: '', items: [], page: 1, more: null, loading: false, failed: false });
  const controller = useRef<AbortController | null>(null);

  // A new question: stop any "show more" still on its way. (The pages kept for the old question are ignored below.)
  useEffect(() => () => controller.current?.abort(), [key]);

  const mine = extra.key === key ? extra : { key, items: [] as T[], page: 1, more: null, loading: false, failed: false };
  const items = first.data ? [...first.data.items, ...mine.items] : [];
  const total = first.data && typeof first.data.total === 'number' ? first.data.total : null;
  const firstMore = first.data ? (typeof first.data.more === 'boolean' ? first.data.more : total !== null && first.data.items.length >= first.data.pageSize && first.data.items.length < total) : false;
  const hasMore = first.status === 'ready' && (mine.more ?? firstMore);
  const latest = useRef({ op, params, key, mine, shown: items.length });
  useEffect(() => {
    latest.current = { op, params, key, mine, shown: items.length };
  });

  const loadMore = useCallback(() => {
    const now = latest.current;
    if (!now.op || now.mine.loading) return;
    const next = now.mine.page + 1;
    const abort = new AbortController();
    controller.current = abort;
    setExtra({ ...now.mine, loading: true, failed: false });
    eduGet<Page<T>>(now.op, { ...now.params, page: next }, { signal: abort.signal }).then(
      (answer) => {
        const got = answer.data;
        const more = got.items.length > 0 && (typeof got.more === 'boolean' ? got.more : got.items.length >= got.pageSize && (typeof got.total !== 'number' || now.shown + got.items.length < got.total));
        setExtra((old) => (old.key === now.key ? { key: now.key, items: [...old.items, ...got.items], page: next, more, loading: false, failed: false } : old));
      },
      (error) => {
        if (isAbort(error)) {
          setExtra((old) => (old.key === now.key && old.loading ? { ...old, loading: false } : old));
          return;
        }
        setExtra((old) => (old.key === now.key ? { ...old, loading: false, failed: true } : old));
      },
    );
  }, []);

  const reloadFirst = first.reload;
  const reload = useCallback(() => {
    controller.current?.abort();
    setExtra((old) => ({ key: old.key, items: [], page: 1, more: null, loading: false, failed: false }));
    reloadFirst();
  }, [reloadFirst]);

  return { status: first.status, items, total, source: first.source, error: first.error, hasMore, loadingMore: mine.loading, moreFailed: mine.failed, loadMore, reload };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { AcademicPath } from '@/academic/types';

import { isWorking, smartScanApi, SmartScanError, type PaperQuestions, type ScanDoc } from './api';

export type ScanProblem = 'offline' | 'premium_required' | 'not_configured' | 'not_found' | 'quota' | 'busy' | 'unauthorized' | 'other';

export interface SmartScanState {
  /** undefined while the first look is on its way; null when the paper was never scanned. */
  doc: ScanDoc | null | undefined;
  data: PaperQuestions | null;
  problem: { kind: ScanProblem; message: string } | null;
  starting: boolean;
  /** Starts a scan (or picks up the one that exists). Resolves true when the server accepted it. */
  extract: () => Promise<boolean>;
  reload: () => void;
}

const POLL_MS = 4000;

function problemOf(error: unknown): { kind: ScanProblem; message: string } {
  if (error instanceof SmartScanError) {
    const known: ScanProblem[] = ['offline', 'premium_required', 'not_configured', 'not_found', 'quota', 'busy', 'unauthorized'];
    const kind = error.code === 'rate_limited' ? 'quota' : (known.find((k) => k === error.code) ?? 'other');
    return { kind, message: error.message };
  }
  return { kind: 'other', message: 'Something went wrong. Please try again.' };
}

/**
 * Where SmartScan stands for one paper: looks once when the reader opens, follows a scan that is under way (every few
 * seconds, only while the app is in front and `follow` is on), and loads the questions once they are ready.
 */
export function useSmartScan(path: AcademicPath | null, paperId: string | null, follow: boolean): SmartScanState {
  const [doc, setDoc] = useState<ScanDoc | null | undefined>(undefined);
  const [data, setData] = useState<PaperQuestions | null>(null);
  const [problem, setProblem] = useState<SmartScanState['problem']>(null);
  const [starting, setStarting] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const loadedFor = useRef<string | null>(null);

  const loadQuestions = useCallback(async () => {
    if (!path || !paperId) return;
    try {
      const q = await smartScanApi.questions(path, paperId);
      setData(q);
      setDoc(q.doc);
      setProblem(null);
    } catch (error) {
      setProblem(problemOf(error));
    }
  }, [path, paperId]);

  // The first look, and again after reload().
  useEffect(() => {
    if (!path || !paperId) return;
    let live = true;
    smartScanApi
      .status(path, paperId)
      .then((s) => {
        if (!live) return;
        setDoc(s.doc);
        setProblem(null);
      })
      .catch((error) => live && (setDoc((d) => (d === undefined ? null : d)), setProblem(problemOf(error))));
    return () => {
      live = false;
    };
  }, [path, paperId, epoch]);

  // Questions are loaded when the scan has something to show (once per finished state).
  useEffect(() => {
    if (!doc || isWorking(doc.status)) return;
    const key = `${doc.id}:${doc.status}:${doc.finishedAt}`;
    if (loadedFor.current === key) return;
    loadedFor.current = key;
    void loadQuestions();
  }, [doc, loadQuestions]);

  // Following a scan that is under way.
  useEffect(() => {
    if (!follow || !path || !paperId || !doc || !isWorking(doc.status)) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let live = true;
    const tick = async () => {
      // Not while the app is in the background ("unknown" at launch counts as in front).
      if (AppState.currentState !== 'background') {
        try {
          const s = await smartScanApi.status(path, paperId);
          if (!live) return;
          setDoc(s.doc);
          setProblem(null);
        } catch (error) {
          if (live) setProblem(problemOf(error));
        }
      }
      if (live) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [follow, path, paperId, doc]);

  const extract = useCallback(async () => {
    if (!path || !paperId) return false;
    setStarting(true);
    try {
      const r = await smartScanApi.extract(path, paperId);
      setDoc(r.doc);
      setProblem(null);
      return true;
    } catch (error) {
      setProblem(problemOf(error));
      return false;
    } finally {
      setStarting(false);
    }
  }, [path, paperId]);

  const reload = useCallback(() => {
    loadedFor.current = null;
    setEpoch((e) => e + 1);
  }, []);

  return { doc, data, problem, starting, extract, reload };
}

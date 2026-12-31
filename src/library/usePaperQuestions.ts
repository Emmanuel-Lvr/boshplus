import { useEffect, useMemo, useState } from 'react';

import type { AcademicPath } from '@/academic/types';
import { hndApi, type HndQuestion } from '@/hnd/api';
import { isWorking, type ScanQuestion } from '@/smartscan/api';
import { useSmartScan, type SmartScanState } from '@/smartscan/useSmartScan';

import type { LibraryPaper } from './api';
import { useTyped } from './useTyped';
import { questionKeys, usePaperWork, useWorkOf, type WorkQuestion } from './work';

/**
 * The questions of a past paper, for the tick list and for Ollie: the ones SmartScan read from this very PDF, or, failing
 * that, the typed version of the same paper. They are kept on the phone, so the list opens again with no connection.
 */

export type QuestionsState = 'ready' | 'loading' | 'none' | 'reading' | 'failed' | 'empty' | 'problem';

export interface PaperQuestionList {
  state: QuestionsState;
  questions: WorkQuestion[];
  /** The whole text of a question (the kept one is cut short), with its parts. */
  full: (q: WorkQuestion) => { text: string; math: boolean };
  scan: SmartScanState;
}

const partLine = (p: { label: string; text: string }) => `(${p.label.replace(/[()]/g, '')}) ${p.text}`;

export const scanText = (q: ScanQuestion) => [q.text, ...q.parts.map(partLine)].filter(Boolean).join('\n');

function typedText(q: Pick<HndQuestion, 'text' | 'parts' | 'options'>): string {
  const lines = (part: Pick<HndQuestion, 'text' | 'parts' | 'options'>): string[] => [part.text, ...part.options.map((o) => `${o.label} ${o.text}`), ...part.parts.flatMap((x) => [`(${x.label.replace(/[()]/g, '')}) ${lines(x)[0] ?? ''}`, ...lines(x).slice(1)])];
  return lines(q).filter((x) => x.trim()).join('\n');
}

export function fromScan(items: readonly ScanQuestion[]): WorkQuestion[] {
  const keys = questionKeys(items);
  return items.map((q, i) => ({ key: keys[i], number: q.number, text: scanText(q), marks: q.marks, page: q.pageStart, scanId: q.id, math: q.hasMath }));
}

export function fromTyped(items: readonly HndQuestion[], sections: readonly { id: string; label: string }[]): WorkQuestion[] {
  const keys = questionKeys(items.map((q) => ({ number: q.number, section: sections.find((s) => s.id === q.sectionId)?.label ?? null })));
  return items.map((q, i) => ({ key: keys[i], number: q.number || null, text: typedText(q), marks: q.marks, page: q.sourcePage || null, scanId: null, math: false }));
}

export function usePaperQuestions(path: AcademicPath, paper: LibraryPaper | null): PaperQuestionList {
  const id = paper?.id ?? null;
  const scan = useSmartScan(id ? path : null, id, true);
  const typed = useTyped(paper);
  const kept = useWorkOf(id).questions;
  const setQuestions = usePaperWork((s) => s.setQuestions);
  const [fromBank, setFromBank] = useState<{ id: string; items: WorkQuestion[] } | null>(null);

  const scanned = useMemo(() => (scan.data?.questions.length ? fromScan(scan.data.questions) : null), [scan.data]);
  // The typed paper is only needed when the scan has nothing to show.
  const wantTyped = !!typed && !scanned && (scan.doc === null || (!!scan.doc && !isWorking(scan.doc.status) && (scan.doc.status === 'failed' || !!scan.data)));
  useEffect(() => {
    if (!wantTyped || !typed || !id) return;
    let live = true;
    hndApi.paper(typed.id).then(
      (d) => live && setFromBank({ id, items: fromTyped(d.questions, d.paper.sections) }),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [wantTyped, typed, id]);

  const fresh = scanned ?? (fromBank && fromBank.id === id && fromBank.items.length ? fromBank.items : null);
  useEffect(() => {
    if (id && fresh) setQuestions(id, fresh);
  }, [id, fresh, setQuestions]);

  const questions = fresh ?? kept;
  const full = (q: WorkQuestion) => {
    const now = fresh?.find((x) => x.key === q.key) ?? q;
    return { text: now.text, math: now.math };
  };
  const state: QuestionsState = questions.length
    ? 'ready'
    : scan.problem
      ? 'problem'
      : scan.doc === undefined
        ? 'loading'
        : scan.doc === null
          ? 'none'
          : isWorking(scan.doc.status)
            ? 'reading'
            : scan.doc.status === 'failed'
              ? 'failed'
              : scan.data
                ? 'empty'
                : 'loading';
  return { state, questions, full, scan };
}

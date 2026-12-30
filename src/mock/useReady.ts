import { useEffect, useMemo } from 'react';
import type { Href } from 'expo-router';

import { getSubject } from '@/academic/subjects';
import { courseLessons, getCourses } from '@/content';
import { resolveMistakes } from '@/data/mistakes';
import { useReadiness } from '@/exam-centre/useReadiness';
import { useMistakesStore } from '@/store/mistakes';
import { useProgress, useUserStore } from '@/store/user';

import { dateOf, daysUntil, myPapers } from './rules';
import { readyDays, type ReadyDay } from './ready-plan';
import { useMock } from './store';
import type { MockDay, MockPaper } from './types';

/** "Get ready" with the student's own work in it: their readiness in the ticket's subjects, their mistakes, their next lessons. */
export function useReady(day: MockDay, now: number) {
  const papers = useMemo(() => (day.seat ? myPapers(day) : day.papers), [day]);
  const today = dateOf(now);
  const ready = useMock((s) => s.ready);
  useEffect(() => {
    useMock.getState().startReady(day.id, today);
  }, [day.id, today]);
  const { list } = useReadiness();
  const daily = useUserStore((s) => s.daily);
  const mistakes = useMistakesStore((s) => s.items);
  const { lessonIds } = useProgress();

  return useMemo(() => {
    // The student may take the subject under another code (Mathematics with Statistics for Mathematics with Mechanics).
    const kindOf = (id: string) => getSubject(id)?.key ?? id;
    const of = (p: MockPaper) => list.find((r) => r.subjectId === p.subjectId) ?? list.find((r) => kindOf(r.subjectId) === kindOf(p.subjectId));
    const ranked = papers.map((p) => ({ paper: p, r: of(p) })).sort((a, b) => (a.r?.score ?? -1) - (b.r?.score ?? -1));
    const weak = ranked[0];
    const other = ranked[1] ?? weak;
    const known = ranked.flatMap((x) => (x.r?.score == null ? [] : [x.r.score]));
    // Honest: nothing until there is enough practice in at least one of the papers.
    const percent = known.length ? Math.round(known.reduce((a, b) => a + b, 0) / papers.length) : null;
    const lift = weak?.r?.weakest?.topic ?? null;
    const hasMistakes = resolveMistakes(day.path, mistakes).length > 0;
    const mine = ready?.event === day.id ? ready : null;
    const plan = readyDays({
      exam: day.day,
      from: mine?.from ?? today,
      today,
      hasMistakes,
      studied: (d) => (daily[d]?.questions ?? 0) >= 5 || (daily[d]?.lessons ?? 0) > 0 || (mine?.checkedOn === d && daysUntil(day.day, Date.parse(`${d}T12:00:00Z`)) === 1),
    });
    const lessonFor = (p: MockPaper | undefined) =>
      p
        ? getCourses(day.path)
            .filter((c) => c.subjectId === p.subjectId)
            .flatMap(courseLessons)
            .find((l) => !lessonIds.includes(l.id))
        : undefined;
    const task = (d: ReadyDay): { paper: MockPaper | null; title: string | null; href: Href | null } => {
      const pick = d.subject === 'weak' ? weak : other;
      const paper = pick?.paper ?? null;
      const subject = pick?.r?.subjectId ?? paper?.subjectId ?? '';
      const topic = pick?.r?.weakest?.topic;
      const practice: Href = { pathname: '/practice-topic', params: topic && d.task === 'practice' ? { subject, topic } : { subject } };
      switch (d.task) {
        case 'lesson': {
          const lesson = lessonFor(paper ?? undefined);
          return { paper, title: lesson?.title ?? null, href: lesson ? { pathname: '/lesson', params: { id: lesson.id } } : practice };
        }
        case 'fix':
          return { paper: null, title: null, href: '/mistakes' };
        case 'paper':
          return { paper, title: null, href: { pathname: '/exam-create', params: { subject } } };
        case 'rest':
        case 'exam':
          return { paper: d.task === 'exam' ? papers[0] : null, title: null, href: null };
        case 'check':
          return { paper: null, title: null, href: '/mock-check' };
        default:
          return { paper, title: topic && d.task === 'practice' ? topic : null, href: practice };
      }
    };
    return { percent, lift, weakest: weak?.paper ?? null, task, ...plan };
  }, [daily, day, lessonIds, list, mistakes, papers, ready, today]);
}

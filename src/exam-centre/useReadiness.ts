import { useMemo, useState } from 'react';

import { getPastPapers } from '@/data/past-questions';
import { useExams } from '@/exams/store';
import { paperSubjects } from '@/papers/write';
import { useAcademicProfile } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { useTopicPractice } from '@/store/topicPractice';
import { useUserStore } from '@/store/user';

import { evidenceFrom, overall, readinessFor, smartRevision, topicStats, week, type SubjectRef } from './readiness';

/** Everything the Exam Centre shows about the student's progress, from what is on the phone. */
export function useReadiness() {
  const profile = useAcademicProfile();
  const attempts = useExams((s) => s.attempts);
  const aiPapers = useAiPapers((s) => s.papers);
  const drills = useTopicPractice((s) => s.history);
  const daily = useUserStore((s) => s.daily);
  // The time the screen opened: readiness fades old practice, and does not need to move while it is open.
  const [now] = useState(() => Date.now());

  return useMemo(() => {
    const subjects: SubjectRef[] = paperSubjects(profile).map((s) => ({ subjectId: s.subjectId, name: s.name, ids: [...new Set([s.subjectId, s.group])] }));
    const evidence = evidenceFrom(attempts, getPastPapers(profile.path), drills);
    const list = subjects.map((s) => readinessFor(s, evidence, now));
    const exams = evidence.filter((e) => e.kind === 'exam');
    // Every topic practised, filed under the subject the student sees, most recent first.
    const topics = subjects
      .flatMap((s) => topicStats(evidence.filter((e) => s.ids.includes(e.subjectId)).map((e) => ({ ...e, subjectId: s.subjectId }))).map((x) => ({ ...x, subject: s.name })))
      .sort((a, b) => b.lastAt - a.lastAt);
    return {
      subjects,
      list,
      overall: overall(list),
      pick: smartRevision(subjects, evidence, now),
      /** Exams handed in, newest first. */
      recent: [...exams].reverse(),
      topics,
      week: week(daily),
      now,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- AI papers are read through `getPastPapers`; `aiPapers` says when to read them again.
  }, [profile, attempts, aiPapers, drills, daily, now]);
}

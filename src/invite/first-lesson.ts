import { useMemo } from 'react';

import { getActiveCourse, findLesson } from '@/content';
import { resumeFor } from '@/data/home';
import { lessonSteps, stepOfBlock } from '@/data/lesson-steps';
import { useLearnStore } from '@/learn/store';
import { useAcademicProfile } from '@/store/academic';
import { useProgress } from '@/store/user';

export interface FirstLesson {
  title: string | null;
  subject: string;
  subjectId: string | null;
  /** The parts of the lesson and how many are read. 0 when the lesson's text is not on the phone yet. */
  parts: number;
  done: number;
  /** Opens the lesson where the student stopped. */
  href: { pathname: string; params?: Record<string, string> } | string;
}

/** The lesson that will open a friend's gift: the next one on the student's path, and how far they are in it. */
export function useFirstLesson(finished: boolean): FirstLesson {
  const profile = useAcademicProfile();
  const { lessonIds } = useProgress();
  const places = useLearnStore((s) => s.places);
  return useMemo(() => {
    const none: FirstLesson = { title: null, subject: '', subjectId: null, parts: 0, done: 0, href: '/(tabs)/learn' };
    const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
    if (!course) return none;
    // Once it is finished, the card shows the lesson that did it.
    const id = finished ? lessonIds.at(-1) : resumeFor(course, lessonIds).href.params?.id;
    const ref = findLesson(profile.path, id);
    if (!ref || !id) return none;
    const steps = ref.lesson.remote ? [] : lessonSteps(ref.lesson.blocks);
    const place = places[id];
    const at = place ? stepOfBlock(steps, place.block) : 0;
    return {
      title: ref.lesson.title,
      subject: ref.course.subject,
      subjectId: ref.course.subjectId,
      parts: steps.length,
      done: finished ? steps.length : at,
      href: { pathname: '/lesson', params: place ? { id, resume: '1' } : { id } },
    };
  }, [finished, lessonIds, places, profile]);
}

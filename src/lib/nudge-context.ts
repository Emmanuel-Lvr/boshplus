import { currentLesson, findLesson, getActiveCourse, lessonIdsForPath } from '@/content';
import { prioritise, resolveMistakes } from '@/data/mistakes';
import { lessonPreviewPrompt, weakSpotsPrompt } from '@/data/tutor-handoff';
import { dayKey, liveStreak } from '@/lib/progress';
import type { NudgeContext } from '@/lib/nudges';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

/**
 * What is true about the student at this moment, read straight from the stores (not through hooks) so Ollie's bubble
 * can look when its timer fires without re-rendering every time the student's progress changes.
 */
export function readNudgeContext(): NudgeContext {
  const user = useUserStore.getState();
  const profile = useAcademicStore.getState().profile;
  const language = useSettingsStore.getState().language;
  const today = dayKey();

  const ctx: NudgeContext = { streak: liveStreak(user.streak, user.lastActive, today, user.frozenDays), activeToday: user.lastActive === today, mistakeCount: 0 };
  if (!profile) return ctx;

  // Only mistakes from the student's own academic path count, like the My Mistakes screen.
  const mistakes = prioritise(resolveMistakes(profile.path, useMistakesStore.getState().items));
  ctx.mistakeCount = mistakes.length;
  if (mistakes.length) ctx.mistakesPrompt = weakSpotsPrompt(mistakes.map((e) => ({ question: e.question, picked: e.mistake.lastPicked })), null, language);

  const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
  if (course) {
    const next = findLesson(profile.path, currentLesson(course, lessonIdsForPath(profile.path, user.lessonsDone))?.id);
    if (next) ctx.lesson = { title: next.lesson.title, prompt: lessonPreviewPrompt(next.lesson.title, course.subject, language) };
  }
  return ctx;
}

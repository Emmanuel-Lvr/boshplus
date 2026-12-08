import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { pathInfo } from '@/academic';
import { dailyGoalFor } from '@/academic/study-plan';
import { showMoment } from '@/components/moments/host';
import type { FreezeDay } from '@/components/moments/NewMoments';
import { examDaysLeft } from '@/data/home';
import { t as translate } from '@/i18n';
import { weekFlames } from '@/lib/home-week';
import { homeExtraFor, recapWorthIt, weekRecap } from '@/lib/new-moments';
import { addDays, dayKey, liveStreak } from '@/lib/progress';
import { heldFreezes } from '@/lib/streak-freeze';
import { formatDuration, weekStart } from '@/lib/study-time';
import { useAcademicStore } from '@/store/academic';
import { useAppMoments } from '@/store/appMoments';
import { useSettingsStore } from '@/store/settings';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';

const stores = [useUserStore, useAcademicStore, useAppMoments, useStudyLog] as const;
const hydrated = () => stores.every((s) => s.persist.hasHydrated());

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * The bigger Home moments of the canvas "BoshPlus new animation moments": a streak freeze that saved a day, coming back after a
 * break, an exam countdown milestone and the Sunday recap. Each time Home comes into view, at most one that has not played yet
 * is shown over the whole app (most important first, see `homeExtraFor`), and remembered so it never plays twice.
 */
export function useHomeExtras() {
  useFocusEffect(
    useCallback(() => {
      if (!hydrated()) return;
      const user = useUserStore.getState();
      const profile = useAcademicStore.getState().profile;
      const log = useStudyLog.getState();
      const moments = useAppMoments.getState();
      const locale = useSettingsStore.getState().language === 'fr' ? 'fr-FR' : 'en-GB';
      const now = new Date();
      const today = dayKey(now);
      const streak = liveStreak(user.streak, user.lastActive, today, user.frozenDays);
      const perDay = minutesByDay(log.days);
      const recap = weekRecap(today, perDay, user.daily);
      const daysLeft = profile ? examDaysLeft(profile.examDate) : null;
      const extra = homeExtraFor({
        seen: moments.seen,
        today,
        now,
        frozenDays: user.frozenDays,
        streak,
        longestStreak: user.longestStreak,
        lastActive: user.lastActive,
        daysLeft,
        examDate: profile?.examDate ?? null,
        recapWorth: recapWorthIt(recap),
      });
      if (!extra) return;
      moments.markSeen(extra.key);
      const short = (key: string) => parse(key).toLocaleDateString(locale, { weekday: 'short' }).replace('.', '');
      const long = (key: string) => parse(key).toLocaleDateString(locale, { weekday: 'long' });

      if (extra.kind === 'freeze') {
        // The week the saved day is in (last week's, when a Sunday was saved and today is Monday).
        const ref = weekStart(extra.day) === weekStart(today) ? today : addDays(weekStart(extra.day), 6);
        const week: FreezeDay[] = weekFlames(ref, user.daily, user.frozenDays).map((d) => ({ label: short(d.day), state: d.day === extra.day ? 'saved' : d.state }));
        const held = heldFreezes(user.freezesEarned, user.frozenDays);
        showMoment({ kind: 'freeze', props: { week, streak, heldBefore: held + 1, heldAfter: held, dayName: long(extra.day) } });
      } else if (extra.kind === 'back') {
        showMoment({ kind: 'back', props: { best: user.longestStreak } });
      } else if (extra.kind === 'countdown' && profile) {
        showMoment({ kind: 'countdown', props: { exam: pathInfo(profile.path).short, days: extra.daysLeft, pace: dailyGoalFor(profile), focus: [] } });
      } else if (extra.kind === 'recap') {
        const first = recap.days[0].day;
        const last = recap.days[6].day;
        const range = `${parse(first).toLocaleDateString(locale, { day: 'numeric', month: 'short' })} – ${parse(last).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}`;
        showMoment({
          kind: 'recap',
          props: {
            recap: {
              range,
              minutes: recap.minutes,
              days: recap.days.map((d) => ({ label: short(d.day), minutes: d.minutes })),
              best: recap.best,
              bestName: recap.best === null ? '' : long(recap.days[recap.best].day),
              lessons: recap.lessons,
              questions: recap.questions,
              streak,
              goal: translate('nm.recap.goal', { goal: formatDuration(log.weeklyGoal) }),
            },
          },
        });
      }
    }, []),
  );
}

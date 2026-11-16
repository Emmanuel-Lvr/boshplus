import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { earnedBadgeIds } from '@/data/profile';
import { dayKey } from '@/lib/progress';
import { weekStart } from '@/lib/study-time';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import { appStorage } from '@/store/storage';
import { useProgress } from '@/store/user';
import { notificationsApi, type BadgeId, type NotificationsApi } from './api';
import { useUnreadStore } from './unread';

/**
 * What this phone has already put in the inbox about the student's own study, so Home does not ask again. The server keeps
 * each one only once anyway (a second phone asking again changes nothing); this just saves the calls.
 */
interface MilestoneState {
  /** Badges already sent, or null before the first look (then the badges earned so far are noted, not sent). */
  badges: BadgeId[] | null;
  /** Monday of the week this phone last asked for the previous week's league result. */
  leagueAsked: string | null;
  noteBadges: (ids: BadgeId[]) => void;
  noteLeague: (week: string) => void;
}

export const useMilestoneStore = create<MilestoneState>()(
  persist(
    (set) => ({
      badges: null,
      leagueAsked: null,
      noteBadges: (ids) => set((s) => ({ badges: [...new Set([...(s.badges ?? []), ...ids])] })),
      noteLeague: (week) => set({ leagueAsked: week }),
    }),
    { name: 'boshplus-milestones', storage: createJSONStorage(() => appStorage), version: 1 },
  ),
);

/** Badges earned that this phone has not sent yet. On the very first look nothing is new: old badges are not news. */
export function newBadges(earned: BadgeId[], sent: BadgeId[] | null): BadgeId[] {
  if (sent === null) return [];
  return earned.filter((id) => !sent.includes(id));
}

/**
 * Home, when it comes into view and the student is signed in: puts newly earned badges in the inbox, and once a week asks
 * the server for last week's league result (only when they joined the league). Failures are left for the next visit.
 */
export function useMilestoneAlerts(api: NotificationsApi = notificationsApi): void {
  const progress = useProgress();
  const earned = earnedBadgeIds(progress).join(',');
  useFocusEffect(
    useCallback(() => {
      if (!useSessionStore.getState().signedIn) return;
      const store = useMilestoneStore.getState();
      const ids = (earned ? earned.split(',') : []) as BadgeId[];
      const setUnread = useUnreadStore.getState().set;

      if (store.badges === null) store.noteBadges(ids);
      for (const id of newBadges(ids, store.badges)) {
        api.badge(id).then((n) => {
          useMilestoneStore.getState().noteBadges([id]);
          setUnread(n);
        }, () => undefined);
      }

      const path = useAcademicStore.getState().profile?.path;
      const week = weekStart(dayKey());
      if (path && useSettingsStore.getState().leagueJoined && store.leagueAsked !== week) {
        api.league(path).then((n) => {
          useMilestoneStore.getState().noteLeague(week);
          setUnread(n);
        }, () => undefined);
      }
    }, [api, earned]),
  );
}

/** The week's study-time goal, reached: into the inbox (called where the goal celebration is claimed, so once a week). */
export function sendGoalReached(week: string, minutes: number, goal: number, api: NotificationsApi = notificationsApi): void {
  if (!useSessionStore.getState().signedIn) return;
  api.goal(week, minutes, goal).then((n) => useUnreadStore.getState().set(n), () => undefined);
}

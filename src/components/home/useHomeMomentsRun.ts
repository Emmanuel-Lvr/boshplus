import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { momentsFor, planMoments, seenAfter, type HomeMoments, type HomeNow, type MomentPlan } from '@/lib/home-moments';
import { useAcademicStore } from '@/store/academic';
import { useHomeMoments } from '@/store/homeMoments';
import { useUserStore } from '@/store/user';

import { SPARK_MS } from './HomeHeader';
import { anchorBox, useStage } from './Moments';
import { COINS } from './QuestsCard';

export interface MomentRun {
  id: number;
  moments: HomeMoments;
  plan: MomentPlan;
}

const stores = [useHomeMoments, useUserStore, useAcademicStore] as const;
const allHydrated = () => stores.every((s) => s.persist.hasHydrated());

/** True once the stores the moments compare (what Home saw, the student's progress, their exam date) have loaded from the phone. */
function useStoresReady(): boolean {
  const [ready, setReady] = useState(allHydrated);
  useEffect(() => {
    if (ready) return;
    const offs = stores.map((s) => s.persist.onFinishHydration(() => setReady(allHydrated())));
    return () => offs.forEach((off) => off());
  }, [ready]);
  return ready;
}

/**
 * Runs Home's big moments: each time Home comes into view it works out what is new since Home last showed it, notes that it
 * has now been shown, and plans the moments one after another (see src/lib/home-moments.ts). It also sends the sparks and
 * coins that fly between parts of Home, and lights the This Week flames once that card is on screen. Under Reduce Motion
 * nothing is planned: Home simply shows how things stand.
 */
export function useHomeMomentsRun(now: HomeNow) {
  const calm = useReducedMotion();
  const ready = useStoresReady();
  const stage = useStage();
  const [run, setRun] = useState<MomentRun | null>(null);
  const [weekLight, setWeekLight] = useState<number | null>(null);
  const nowRef = useRef(now);
  useEffect(() => {
    nowRef.current = now;
  });

  // Each time Home comes into view (and once the stores have loaded).
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      const store = useHomeMoments.getState();
      const seen = store.seen;
      const moments = momentsFor(seen, nowRef.current);
      store.record(seenAfter(seen, nowRef.current));
      setWeekLight(null);
      // Each visit starts a hair later than the last (under a millisecond): the parts of Home restart their moment whenever its
      // start time changes, so two visits with the same plan still both play.
      const id = Date.now();
      setRun(calm ? null : { id, moments, plan: planMoments(moments, 450 + (id % 997) / 1000) });
    }, [ready, calm]),
  );

  // The flights: XP coins from the quest that finished into the gold pill, and the spark from it up to the streak flame.
  useEffect(() => {
    if (!run || !stage) return;
    const { moments, plan } = run;
    const first = moments.quests[0]?.id;
    const source = first ? (stage.anchor(`quest-chip-${first}`) ? `quest-chip-${first}` : `quest-seg-${first}`) : null;
    if (plan.quests !== null && source && moments.xpFrom < nowRef.current.xp) {
      const bends = [64, -72, 22];
      for (let i = 0; i < COINS.count; i++) stage.fly(source, 'xp-pill', { kind: 'coin', delay: plan.quests + COINS.start + i * COINS.gap, duration: COINS.flight, bend: bends[i] });
    }
    if (plan.streak !== null) stage.fly(first ? `quest-seg-${first}` : 'xp-pill', 'streak-flame', { kind: 'spark', delay: plan.streak, duration: SPARK_MS, bend: 70 });
  }, [run, stage]);

  // This Week lights up once a day, the first time the card is properly on screen.
  const weekPending = !!run?.moments.week && weekLight === null;
  const lastCheck = useRef(0);
  const checkWeek = useCallback(async () => {
    if (!weekPending) return;
    const box = await anchorBox(stage, 'week');
    const h = Dimensions.get('window').height;
    if (box && box.y < h - 140 && box.y + box.h > 80) {
      setWeekLight(180);
      useHomeMoments.getState().markWeek(nowRef.current.today);
    }
  }, [weekPending, stage]);
  useEffect(() => {
    if (!weekPending) return;
    // On a tall phone the card may already show; give the page a moment to lay out first.
    const id = setTimeout(() => void checkWeek(), 900);
    return () => clearTimeout(id);
  }, [weekPending, checkWeek]);
  const onScroll = useCallback(
    (_e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!weekPending) return;
      const t = Date.now();
      if (t - lastCheck.current < 120) return;
      lastCheck.current = t;
      void checkWeek();
    },
    [weekPending, checkWeek],
  );

  return { run, weekLight, weekWaiting: weekPending, onScroll };
}

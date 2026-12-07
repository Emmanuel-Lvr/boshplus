import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { K, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { useAppMoments } from '@/store/appMoments';

import { BurstBits, EASE, Part, kf, useMayPlay, useMomentClock } from './kit';

/** The canvas loop is 5 s; the path picks it up at 30 %, just before the padlock shakes, and stops at the hold. */
const L = 5000;
const FROM = 1500;
const RUN = 3000;

/**
 * Learn path: the next stage unlocks (canvas "BoshPlus app animations", board 2). True when the lesson the student is up to has
 * just changed because they finished the one before: it plays once each time Learn comes back into view after that. The first
 * look at a course only records where the student is.
 */
export function usePathUnlock(key: string | undefined, nowId: string | null, doneIds: readonly string[]): number | null {
  const mayPlay = useMayPlay();
  const [play, setPlay] = useState<number | null>(null);
  const doneKey = doneIds.join('|');
  useFocusEffect(
    useCallback(() => {
      if (!key || !nowId) return undefined;
      const store = useAppMoments.getState();
      const before = store.pathNow[key];
      store.setPathNow(key, nowId);
      if (!mayPlay || before === undefined || before === nowId || !doneKey.split('|').includes(before)) return undefined;
      // A moment after the screen has settled; a fresh number so it plays again next time.
      const id = setTimeout(() => setPlay(Date.now()), 350);
      return () => clearTimeout(id);
    }, [key, nowId, doneKey, mayPlay]),
  );
  return play;
}

function offset(v: number): number {
  'worklet';
  return v + FROM;
}

/** Wraps the blue "now" stop: it bounces up as the lock bursts. */
export function UnlockBounce({ play, children }: { play: number | null; children: ReactNode }) {
  const t = useMomentClock(RUN, play !== null);
  if (play === null) return <>{children}</>;
  return (
    <Part
      t={t}
      pointerEvents="auto"
      anim={(v0) => {
        'worklet';
        const v = offset(v0);
        return {
          transform: [
            { translateY: kf(v, L, [[46, 0], [52, -14], [57, 3], [62, 0]], EASE.back) },
            { scaleX: kf(v, L, [[46, 1], [52, 1.12], [57, 0.96], [62, 1]], EASE.back) },
            { scaleY: kf(v, L, [[46, 1], [52, 1.12], [57, 1.04], [62, 1]], EASE.back) },
          ],
        };
      }}
    >
      {children}
    </Part>
  );
}

/** Over the blue stop: the locked disc with its padlock, which shakes and bursts away, the pieces and the pulse after. */
export function UnlockCover({ play, size }: { play: number | null; size: number }) {
  const t = useMomentClock(RUN, play !== null);
  const p = kp();
  if (play === null) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Pulse t={t} size={size} />
      <Part
        t={t}
        style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: 999, backgroundColor: p.track, boxShadow: `0 6px 0 0 ${p.line}` }}
        anim={(v0) => {
          'worklet';
          return { opacity: kf(offset(v0), L, [[46, 1], [52, 0]]) };
        }}
      />
      <Part
        t={t}
        style={{ position: 'absolute' }}
        anim={(v0) => {
          'worklet';
          const v = offset(v0);
          return {
            opacity: kf(v, L, [[45, 1], [48, 0]]),
            transform: [{ rotate: `${kf(v, L, [[34, 0], [36, -14], [38, 12], [40, -10], [42, 8], [45, 0]], EASE.out)}deg` }, { scale: kf(v, L, [[40, 1], [42, 1.1], [45, 1.35], [48, 0.2]], EASE.out) }],
          };
        }}
      >
        <ArtIcon name="ui-lock" size={48} />
      </Part>
      <View style={{ position: 'absolute', left: size / 2, top: size / 2 }}>
        <BurstBits t={t} shift={FROM} length={L} at={44} end={60} />
      </View>
    </View>
  );
}

/** The play arrow inside the stop pops in once the lock has gone. */
export function UnlockPlay({ play, children }: { play: number | null; children: ReactNode }) {
  const t = useMomentClock(RUN, play !== null);
  if (play === null) return <>{children}</>;
  return (
    <Part
      t={t}
      anim={(v0) => {
        'worklet';
        const v = offset(v0);
        return { opacity: kf(v, L, [[50, 0], [56, 1]]), transform: [{ scale: kf(v, L, [[50, 0.3], [56, 1.2], [60, 1]], EASE.back) }] };
      }}
    >
      {children}
    </Part>
  );
}

/** "TAP TO START" slides in beside the stop. */
export function UnlockTag({ play }: { play: number | null }) {
  const t = useMomentClock(RUN, play !== null);
  const tr = useT();
  if (play === null) return null;
  return (
    <Part
      t={t}
      style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: K.blue }}
      anim={(v0) => {
        'worklet';
        const v = offset(v0);
        return { opacity: kf(v, L, [[58, 0], [64, 1]]), transform: [{ translateX: kf(v, L, [[58, -10], [64, 0]], EASE.out) }] };
      }}
    >
      <T k="tag" color="#ffffff" style={{ fontSize: 11 }}>
        {tr('mo.path.tap').toUpperCase()}
      </T>
    </Part>
  );
}

function Pulse({ t, size }: { t: SharedValue<number>; size: number }) {
  return (
    <Part
      t={t}
      style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: 999, borderWidth: 4, borderColor: K.blue }}
      anim={(v0) => {
        'worklet';
        const v = offset(v0);
        return { opacity: kf(v, L, [[62, 0], [70, 0.5], [86, 0]], EASE.out), transform: [{ scale: kf(v, L, [[62, 1], [86, 1.6]], EASE.out) }] };
      }}
    />
  );
}

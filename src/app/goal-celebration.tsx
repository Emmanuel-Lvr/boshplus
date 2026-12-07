import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { Btn, K, LinkBtn, Ms, Ring, Row, SheetBody, T, kp } from '@/components/kit';
import { useMayPlay } from '@/components/moments/kit';
import { TimeGoalMoment } from '@/components/moments/PracticeMoments';
import { PopIn } from '@/components/ui/motion';
import { weekActivity } from '@/data/profile';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { addDays, dayKey } from '@/lib/progress';
import { formatDuration, heatLevel } from '@/lib/study-time';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useProgress } from '@/store/user';

/** How long it stays by itself: long enough to read it and reach for "Set a bigger goal". */
const STAYS_MS = 9000;
/** A tap meant for the screen underneath should not close it before it is seen. */
const LOCK_MS = 600;

/**
 * The weekly goal reached (board "Goal Reached"): a sheet rising over the screen with Ollie in a full ring, what the week added up
 * to, and two ways on. Opened by Home (see src/lib/useGoalCelebration.ts) once per week, and closed by a tap outside it, "Nice!" or
 * after a few seconds.
 */
export default function GoalCelebrationScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const progress = useProgress();
  const { kind, minutes: minutesParam, goal: goalParam } = useLocalSearchParams<{ kind?: string; minutes?: string; goal?: string }>();
  const minutes = Math.round(Number(minutesParam));
  const goal = Math.round(Number(goalParam));
  const valid = kind === 'goal' && Number.isFinite(minutes) && minutes > 0 && minutes <= 16 * 60 * 7;
  const [locked, setLocked] = useState(true);
  // The ring closes on the goal first (canvas "BoshPlus more app moments", board 6), then the sheet rises.
  const mayPlay = useMayPlay();
  const [intro, setIntro] = useState(mayPlay && valid);
  const days = useStudyLog((s) => s.days);
  const ring = useMemo(() => {
    const today = dayKey();
    const byDay = minutesByDay(days);
    const cells = Array.from({ length: 14 }, (_, i) => heatLevel(byDay[addDays(today, i - 13)] ?? 0));
    const safeGoal = Number.isFinite(goal) && goal > 0 ? goal : minutes;
    // The last few minutes before the goal, counting up to where the week now stands.
    const from = Math.max(0, Math.min(minutes, Math.round(safeGoal * 0.84)));
    const steps = Array.from({ length: 8 }, (_, i) => formatDuration(Math.round(from + ((minutes - from) * i) / 7)));
    return { cells, todayLevel: cells[13], steps, goal: formatDuration(safeGoal) };
  }, [days, goal, minutes]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const title = t('celebrate.goalTitle');
  const body = t('celebrate.goalBody', { time: formatDuration(minutes), goal: formatDuration(Number.isFinite(goal) ? goal : minutes) });
  const weekXp = weekActivity(progress.daily).days.reduce((sum, d) => sum + (d.future ? 0 : d.xp), 0);

  useEffect(() => {
    if (intro) return;
    if (!valid) {
      close();
      return;
    }
    haptic.success();
    playSound('levelUp');
    AccessibilityInfo.announceForAccessibility(`${title} ${body}`);
    const timers = [setTimeout(() => setLocked(false), LOCK_MS), setTimeout(close, STAYS_MS)];
    return () => timers.forEach(clearTimeout);
    // Once, on arrival (after the ring moment, when there is one).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro]);
  if (!valid) return null;
  if (intro) return <TimeGoalMoment steps={ring.steps} goal={ring.goal} cells={ring.cells} todayLevel={ring.todayLevel} onDone={() => setIntro(false)} />;

  const tile = (icon: string, color: string, bg: string, value: string, label: string) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: bg }}>
      <Ms name={icon} color={color} fill />
      <T k="num" color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" center color={color} numberOfLines={2}>
        {label}
      </T>
    </View>
  );

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('celebrate.close')} onPress={() => !locked && close()} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: p.scrim }} />
      <ConfettiRain count={28} bursts={1} />
      <PopIn>
        <SheetBody style={{ alignItems: 'center', gap: 14 }}>
          <View accessible accessibilityRole="header" accessibilityLabel={t('celebrate.a11y')} style={{ alignItems: 'center', gap: 14, alignSelf: 'stretch' }}>
            <Ring value={100} color={K.mint} style={{ width: 176, height: 176 }} accessibilityLabel={title}>
              <Image source={images.trophy} contentFit="contain" style={{ width: 112, height: 112 }} accessibilityIgnoresInvertColors />
            </Ring>
            <T k="big" center>
              {title}
            </T>
            <T k="b" center color={p.sub} style={{ maxWidth: 300 }}>
              {body}
            </T>
          </View>
          <Row gap={8}>
            {tile('schedule', p.mintInk, p.mintBg, formatDuration(minutes), t('celebrate.studied'))}
            {tile('local_fire_department', p.orangeInk, p.orangeBg, String(progress.streak), t('celebrate.streak'))}
            {tile('bolt', p.goldInk, p.goldBg, weekXp.toLocaleString('en-US'), t('celebrate.xpWeek'))}
          </Row>
          <View style={{ alignSelf: 'stretch' }}>
            <Btn tone="mint" label={t('celebrate.close')} onPress={close} />
          </View>
          <LinkBtn center label={t('celebrate.biggerGoal')} onPress={() => router.replace('/study-time')} />
        </SheetBody>
      </PopIn>
    </View>
  );
}

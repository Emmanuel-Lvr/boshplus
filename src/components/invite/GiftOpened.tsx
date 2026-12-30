import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, IconBtn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Screen } from '@/components/layout/Screen';
import { EASE, kf, RollText, useAfter } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { useInvite } from '@/invite/store';
import { GIFT_DAYS } from '@/invite/types';
import { haptic } from '@/lib/haptics';
import { dayName, dayNumber } from '@/lib/plain-date';
import { addDays, dayKey } from '@/lib/progress';
import { playSound } from '@/lib/sounds';
import { usePremiumStore } from '@/premium/store';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

import { Gift, PaleRays, Pass } from './GiftArt';
import { useRun, type Run } from './run';

/** From the tap to the end: the lid flies off, the passes rise, one goes to each friend, the days are stamped. */
const OPEN_MS = 4200;
const CONFETTI = ['#FFC93C', '#ffffff', '#ff5d7d', '#22c55e', '#9adfff'];
const TOP = 356;

/** "Opened together": the gift opens for both friends. Tapping the gift opens it; it can be opened again. */
export function GiftOpened({ id, name, avatar, mine, doneAt, onBack }: { id: string; name: string | null; avatar: string | null; mine?: boolean; doneAt: string | null; onBack: () => void }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const p = kp();
  const language = useSettingsStore((s) => s.language);
  const me = useUserStore((s) => s.avatar);
  const expires = usePremiumStore((s) => s.expiresAt);
  const [wasOpened] = useState(() => useInvite.getState().opened.includes(id));
  const [open, setOpen] = useState(wasOpened);
  const run = useRun(OPEN_MS, { rest: wasOpened ? 'end' : 'start' });
  const jig = useRun(1000, { auto: !wasOpened, delay: 700 });
  const friend = name ?? t('invite.friendFallback');

  // The three days these are: the last ones of the student's Premium, so days already there are not counted twice.
  const last = expires ? dayKey(new Date(expires)) : addDays(dayKey(doneAt ? new Date(doneAt) : new Date()), GIFT_DAYS);
  const days = [3, 2, 1].map((n) => addDays(last, -n));

  const unwrap = () => {
    haptic.success();
    playSound('bonus');
    setOpen(true);
    useInvite.getState().markOpened(id);
    run.play();
  };
  useAfter(open && !wasOpened, 1900, () => haptic.tap());

  const lid = useAnimatedStyle(() => {
    const v = run.t.value;
    return { opacity: kf(v, OPEN_MS, [[10, 1], [22, 0]]), transform: [{ translateX: kf(v, OPEN_MS, [[2, 0], [20, 74]], EASE.out) }, { translateY: kf(v, OPEN_MS, [[2, 0], [20, -150]], EASE.out) }, { rotate: `${kf(v, OPEN_MS, [[2, 0], [20, 150]], EASE.out)}deg` }] };
  });
  const box = useAnimatedStyle(() => {
    const j = jig.t.value;
    return { transform: [{ rotate: `${kf(j, 1000, [[0, 0], [10, -6], [20, 6], [30, -5], [40, 5], [50, 0], [60, -6], [70, 6], [80, -5], [90, 5], [100, 0]])}deg` }, { scale: kf(run.t.value, OPEN_MS, [[0, 1], [3, 0.94], [8, 1.06], [48, 1], [58, 0.86]], EASE.inOut) }] };
  });
  const rays = useAnimatedStyle(() => ({ opacity: kf(run.t.value, OPEN_MS, [[4, 0], [16, 1]]), transform: [{ scale: kf(run.t.value, OPEN_MS, [[4, 0.4], [26, 1]], EASE.soft) }, { rotate: `${kf(run.t.value, OPEN_MS, [[4, -30], [100, 0]], EASE.out)}deg` }] }));
  const after = useAnimatedStyle(() => ({ opacity: kf(run.t.value, OPEN_MS, [[72, 0], [84, 1]]), transform: [{ translateY: kf(run.t.value, OPEN_MS, [[72, 12], [84, 0]], EASE.out) }] }));

  return (
    <Screen
      topColor="#7c4dff"
      tabBar={false}
      bottomPad={16}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 6 }}>
          {open ? <Btn tone="gold" label={t('invite.choosePaper')} onPress={() => router.replace('/(tabs)/practice')} /> : <Btn tone="gold" label={t('invite.openGift')} onPress={unwrap} />}
          <Row gap={10}>
            <Btn sm flex tone="lilac" label={t('invite.firstWeek')} onPress={() => router.push({ pathname: '/invite-week', params: { id } })} />
            {open ? <Btn sm flex tone="lilac" label={t('invite.openAgain')} onPress={unwrap} /> : null}
          </Row>
        </SoftFoot>
      }
    >
      <StatusBar style="light" />
      <View style={{ height: TOP }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: -insets.top - 400, bottom: 0, backgroundColor: '#7c4dff', borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden', alignItems: 'center' }}>
          <Animated.View style={[{ position: 'absolute', bottom: -160 }, rays]}>
            <PaleRays size={540} opacity={0.14} />
          </Animated.View>
        </View>
        <View style={{ position: 'absolute', left: 8, top: 6 }}>
          <IconBtn icon="arrow_back" color="#ffffff" label={t('community.back')} onPress={onBack} />
        </View>
        <Face run={run} side="left" name={t('invite.you')} avatar={me} />
        <Face run={run} side="right" name={friend} avatar={avatar} />
        {Array.from({ length: 26 }, (_, i) => (
          <Bit key={i} i={i} run={run} cx={width / 2} />
        ))}
        <FlyingPass run={run} side={-1} width={width} days={`${GIFT_DAYS}`} />
        <FlyingPass run={run} side={1} width={width} days={`${GIFT_DAYS}`} />
        <Animated.View style={[{ position: 'absolute', left: width / 2 - 75, bottom: 18, transformOrigin: 'bottom' }, box]}>
          <Pressable accessibilityRole="button" accessibilityLabel={open ? t('invite.openAgain') : t('invite.openGift')} onPress={unwrap}>
            <Gift size={150} lid={lid} />
          </Pressable>
        </Animated.View>
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 18 }}>
        <View accessible accessibilityRole="header" accessibilityLabel={open ? `${GIFT_DAYS} ${t('invite.daysFor', { name: friend })}` : t('invite.giftFor', { name: friend })} style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9 }}>
          {open ? (
            <RollText t={run.t} length={OPEN_MS} from={62} to={74} height={40}>
              {[
                <T key="0" size={30} lh={40} w="900" color={soft().ink} maxFontSizeMultiplier={1}>
                  0
                </T>,
                <T key="3" size={30} lh={40} w="900" color={soft().ink} maxFontSizeMultiplier={1}>
                  {GIFT_DAYS}
                </T>,
              ]}
            </RollText>
          ) : null}
          <T size={24} lh={32} w="900" numberOfLines={2} style={{ flexShrink: 1 }}>
            {t(open ? 'invite.daysFor' : 'invite.giftFor', { name: friend })}
          </T>
        </View>
        <T size={16} lh={23} w="700" center color={p.sub} style={{ marginTop: 4, paddingHorizontal: 12 }}>
          {!open ? t('invite.tapGift') : mine ? t('invite.openedFriend') : t('invite.openedMine', { name: friend })}
        </T>
        <Row gap={10} style={{ marginTop: 24 }}>
          {days.map((d, i) => (
            <View key={d} style={{ flex: 1, height: 74, borderRadius: 16, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center', marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
              <T size={13} lh={18} w="800" color={p.sub} numberOfLines={1} style={{ textTransform: 'capitalize' }}>
                {dayName(d, language)}
              </T>
              <T size={24} lh={30} w="900">
                {dayNumber(d)}
              </T>
              <Crown run={run} i={i} />
            </View>
          ))}
        </Row>
        <Animated.View style={[{ marginTop: 14 }, after]}>
          <T size={14} lh={20} w="700" center color={p.sub}>
            {t('invite.papersOpen')}
          </T>
        </Animated.View>
      </View>
    </Screen>
  );
}

function Face({ run, side, name, avatar }: { run: Run; side: 'left' | 'right'; name: string; avatar: string | null }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: kf(run.t.value, OPEN_MS, [[56, 1], [62, 1.16], [70, 1]], EASE.inOut) }] }));
  return (
    <Animated.View style={[{ position: 'absolute', top: 54, width: 104, alignItems: 'center' }, side === 'left' ? { left: 18 } : { right: 18 }, style]}>
      <View style={{ borderRadius: 44, borderWidth: 4, borderColor: '#ffffff' }}>
        <StudentAvatar id={avatar} size={78} />
      </View>
      <T size={17} lh={24} w="900" color="#ffffff" center numberOfLines={1} style={{ marginTop: 4 }}>
        {name}
      </T>
    </Animated.View>
  );
}

/** A pass rises out of the gift, waits, then flies to its friend. */
function FlyingPass({ run, side, width, days }: { run: Run; side: 1 | -1; width: number; days: string }) {
  const out = width / 2 - 70;
  const style = useAnimatedStyle(() => {
    const v = run.t.value;
    return { opacity: kf(v, OPEN_MS, [[8, 0], [12, 1]]), transform: [{ translateX: kf(v, OPEN_MS, [[8, 0], [30, side * 26], [40, side * 26], [60, side * out]], EASE.inOut) }, { translateY: kf(v, OPEN_MS, [[8, 60], [30, side < 0 ? -44 : -26], [40, side < 0 ? -44 : -26], [60, 0]], EASE.inOut) }, { rotate: `${kf(v, OPEN_MS, [[8, 0], [30, side * 7]])}deg` }, { scale: kf(v, OPEN_MS, [[8, 0.5], [30, 1]], EASE.back) }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: width / 2 - 37, top: 176 }, style]}>
      <Pass days={`+${days}`} />
    </Animated.View>
  );
}

function Bit({ run, i, cx }: { run: Run; i: number; cx: number }) {
  // Spread by the golden angle, so no two pieces go the same way.
  const a = (i * 137.5 * Math.PI) / 180;
  const far = 90 + ((i * 53) % 90);
  const dx = Math.cos(a) * far;
  const dy = Math.sin(a) * far * 0.8 - 60;
  const style = useAnimatedStyle(() => {
    const v = run.t.value;
    return { opacity: kf(v, OPEN_MS, [[10, 0], [12, 1], [42, 1], [58, 0]]), transform: [{ translateX: kf(v, OPEN_MS, [[10, 0], [36, dx]], EASE.soft) }, { translateY: kf(v, OPEN_MS, [[10, 0], [34, dy], [58, dy + 110]], EASE.inOut) }, { rotate: `${kf(v, OPEN_MS, [[10, 0], [58, 220 + i * 40]])}deg` }] };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: cx - 5, top: 220, width: i % 3 ? 10 : 7, height: i % 2 ? 13 : 9, borderRadius: 3, backgroundColor: CONFETTI[i % CONFETTI.length] }, style]} />;
}

/** A crown stamped on a day. */
function Crown({ run, i }: { run: Run; i: number }) {
  const at = 72 + i * 7;
  const style = useAnimatedStyle(() => ({ opacity: kf(run.t.value, OPEN_MS, [[at, 0], [at + 2, 1]]), transform: [{ scale: kf(run.t.value, OPEN_MS, [[at, 2.4], [at + 8, 1]], EASE.back) }, { rotate: `${kf(run.t.value, OPEN_MS, [[at, -40], [at + 8, 12]], EASE.back)}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: -6, top: -14 }, style]}>
      <ArtIcon name="ui-crown" size={30} />
    </Animated.View>
  );
}

import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { K, KCard, T, kp } from '@/components/kit';
import { Fly, RingBurst, Roll, useAnchor, useMomentTimer, useStage } from '@/components/home/Moments';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useCommunityMoments } from '@/store/communityMoments';

import { RoundBtn } from './Square';


/**
 * Community's custom moments (canvas "BoshPlus Community redesign", animation boards A to F): the "best answer" seal, hearts
 * floating off a like, a reply flying into the bell, Ollie checking a question before it posts, passing someone on the League
 * and the podium's crown. Each plays once, for something that just happened; none moves under Reduce Motion.
 */

/** The small rose count on the replies button. */
export function CountBadge({ value }: { value: string }) {
  const p = kp();
  return (
    <View style={{ minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 999, backgroundColor: K.rose, borderWidth: 2, borderColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
      <T w="900" size={11} lh={12} color="#ffffff" maxFontSizeMultiplier={1}>
        {value}
      </T>
    </View>
  );
}

/** A start time (ms from now) that differs a hair from the last one, so a part keyed on it replays even for the same plan. */
export const freshAt = (ms: number) => ms + (Date.now() % 997) / 1000;

const REPLY_FLIGHT = 900;

/**
 * The replies button at the top of the Study Square (the reply picture, with the number of new replies on your questions).
 * When that number goes up while you are here (or since you last saw it), a reply picture loops in from the bottom of the
 * screen with a dotted trail, the button rings and the badge rolls to the new number (board C).
 * Needs a `MomentStage` with a `FlightLayer` round the screen.
 */
export function BellMoment({ unread, loaded, label, onPress }: { unread: number; loaded: boolean; label: string; onPress: () => void }) {
  const calm = useReducedMotion();
  const seen = useCommunityMoments((s) => s.unreadSeen);
  const stage = useStage();
  const anchor = useAnchor('bell');
  const fresh = (from: number) => (!calm && loaded && from < unread ? { from, to: unread, at: freshAt(REPLY_FLIGHT) } : null);
  const [play, setPlay] = useState(() => (seen === null ? null : fresh(seen)));
  const [lastUnread, setLastUnread] = useState(unread);
  if (unread !== lastUnread) {
    setLastUnread(unread);
    if (seen !== null && loaded) setPlay(fresh(Math.min(seen, lastUnread)));
  }
  // The server's count is the truth: note it once it has answered.
  useEffect(() => {
    if (loaded && seen !== unread) useCommunityMoments.getState().setUnreadSeen(unread);
  }, [loaded, seen, unread]);
  useEffect(() => {
    if (play && stage) stage.fly({ x: 34, y: Dimensions.get('window').height * 0.62 }, 'bell', { kind: 'reply', duration: REPLY_FLIGHT, bend: 150 });
  }, [play, stage]);
  useMomentTimer(play?.at, () => haptic.tap());

  const r = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    r.value = withDelay(play.at, withSequence(withTiming(-18, { duration: 90 }), withTiming(14, { duration: 110 }), withTiming(-8, { duration: 100 }), withTiming(0, { duration: 120 })));
  }, [play, r]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <View ref={anchor}>
      <Animated.View style={[{ transformOrigin: 'top' }, ring]}>
        <RoundBtn label={label} onPress={onPress}>
          <ArtIcon name="icon-my-questions" size={28} />
        </RoundBtn>
      </Animated.View>
      {unread > 0 ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: -2, right: -2 }}>
          <Roll from={String(play?.from ?? unread)} to={String(unread)} at={play ? play.at + 60 : null} height={18} render={(v) => (v === '0' ? <View style={{ height: 18 }} /> : <CountBadge value={v} />)} />
        </View>
      ) : null}
    </View>
  );
}

const SPARKS = [0, 60, 120, 180, 240, 300].map((a, i) => ({ a, color: [K.mint, K.gold, K.blue, K.mint, K.gold, '#ff5c9e'][i] }));

/**
 * The asker chose this answer: a gold seal stamps down on the card with a squash, a gold ring and sparks burst from it, the
 * card glows green, and the seal lifts away leaving the "Best answer" ribbon. `at`: ms from now.
 */
export function HelpedSeal({ at }: { at: number }) {
  const v = useSharedValue(0);
  const glow = useSharedValue(0);
  useEffect(() => {
    v.value = 0;
    v.value = withDelay(at, withSequence(withTiming(1, { duration: 260, easing: Easing.in(Easing.quad) }), withTiming(1.12, { duration: 90 }), withTiming(1, { duration: 120 }), withTiming(1, { duration: 1100 }), withTiming(2, { duration: 300 })));
    glow.value = 0;
    glow.value = withDelay(at + 300, withSequence(withTiming(1, { duration: 300 }), withTiming(1, { duration: 1000 }), withTiming(0, { duration: 600 })));
  }, [at, v, glow]);
  const seal = useAnimatedStyle(() => {
    const x = v.value;
    if (x <= 1) return { opacity: x === 0 ? 0 : Math.min(1, x * 2), transform: [{ translateY: -140 * (1 - x) }, { rotate: `${-35 * (1 - x)}deg` }, { scale: 2.6 - 1.6 * x }] };
    if (x <= 1.12) return { opacity: 1, transform: [{ scaleX: 1 + 1.5 * (x - 1) }, { scaleY: 1 - 1.5 * (x - 1) }] };
    return { opacity: 2 - x, transform: [{ translateY: -20 * (x - 1) }, { scale: 1 - 0.4 * (x - 1) }] };
  });
  const ring = useAnimatedStyle(() => ({ opacity: glow.value }));
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: -6, borderRadius: 26, borderWidth: 6, borderColor: 'rgba(34,197,94,0.22)' }, ring]} />
      <View pointerEvents="none" style={{ position: 'absolute', top: -26, left: 0, right: 0, alignItems: 'center' }}>
        <View style={{ width: 0, height: 0, top: 36 }}>
          <RingBurst at={at + 260} size={100} color={K.gold} />
          {SPARKS.map((s, i) => (
            <Fly key={i} at={at + 280} dx={Math.sin((s.a * Math.PI) / 180) * 80} dy={-Math.cos((s.a * Math.PI) / 180) * 80} spin={s.a} duration={520}>
              <View style={{ width: 9, height: 16, borderRadius: 4, backgroundColor: s.color }} />
            </Fly>
          ))}
        </View>
        <Animated.View style={[{ width: 72, height: 72, borderRadius: 999, backgroundColor: K.gold, boxShadow: '0 5px 0 0 #dda312', borderWidth: 5, borderColor: '#ffdf7a', alignItems: 'center', justifyContent: 'center' }, seal]}>
          <ArtIcon name="ui-done" size={44} />
        </Animated.View>
      </View>
    </>
  );
}

/** Unrolls its child from the left like a ribbon, `at` ms from now (shows it as it is without a moment). */
export function Unroll({ at, children }: { at: number | null; children: ReactNode }) {
  const calm = useReducedMotion();
  const playing = at !== null && !calm;
  const v = useSharedValue(playing ? 0 : 1);
  useEffect(() => {
    if (!playing) return;
    v.value = 0;
    v.value = withDelay(at, withTiming(1, { duration: 420, easing: Easing.inOut(Easing.cubic) }));
  }, [playing, at, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.value > 0 ? 1 : 0, transform: [{ scaleX: Math.max(0.01, v.value) }] }));
  return <Animated.View style={[{ alignSelf: 'flex-start', transformOrigin: 'left' }, anim]}>{children}</Animated.View>;
}

const HEARTS = [
  { dx: -18, dy: -96, size: 24, delay: 0 },
  { dx: 22, dy: -110, size: 18, delay: 110 },
  { dx: -4, dy: -124, size: 14, delay: 220 },
];

/** Little hearts that float up off a like, each on its own drift. `at`: ms from now. */
export function HeartsUp({ at }: { at: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 10, top: 10, width: 0, height: 0 }}>
      {HEARTS.map((h, i) => (
        <Fly key={i} at={at + h.delay} dx={h.dx} dy={h.dy} spin={i % 2 ? 16 : -18} duration={900}>
          <ArtIcon name="alert-like" size={h.size} />
        </Fly>
      ))}
    </View>
  );
}

const CHECKS: StringKey[] = ['ask.rule2', 'ask.rule1', 'ask.rule3'];

/**
 * Posting a question (board D): while the server's safety check reads it, a violet beam scans the question and Ollie's shield
 * stands by; once it passes (`passed`, ms from now) the three rules tick on one by one, the card winds up and flies off to
 * the class, and "Posted!" pops. The ticks only come after the server said yes: they never claim a check that did not happen.
 */
export function PostCheckOverlay({ tag, title, body, passed }: { tag: ReactNode; title: string; body: string; passed: number | null }) {
  const t = useT();
  const p = kp();
  const beam = useSharedValue(0);
  const shield = useSharedValue(0);
  const fly = useSharedValue(0);
  const shown = useSharedValue(0);
  const [cardH, setCardH] = useState(140);
  useEffect(() => {
    shown.value = withTiming(1, { duration: 220 });
    shield.value = withDelay(150, withSequence(withTiming(1.2, { duration: 220, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 120 })));
    beam.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [beam, shield, shown]);
  useEffect(() => {
    if (passed === null) return;
    fly.value = withDelay(passed + 620, withSequence(withTiming(-0.15, { duration: 160, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 520, easing: Easing.in(Easing.cubic) })));
  }, [passed, fly]);
  const scrim = useAnimatedStyle(() => ({ opacity: 0.94 * shown.value }));
  const beamStyle = useAnimatedStyle(() => ({ opacity: fly.value > 0 ? 0 : 1, transform: [{ translateY: (cardH - 8) * beam.value }] }));
  const card = useAnimatedStyle(() => {
    const f = fly.value;
    if (f < 0) return { transform: [{ translateY: -40 * f }, { scaleX: 1 + f * 0.4 }, { scaleY: 1 + f * 0.7 }, { rotate: `${-24 * f}deg` }] };
    return { opacity: f > 0.85 ? (1 - f) / 0.15 : 1, transform: [{ translateX: 240 * f }, { translateY: -420 * f }, { rotate: `${-32 * f}deg` }, { scale: 1 - 0.75 * f }] };
  });
  const shieldStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, shield.value) * (1 - Math.max(0, fly.value)), transform: [{ scale: shield.value }] }));
  return (
    <View pointerEvents="auto" style={StyleSheet.absoluteFill} accessibilityViewIsModal accessibilityLiveRegion="polite" accessibilityLabel={passed === null ? t('ask.checking') : t('ask.moment.posted')}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: p.bg }, scrim]} />
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 18, paddingBottom: 60, gap: 16 }}>
        <View>
          <Animated.View style={card} onLayout={(e) => setCardH(e.nativeEvent.layout.height)}>
            <KCard style={{ gap: 8, overflow: 'hidden' }}>
              {tag}
              <T k="h3" numberOfLines={3}>
                {title}
              </T>
              {body ? (
                <T k="sm" color={p.sub} numberOfLines={3}>
                  {body}
                </T>
              ) : null}
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 6, borderRadius: 3, backgroundColor: K.violet, boxShadow: '0 0 18px 6px rgba(124,77,255,0.35)' }, beamStyle]} />
            </KCard>
          </Animated.View>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: -6, top: -24 }, shieldStyle]}>
            <ArtIcon name="icon-safe" size={54} />
          </Animated.View>
        </View>
        <View style={{ gap: 8 }}>
          {CHECKS.map((k, i) => (
            <CheckLine key={k} label={t(k)} at={passed === null ? null : passed + i * 140} />
          ))}
        </View>
        {passed !== null ? <PostedPill at={passed + 1180} /> : null}
      </View>
    </View>
  );
}

/** One rule under the card: a waiting dot while the check runs, then a tick that pops in. */
function CheckLine({ label, at }: { label: string; at: number | null }) {
  const p = kp();
  const v = useSharedValue(0);
  useEffect(() => {
    if (at === null) return;
    v.value = withDelay(at, withSequence(withTiming(1.25, { duration: 180, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 120 })));
  }, [at, v]);
  const tick = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value), transform: [{ scale: Math.max(0.4, v.value) }] }));
  const dot = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, v.value) }));
  const words = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * Math.min(1, v.value) }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ position: 'absolute', width: 10, height: 10, borderRadius: 999, backgroundColor: p.line }, dot]} />
        <Animated.View style={tick}>
          <ArtIcon name="ui-done" size={24} />
        </Animated.View>
      </View>
      <Animated.View style={[{ flex: 1 }, words]}>
        <T w="800" color={p.mintInk}>
          {label}
        </T>
      </Animated.View>
    </View>
  );
}

function PostedPill({ at }: { at: number }) {
  const t = useT();
  const p = kp();
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(at, withSequence(withTiming(1.08, { duration: 220, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 120 })));
  }, [at, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value), transform: [{ translateY: 16 * (1 - Math.min(1, v.value)) }, { scale: 0.8 + 0.2 * v.value }] }));
  return (
    <Animated.View style={[{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingLeft: 10, paddingRight: 18, borderRadius: 999, backgroundColor: p.hero, boxShadow: `0 5px 0 0 ${p.heroEdge}` }, anim]}>
      <Image source={images.friends} contentFit="contain" style={{ width: 40, height: 34 }} accessibilityIgnoresInvertColors />
      <T w="900" color="#ffffff">
        {t('ask.moment.posted')}
      </T>
    </Animated.View>
  );
}

/** When the post-check moment, once passed, has finished and the next screen may open. */
export const POST_DONE = 2000;

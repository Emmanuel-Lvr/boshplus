import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { firstPlace, placesOf, type Place } from '@/invite/track';
import type { InviteState } from '@/invite/types';
import { haptic } from '@/lib/haptics';
import { isDark } from '@/theme';

import { Heart } from './GiftArt';
import { useRun, type Run } from './run';

const STOP = 48;
const CHEER_MS = 1100;

/** "Your friends": this month's five places on one track, ending in the crown. Tapping a place says who it is. */
export function FriendTrack({ state, onCheer }: { state: InviteState; onCheer: (id: string) => Promise<boolean> }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const places = placesOf(state);
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.min(picked ?? firstPlace(places), places.length - 1);
  const [width, setWidth] = useState(0);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const hearts = useRun(CHEER_MS);
  const fill = useRun(900, { auto: true, delay: 500 });
  const step = width > STOP ? (width - STOP) / (places.length - 1) : 0;
  const reached = places.findLastIndex((x) => x.kind === 'done');
  const place = places[at];
  const friend = 'friend' in place ? place.friend : null;
  const last = at === places.length - 1;

  const title = friend ? friend.name : last ? (state.gold ? t('invite.goldWon') : t('invite.placeGold')) : t('invite.place', { n: at + 1 });
  const body = !friend
    ? last
      ? t('invite.place', { n: at + 1 })
      : t('invite.placeFree')
    : friend.status === 'done'
      ? t('invite.friendDone')
      : sent === friend.id || friend.cheered
        ? t('invite.friendCheered')
        : t('invite.friendWaiting');

  const cheer = async () => {
    if (!friend || sending) return;
    setSending(true);
    setFailed(false);
    hearts.play();
    const ok = await onCheer(friend.id);
    setSending(false);
    setFailed(!ok);
    if (ok) {
      haptic.success();
      setSent(friend.id);
    } else haptic.warning();
  };

  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: kf(fill.t.value, 900, [[0, 0], [100, 1]], EASE.inOut) }] }));

  return (
    <SoftCard>
      <Row gap={8} between>
        <T k="h3" size={18} lh={24} w="900" accessibilityRole="header">
          {t('invite.friends')}
        </T>
        <T size={14} lh={19} w="800" color={p.sub}>
          {t('invite.monthCount', { n: state.month, total: state.limit })}
        </T>
      </Row>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 60, marginTop: 12 }}>
        <View style={{ position: 'absolute', left: STOP / 2, right: STOP / 2, top: 20, height: 8, borderRadius: 4, backgroundColor: s.track }} />
        {reached > 0 ? <Animated.View style={[{ position: 'absolute', left: STOP / 2, top: 20, width: reached * step, height: 8, borderRadius: 4, backgroundColor: '#22c55e', transformOrigin: 'left' }, bar]} /> : null}
        {width
          ? places.map((x, i) => (
              <Stop key={i} place={x} i={i} left={i * step} last={i === places.length - 1} gold={state.gold} on={i === at} enter={fill} label={'friend' in x ? x.friend.name : t('invite.place', { n: i + 1 })} onPress={() => setPicked(i)} />
            ))
          : null}
        {friend ? <CheerHearts run={hearts} from={{ x: width - 50, y: 88 }} to={{ x: at * step + 12, y: 10 }} /> : null}
      </View>
      <Row gap={10} style={{ minHeight: 52, marginTop: 6 }}>
        <View style={{ flex: 1, minWidth: 0 }} accessibilityLiveRegion="polite">
          <T w="900" size={16} lh={21} numberOfLines={2}>
            {title}
          </T>
          <T size={14} lh={19} w="700" color={failed ? p.roseInk : p.sub}>
            {failed ? t('invite.cheerFailed') : body}
          </T>
        </View>
        {friend?.status === 'waiting' && !friend.cheered && sent !== friend.id ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('invite.cheerOn', { name: friend.name })} disabled={sending} onPress={() => void cheer()} style={{ marginBottom: 3 }}>
            {({ pressed }) => (
              <View style={[{ height: 44, paddingHorizontal: 14, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: isDark() ? p.roseBg : '#ffe4e9' }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${isDark() ? p.line : '#f5c3cd'}` }]}>
                <Heart size={20} />
                <T w="900" size={15} lh={20} color={isDark() ? p.roseInk : '#8f0f2d'}>
                  {t('invite.cheer')}
                </T>
              </View>
            )}
          </Pressable>
        ) : null}
      </Row>
    </SoftCard>
  );
}

function Stop({ place, i, left, last, gold, on, enter, label, onPress }: { place: Place; i: number; left: number; last: boolean; gold: boolean; on: boolean; enter: Run; label: string; onPress: () => void }) {
  const p = kp();
  const s = soft();
  const badge = useAnimatedStyle(() => ({ transform: [{ scale: kf(enter.t.value, 900, [[i * 18, 0], [i * 18 + 14, 1.25], [i * 18 + 24, 1]], EASE.out) }] }));
  const plain = place.kind === 'free' || place.kind === 'later';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      hitSlop={6}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ position: 'absolute', left, top: 0, width: STOP, height: STOP, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ width: STOP, height: STOP, borderRadius: STOP / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: on && !plain ? '#7c4dff' : p.card }}>
        {'friend' in place ? (
          <View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: p.card, overflow: 'hidden' }}>
            <StudentAvatar id={place.friend.avatar} size={38} />
          </View>
        ) : (
          <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: on ? '#7c4dff' : isDark() ? '#4a4080' : '#cfc6f5', backgroundColor: p.card }}>
            {last ? <ArtIcon name="ui-crown" size={28} /> : <Ms name="add" size={22} color={s.ink} />}
          </View>
        )}
      </View>
      {place.kind === 'waiting' ? <WaitingRing /> : null}
      {place.kind === 'done' ? (
        <Animated.View style={[{ position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: p.card, backgroundColor: '#11803c', alignItems: 'center', justifyContent: 'center' }, badge]}>
          <Ms name="check" size={14} color="#ffffff" />
        </Animated.View>
      ) : null}
      {last && !plain && gold ? (
        <View style={{ position: 'absolute', top: -14 }}>
          <ArtIcon name="ui-crown" size={24} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** A dashed gold ring that turns slowly: this friend still has a lesson to finish. */
function WaitingRing() {
  const calm = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    turn.set(withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1));
    return () => cancelAnimation(turn);
  }, [calm, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -3, top: -3 }, style]}>
      <Svg width={54} height={54}>
        <Circle cx={27} cy={27} r={25} fill="none" stroke="#e8a712" strokeWidth={3.5} strokeDasharray="8 7.7" strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

/** Three hearts that fly from the button to the friend. */
function CheerHearts({ run, from, to }: { run: Run; from: { x: number; y: number }; to: { x: number; y: number } }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <CheerHeart key={i} i={i} run={run} fx={from.x} fy={from.y} tx={to.x} ty={to.y} />
      ))}
    </>
  );
}

function CheerHeart({ i, run, fx, fy, tx, ty }: { i: number; run: Run; fx: number; fy: number; tx: number; ty: number }) {
  const style = useAnimatedStyle(() => {
    const v = run.t.value - i * 130;
    const x = kf(v, 840, [[0, fx], [100, tx]], EASE.inOut);
    const y = kf(v, 840, [[0, fy], [45, Math.min(fy, ty) - 26 - i * 10], [100, ty]], EASE.inOut);
    return { opacity: v <= 0 ? 0 : kf(v, 840, [[0, 0], [10, 1], [88, 1], [100, 0]]), transform: [{ translateX: x }, { translateY: y }, { scale: kf(v, 840, [[0, 0.4], [30, 1.2], [100, 0.7]]) }, { rotate: `${kf(v, 840, [[0, -20], [100, 16]])}deg` }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, style]}>
      <Heart size={26} />
    </Animated.View>
  );
}

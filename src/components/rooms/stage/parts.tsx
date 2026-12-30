import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { cubic, kf } from '@/components/moments/kit';
import { useGlide } from '@/components/room/glide';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import { haptic } from '@/lib/haptics';
import { REACTIONS, SPECTATOR_REACTIONS, type Reaction } from '@/rooms/quiz/rules';
import type { RoomState } from '@/rooms/quiz/types';
import { isDark } from '@/theme';

import { ReactionPicture } from './art';
import { GOLD, PLATE } from './look';

/** The one thing the page is saying, and a line under it. It comes in anew whenever the words change. */
export function Says({ title, sub, size = 20, center = true, style }: { title: string; sub?: string | null; size?: number; center?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View key={title} entering={FadeInDown.duration(300)} accessibilityLiveRegion="polite" style={style}>
      <T size={size} lh={Math.round(size * 1.28)} w="900" center={center} accessibilityRole="header">
        {title}
      </T>
      {sub ? (
        <T size={15} lh={21} w="700" center={center} color={kp().sub} style={{ marginTop: 2 }}>
          {sub}
        </T>
      ) : null}
    </Animated.View>
  );
}

/** A dark pill on the stage. */
export function Plate({ children, label, big, style }: { children?: ReactNode; label?: string; big?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ minHeight: big ? 40 : 32, paddingHorizontal: big ? 18 : 12, borderRadius: 22, backgroundColor: PLATE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, style]}>
      {children}
      {label ? (
        <T size={big ? 17 : 14} lh={big ? 22 : 18} w="900" color="#ffffff" maxFontSizeMultiplier={1.2}>
          {label}
        </T>
      ) : null}
    </View>
  );
}

/** Puts a pill in the middle of the stage at a height. */
export const Middle = ({ top, children }: { top: number; children: ReactNode }) => (
  <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top, alignItems: 'center' }}>
    {children}
  </View>
);

/** A white card on a lilac lip that can be pressed. */
export function Tap({ onPress, label, hint, disabled, selected, children, style, role = 'button' }: { onPress?: () => void; label: string; hint?: string; disabled?: boolean; selected?: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; role?: 'button' | 'radio' }) {
  const p = kp();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, ...(selected === undefined ? {} : role === 'radio' ? { checked: selected } : { selected }) }}
      disabled={disabled || !onPress}
      onPress={() => {
        haptic.tap();
        onPress?.();
      }}
      style={{ marginBottom: 4, opacity: disabled ? 0.5 : 1 }}
    >
      {({ pressed }) => (
        <View style={[{ borderRadius: 20, backgroundColor: selected ? '#7c4dff' : p.card }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${selected ? '#5a2fd6' : soft().lip}` }, style]}>{children}</View>
      )}
    </Pressable>
  );
}

/** A row of a page that leads somewhere: a picture, two lines, an arrow. */
export function GoRow({ art, picture, title, sub, onPress, go }: { art?: ArtName; picture?: number; title: string; sub?: string; onPress: () => void; go?: string }) {
  const p = kp();
  return (
    <Tap onPress={onPress} label={sub ? `${title}. ${sub}` : title} style={{ minHeight: 68, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {art ? <ArtIcon name={art} size={44} /> : picture ? <Image source={picture} contentFit="contain" style={{ width: 44, height: 44 }} accessible={false} accessibilityIgnoresInvertColors /> : null}
      <View style={{ flex: 1 }}>
        <T size={16} lh={21} w="900" numberOfLines={2}>
          {title}
        </T>
        {sub ? (
          <T size={14} lh={18} w="700" color={p.sub} numberOfLines={2}>
            {sub}
          </T>
        ) : null}
      </View>
      {go ? (
        <T size={15} lh={20} w="900" color={soft().ink}>
          {go}
        </T>
      ) : (
        <Icon name="chevron_right" size={24} color={soft().ink} />
      )}
    </Tap>
  );
}

/** A few choices side by side; the chosen one is violet and a touch bigger. */
export function Pick<K extends string | number>({ items, value, onChange, label }: { items: { key: K; label: string; a11y?: string }[]; value: K; onChange: (key: K) => void; label: string }) {
  const dark = isDark();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 6 }}>
      {items.map((i) => {
        const on = i.key === value;
        return (
          <Pressable
            key={String(i.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={i.a11y ?? i.label}
            onPress={() => {
              haptic.select();
              onChange(i.key);
            }}
            style={{ flex: 1, minHeight: 44, borderRadius: 14, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#7c4dff' : dark ? '#322a5e' : '#ece8ff' }}
          >
            <T size={15} lh={19} w="900" center color={on ? '#ffffff' : soft().ink} numberOfLines={2} maxFontSizeMultiplier={1.2}>
              {i.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const REST_MS = 1500;

/** The reactions under a race or a waiting room. They rest a moment after one is sent, as the server ignores a second. */
export function Reactions({ onReact, watcher }: { onReact: (kind: Reaction) => void; watcher?: boolean }) {
  const t = useT();
  const [resting, setResting] = useState(false);
  useEffect(() => {
    if (!resting) return;
    const id = setTimeout(() => setResting(false), REST_MS);
    return () => clearTimeout(id);
  }, [resting]);
  const o = useGlide(resting ? 0.45 : 1, { ms: 250 });
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  const kinds: readonly Reaction[] = watcher ? SPECTATOR_REACTIONS : REACTIONS;
  return (
    <Animated.View accessibilityRole="toolbar" accessibilityLabel={t('qr.sendReaction')} style={[{ flexDirection: 'row', marginHorizontal: -8 }, watcher ? { width: 180, alignSelf: 'center' } : null, style]}>
      {kinds.map((kind) => {
        const label = t(`qr.react.${kind}` as StringKey);
        return (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: resting }}
            disabled={resting}
            onPress={() => {
              haptic.tap();
              setResting(true);
              onReact(kind);
            }}
            style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 6 }}
          >
            {({ pressed }) => (
              <>
                <View style={[{ width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: kp().card, marginBottom: 1 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${soft().lip}` }]}>
                  <ReactionPicture kind={kind} size={30} />
                </View>
                <T size={13} lh={17} w="800" center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>
                  {label}
                </T>
              </>
            )}
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

const FLIGHT_MS = 1900;
const FLY = 44;

/** A reaction on its way from the bottom of the stage to whoever sent it. */
function Flying({ kind, from, to }: { kind: Reaction; from: { x: number; y: number }; to: { x: number; y: number } }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 0.7 : 0);
  useEffect(() => {
    v.value = calm ? withDelay(1500, withTiming(1, { duration: 300 })) : withTiming(1, { duration: FLIGHT_MS, easing: Easing.linear });
  }, [calm, v]);
  const { x: fx, y: fy } = from;
  const { x: tx, y: ty } = to;
  const style = useAnimatedStyle(() => {
    const p = Math.min(1, v.value / 0.62);
    const go = cubic(0.3, 0.6, 0.4, 1, p);
    const pct = v.value * 100;
    return {
      opacity: kf(pct, 100, [[0, 0], [10, 1], [84, 1], [100, 0]]),
      transform: [
        { translateX: fx + (tx - fx) * go - FLY / 2 },
        { translateY: fy + (ty - fy) * go - FLY / 2 - Math.sin(p * Math.PI) * 34 - kf(pct, 100, [[84, 0], [100, 18]]) },
        { rotate: `${kf(pct, 100, [[0, 0], [45, 12], [66, 0]])}deg` },
        { scale: kf(pct, 100, [[0, 0.7], [50, 1.2], [66, 1]]) },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, style]}>
      <ReactionPicture kind={kind} size={FLY} />
    </Animated.View>
  );
}

/** Everybody's reactions, each flying to the one who sent it. Only those sent while this is on screen. */
export function ReactionFlights({ state, nowMs, from, spotOf }: { state: RoomState; nowMs: number; from: { x: number; y: number }; spotOf: (pid: string) => { x: number; y: number } | null }) {
  const t = useT();
  const [since] = useState(nowMs - 1200);
  const fresh = state.reactions.filter((r) => Date.parse(r.at) >= since).slice(-6);
  const last = fresh[fresh.length - 1];
  const who = last ? state.players.find((x) => x.pid === last.pid) : undefined;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {last ? <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${who?.you ? t('qr.you') : (who?.name ?? t('qr.someone'))}: ${t(`qr.react.${last.kind}` as StringKey)}`} style={{ position: 'absolute', width: 1, height: 1 }} /> : null}
      {fresh.map((r) => (
        <Flying key={`${r.pid}:${r.at}`} kind={r.kind} from={from} to={spotOf(r.pid) ?? { x: from.x, y: from.y - 260 }} />
      ))}
    </View>
  );
}

/** Seconds left in a gold circle. The last few give a small beat. */
export function GoldClock({ seconds, label, beat }: { seconds: number; label: string; beat?: boolean }) {
  const calm = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (!calm && beat && seconds > 0 && seconds <= 5) v.value = withSequence(withTiming(1.14, { duration: 110 }), withTiming(1, { duration: 220 }));
  }, [beat, calm, seconds, v]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: v.value }] }));
  return (
    <Animated.View accessible accessibilityRole="timer" accessibilityLabel={label} style={[{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: GOLD.bg }, style]}>
      <T size={19} lh={24} w="900" color={GOLD.ink} maxFontSizeMultiplier={1.05} style={{ fontVariant: ['tabular-nums'] }}>
        {seconds}
      </T>
    </Animated.View>
  );
}

/** Counts from one number to another in steps a slow phone can follow: 0 to 1 over `ms`, starting when `play` is true. */
export function useFraction(ms: number, play: boolean): number {
  const calm = useReducedMotion();
  const [f, setF] = useState(0);
  useEffect(() => {
    if (!play || calm) return;
    const start = Date.now();
    const id = setInterval(() => {
      const next = Math.min(1, (Date.now() - start) / ms);
      setF(next);
      if (next === 1) clearInterval(id);
    }, 90);
    return () => clearInterval(id);
  }, [calm, ms, play]);
  return play ? (calm ? 1 : f) : 0;
}

/** Plays a scene step by step: the number of the step it is on, the last one straight away under Reduce Motion. */
export function useBeats(ms: readonly number[], play = true): [beat: number, skip: () => void] {
  const calm = useReducedMotion();
  const [beat, setBeat] = useState(0);
  const still = calm || !play;
  const wait = ms[beat];
  useEffect(() => {
    if (still || wait === undefined) return;
    const id = setTimeout(() => setBeat((b) => b + 1), wait);
    return () => clearTimeout(id);
  }, [beat, still, wait]);
  return [still ? ms.length : beat, () => setBeat(ms.length)];
}

/** Something went wrong, in the server's own words. */
export function Trouble({ text }: { text: string }) {
  const p = kp();
  return (
    <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
      <T k="sm" w="800" center color={p.roseInk}>
        {text}
      </T>
    </View>
  );
}

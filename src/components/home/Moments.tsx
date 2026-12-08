import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type HostInstance, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ArtIcon } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';

/**
 * The building blocks of Home's big moments (canvas "BoshPlus Home animations"): named anchors that a spark or a coin can fly
 * between, the flights themselves, numbers that roll like a counter and a picture that flips like a coin. Nothing here moves
 * under Reduce Motion (or in tests): Home then simply shows how things now stand.
 */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const measure = (node: HostInstance | null | undefined): Promise<Box | null> =>
  new Promise((resolve) => {
    if (!node || typeof node.measureInWindow !== 'function') return resolve(null);
    node.measureInWindow((x: number, y: number, w: number, h: number) => resolve(w || h ? { x, y, w, h } : null));
  });

export type FlightKind = 'spark' | 'coin' | 'reply';

interface FlightSpec {
  id: number;
  kind: FlightKind;
  from: { x: number; y: number };
  to: { x: number; y: number };
  delay: number;
  duration: number;
  bend: number;
}

interface StageApi {
  setLayer: (node: HostInstance | null) => void;
  setAnchor: (name: string, node: HostInstance | null) => void;
  anchor: (name: string) => HostInstance | null;
  /**
   * Sends a spark, coin or reply picture from one anchor (or a point on the screen, in window points) to another, `delay` ms
   * from now. Does nothing if either is not on screen.
   */
  fly: (from: string | { x: number; y: number }, to: string, opts: { kind: FlightKind; delay?: number; duration?: number; bend?: number }) => void;
}

const StageContext = createContext<StageApi | null>(null);
const FlightsContext = createContext<FlightSpec[]>([]);

/** A named spot on Home that a moment can fly from or to (the streak flame, the XP pill...). Spread the result as `ref`. */
export function useAnchor(name: string) {
  const stage = useContext(StageContext);
  return useCallback(
    (node: HostInstance | null) => {
      stage?.setAnchor(name, node);
    },
    [stage, name],
  );
}

export function useStage(): StageApi | null {
  return useContext(StageContext);
}

/** Wraps Home: holds the anchors and the flights in the air (drawn by `FlightLayer`). */
export function MomentStage({ children }: { children: ReactNode }) {
  const anchors = useRef(new Map<string, HostInstance>());
  const layer = useRef<HostInstance>(null);
  const [flights, setFlights] = useState<FlightSpec[]>([]);
  const nextId = useRef(1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const api = useMemo<StageApi>(
    () => ({
      setLayer: (node) => {
        layer.current = node;
      },
      setAnchor: (name, node) => {
        if (node) anchors.current.set(name, node);
        else anchors.current.delete(name);
      },
      anchor: (name) => anchors.current.get(name) ?? null,
      fly: (from, to, { kind, delay = 0, duration = kind === 'spark' ? 720 : 620, bend = 60 }) => {
        // Measured as the flight starts, so whatever moved in the meantime (a card growing) is where it is now.
        timers.current.push(
          setTimeout(async () => {
            const [a, b, l] = await Promise.all([typeof from === 'string' ? measure(anchors.current.get(from)) : Promise.resolve({ ...from, w: 0, h: 0 }), measure(anchors.current.get(to)), measure(layer.current)]);
            if (!a || !b || !l) return;
            const id = nextId.current++;
            const spec: FlightSpec = { id, kind, delay: 0, duration, bend, from: { x: a.x - l.x + a.w / 2, y: a.y - l.y + a.h / 2 }, to: { x: b.x - l.x + b.w / 2, y: b.y - l.y + b.h / 2 } };
            setFlights((f) => [...f, spec]);
            timers.current.push(setTimeout(() => setFlights((f) => f.filter((x) => x.id !== id)), duration + 700));
          }, delay),
        );
      },
    }),
    [],
  );

  return (
    <StageContext.Provider value={api}>
      <FlightsContext.Provider value={flights}>{children}</FlightsContext.Provider>
    </StageContext.Provider>
  );
}

/** Where the sparks and coins fly: put it last inside the scrolling content, so they scroll with the page. */
export function FlightLayer() {
  const stage = useContext(StageContext);
  const flights = useContext(FlightsContext);
  const setLayer = useCallback((node: HostInstance | null) => stage?.setLayer(node), [stage]);
  if (!stage) return null;
  return (
    <View ref={setLayer} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {flights.map((f) => (
        <Flight key={f.id} spec={f} />
      ))}
    </View>
  );
}

/** Where a named anchor is on the screen (in window points), or null when it is not showing. */
export function anchorBox(stage: StageApi | null, name: string): Promise<Box | null> {
  return measure(stage?.anchor(name));
}

export function measureView(node: HostInstance | null | undefined): Promise<Box | null> {
  return measure(node);
}

/** The curve a flight takes: out to one side first, then swinging in to land. */
function controls(from: { x: number; y: number }, to: { x: number; y: number }, bend: number) {
  const dy = to.y - from.y;
  return { c1x: from.x + bend, c1y: from.y + dy * 0.37, c2x: to.x - bend * 1.1, c2y: to.y - dy * 0.47 };
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

function Flight({ spec }: { spec: FlightSpec }) {
  const t = useSharedValue(0);
  const { from, to, kind } = spec;
  const { c1x, c1y, c2x, c2y } = controls(from, to, spec.bend);
  useEffect(() => {
    t.value = withTiming(1, { duration: spec.duration, easing: Easing.inOut(Easing.quad) });
  }, [spec.duration, t]);
  const size = kind === 'spark' ? 18 : kind === 'reply' ? 40 : 26;
  const body = useAnimatedStyle(() => {
    const v = t.value;
    const u = 1 - v;
    const x = u * u * u * from.x + 3 * u * u * v * c1x + 3 * u * v * v * c2x + v * v * v * to.x;
    const y = u * u * u * from.y + 3 * u * u * v * c1y + 3 * u * v * v * c2y + v * v * v * to.y;
    const opacity = v < 0.1 ? v * 10 : v > 0.94 ? (1 - v) / 0.06 : 1;
    const scale = kind === 'reply' ? (v < 0.1 ? 0.6 + 4 * v : v > 0.9 ? 1 - 7 * (v - 0.9) : 1) : kind === 'spark' ? (v < 0.15 ? 0.4 + 4 * v : v > 0.9 ? 1.2 - 10 * (v - 0.9) : 1 + 0.25 * v) : v < 0.15 ? 0.4 + 4.6 * v : 1.09 - 0.5 * Math.max(0, v - 0.6);
    return {
      opacity,
      transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 }, { perspective: 300 }, { rotateY: kind === 'coin' ? `${v * 1080}deg` : '0deg' }, { rotate: kind === 'reply' ? `${-20 + 40 * v}deg` : '0deg' }, { scale: Math.max(0.1, scale) }],
    };
  });
  // The spark leaves a gold trail that draws on behind it and then fades.
  const d = `M ${from.x} ${from.y} C ${c1x} ${c1y} ${c2x} ${c2y} ${to.x} ${to.y}`;
  const length = useMemo(() => {
    let len = 0;
    let px = from.x;
    let py = from.y;
    for (let i = 1; i <= 24; i++) {
      const v = i / 24;
      const u = 1 - v;
      const x = u * u * u * from.x + 3 * u * u * v * c1x + 3 * u * v * v * c2x + v * v * v * to.x;
      const y = u * u * u * from.y + 3 * u * u * v * c1y + 3 * u * v * v * c2y + v * v * v * to.y;
      len += Math.hypot(x - px, y - py);
      px = x;
      py = y;
    }
    return Math.ceil(len);
  }, [from.x, from.y, c1x, c1y, c2x, c2y, to.x, to.y]);
  const trail = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - t.value), strokeOpacity: t.value > 0.98 ? 0 : 0.75 }));
  return (
    <>
      {kind === 'spark' ? (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
          <AnimatedPath d={d} fill="none" stroke="#FFC93C" strokeWidth={3} strokeLinecap="round" strokeDasharray={`${length} ${length}`} animatedProps={trail} />
        </Svg>
      ) : kind === 'reply' ? (
        // A dotted trail that draws on behind the reply as it loops in.
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
          <AnimatedPath d={d} fill="none" stroke="#BBC3FF" strokeWidth={3} strokeLinecap="round" strokeDasharray={`${length} ${length}`} animatedProps={trail} />
        </Svg>
      ) : null}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size, alignItems: 'center', justifyContent: 'center' }, body]}>
        {kind === 'spark' ? (
          <View style={{ width: 18, height: 18, borderRadius: 999, backgroundColor: '#FF8F1F', boxShadow: '0 0 14px 6px rgba(255,170,40,0.55)', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 11, height: 11, borderRadius: 999, backgroundColor: '#FFC93C', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 5, height: 5, borderRadius: 999, backgroundColor: '#ffffff' }} />
            </View>
          </View>
        ) : kind === 'reply' ? (
          <ArtIcon name="alert-reply" size={40} />
        ) : (
          <GameIcon name="bolt" size={26} />
        )}
      </Animated.View>
    </>
  );
}

/** Calls `fn` once, `at` ms after the moment starts (a new `at` object restarts it). Not under Reduce Motion. */
export function useMomentTimer(at: number | null | undefined, fn: () => void) {
  const calm = useReducedMotion();
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    if (at === null || at === undefined || calm) return;
    const id = setTimeout(() => latest.current(), at);
    return () => clearTimeout(id);
  }, [at, calm]);
}

/** False until `at` ms have passed (true straight away when there is no moment or under Reduce Motion). */
export function useArrived(at: number | null | undefined): boolean {
  const calm = useReducedMotion();
  const waiting = at !== null && at !== undefined && !calm;
  const [arrived, setArrived] = useState(!waiting);
  const [seenAt, setSeenAt] = useState(at);
  if (seenAt !== at) {
    setSeenAt(at);
    setArrived(!waiting);
  }
  useMomentTimer(at, () => setArrived(true));
  return arrived;
}

/**
 * Text that rolls up like a counter from `from` to `to`, `at` ms after the moment starts. Without a moment it just shows `to`.
 * `render` draws one value; every value is drawn at the same `height`.
 */
export function Roll({ from, to, at, height, render, style }: { from: string; to: string; at: number | null | undefined; height: number; render: (value: string) => ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const playing = at !== null && at !== undefined && !calm && from !== to;
  const y = useSharedValue(playing ? 0 : 1);
  useEffect(() => {
    if (!playing) {
      y.value = 1;
      return;
    }
    y.value = 0;
    y.value = withDelay(at, withTiming(1, { duration: 300, easing: Easing.inOut(Easing.cubic) }));
  }, [playing, at, y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: -height * y.value }] }));
  if (!playing) return <View style={style}>{render(to)}</View>;
  return (
    <View style={[{ height, overflow: 'hidden' }, style]}>
      <Animated.View style={anim}>
        <View style={{ height, justifyContent: 'center' }}>{render(from)}</View>
        <View style={{ height, justifyContent: 'center' }}>{render(to)}</View>
      </Animated.View>
    </View>
  );
}

/** A quick squash-and-spring bump, `at` ms after the moment starts (and again at each of `more`). */
export function useBump(at: number | null | undefined, peak = 1.14, more: readonly number[] = []) {
  const calm = useReducedMotion();
  const s = useSharedValue(1);
  const moreKey = more.join(',');
  useEffect(() => {
    if (at === null || at === undefined || calm) return;
    const bump = () => withSequence(withTiming(peak, { duration: 110, easing: Easing.out(Easing.quad) }), withTiming(0.96, { duration: 110 }), withTiming(1, { duration: 120 }));
    const times = [at, ...moreKey.split(',').filter(Boolean).map(Number)].sort((a, b) => a - b);
    let seq = withDelay(times[0], bump());
    for (let i = 1; i < times.length; i++) seq = withSequence(seq, withDelay(Math.max(0, times[i] - times[i - 1] - 340), bump()));
    s.value = seq;
  }, [at, calm, peak, moreKey, s]);
  return useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
}

/**
 * Two faces of a picture: `front` turns over like a coin to show `back`, `at` ms after the moment starts, with a little
 * burst of stars. Without a moment only `back` shows.
 */
export function CoinFlip({ front, back, size, at }: { front: ReactNode; back: ReactNode; size: number; at: number | null | undefined }) {
  const calm = useReducedMotion();
  const playing = at !== null && at !== undefined && !calm;
  const r = useSharedValue(playing ? 0 : 180);
  useEffect(() => {
    if (!playing) {
      r.value = 180;
      return;
    }
    r.value = 0;
    r.value = withDelay(at, withSequence(withTiming(200, { duration: 380, easing: Easing.out(Easing.cubic) }), withTiming(172, { duration: 120 }), withTiming(180, { duration: 120 })));
  }, [playing, at, r]);
  // A flat coin flip (the face narrows to its edge, then the other side widens out), not a 3D one: on iOS a 3D-turned picture
  // inside a chip blanked the chip's words while it turned.
  const frontStyle = useAnimatedStyle(() => ({ opacity: r.value < 90 ? 1 : 0, transform: [{ scaleX: Math.max(0.02, Math.abs(Math.cos((r.value * Math.PI) / 180))) }, { scale: 1 + 0.15 * Math.sin((Math.min(r.value, 180) / 180) * Math.PI) }] }));
  const backStyle = useAnimatedStyle(() => ({ opacity: r.value < 90 ? 0 : 1, transform: [{ scaleX: Math.max(0.02, Math.abs(Math.cos((r.value * Math.PI) / 180))) }, { scale: 1 + 0.15 * Math.sin((Math.min(r.value, 180) / 180) * Math.PI) }] }));
  if (!playing) return <View style={{ width: size, height: size }}>{back}</View>;
  const face: ViewStyle = { position: 'absolute', left: 0, top: 0, width: size, height: size };
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[face, frontStyle]}>{front}</Animated.View>
      <Animated.View style={[face, backStyle]}>{back}</Animated.View>
      <Burst at={at + 400} x={size / 2} y={size / 2} />
    </View>
  );
}

const STARS = [
  { x: -30, y: -26, s: 16 },
  { x: 28, y: -30, s: 12 },
  { x: -26, y: 24, s: 12 },
];

/** Three small stars that shoot out from a point and fade. */
export function Burst({ at, x, y }: { at: number; x: number; y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 0, height: 0 }}>
      {STARS.map((s, i) => (
        <Fly key={i} at={at} dx={s.x} dy={s.y} spin={90} duration={520}>
          <GameIcon name="star" size={s.s} />
        </Fly>
      ))}
    </View>
  );
}

/** One piece that shoots from its spot to `dx`, `dy` and fades out on the way (stars, embers, crumbs, confetti). */
export function Fly({ at, dx, dy, spin = 0, duration = 600, children, style }: { at: number; dx: number; dy: number; spin?: number; duration?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = 0;
    t.value = withDelay(at, withTiming(1, { duration, easing: Easing.out(Easing.cubic) }));
  }, [at, duration, t]);
  const anim = useAnimatedStyle(() => {
    const v = t.value;
    return { opacity: v === 0 ? 0 : v < 0.15 ? v / 0.15 : 1 - (v - 0.15) / 0.85, transform: [{ translateX: dx * v }, { translateY: dy * v }, { rotate: `${spin * v}deg` }, { scale: 0.4 + 0.6 * Math.min(1, v * 3) }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: -6, top: -6 }, style, anim]}>{children}</Animated.View>;
}

/** A ring that bursts outward from the middle of its parent and fades (the streak chip, today's flame). */
export function RingBurst({ at, size, color }: { at: number; size: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = 0;
    t.value = withDelay(at, withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) }));
  }, [at, t]);
  const anim = useAnimatedStyle(() => ({ opacity: t.value === 0 ? 0 : 1 - t.value, transform: [{ scale: 0.4 + 2 * t.value }] }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ width: size, height: size, borderRadius: 999, borderWidth: 4, borderColor: color }, anim]} />
    </View>
  );
}

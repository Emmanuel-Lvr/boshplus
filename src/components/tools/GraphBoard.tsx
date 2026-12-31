import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, View, type GestureResponderEvent } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useT } from '@/i18n';
import { clampViewport, gridTicks, niceStep, panViewport, sampleRuns, type Viewport } from '@/studytools/graph/plot';
import { isDark } from '@/theme';

const SAMPLES = 320;
/** Points the pencil follows. */
const PEN = 60;
const DRAW = 1500;

/** One look for each function: a colour and a kind of line, so they can be told apart without the colour. */
export function curveLook(index: number): { color: string; dash?: string } {
  const dark = isDark();
  const all = [
    { color: dark ? '#6aa0ff' : '#2f6fe0' },
    { color: dark ? '#ff9a4d' : '#e8710a', dash: '2 9' },
    { color: dark ? '#b79bff' : '#7c4dff', dash: '14 9' },
    { color: dark ? '#4fd08a' : '#0f8a4b', dash: '16 8 2 8' },
    { color: dark ? '#ff8fb0' : '#c2255c', dash: '6 8' },
    { color: dark ? '#5fd0e6' : '#0b7285', dash: '22 8' },
  ];
  return all[index % all.length];
}

export const FLAG = { x: '#FF4D6D', y: '#2f6fe0', meet: '#0f8a4b' } as const;
export type FlagKind = keyof typeof FLAG;
export interface FlagPoint {
  x: number;
  y: number;
  kind: FlagKind;
}
export interface Curve {
  index: number;
  f: (x: number) => number;
}

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** A flag that drops onto its point. */
function Flag({ x, y, color, index, ink, land }: { x: number; y: number; color: string; index: number; ink: string; land: boolean }) {
  const v = useSharedValue(land ? 0 : 1);
  useEffect(() => {
    if (land) v.value = withDelay(120 + index * 160, withTiming(1, { duration: 420, easing: Easing.out(Easing.back(1.8)) }));
  }, [index, land, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 4), transform: [{ translateY: (1 - v.value) * -60 }, { scale: 0.6 + 0.4 * v.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 9, top: y - 46, width: 40, height: 56, transformOrigin: '9px 46px' }, anim]}>
      <Svg width={40} height={56} viewBox="0 0 40 56">
        <Path d="M9 42V7" stroke={ink} strokeWidth={3.5} strokeLinecap="round" />
        <Path d="M10 7l24 8-24 9z" fill={color} />
        <Circle cx={9} cy={46} r={6} fill={ink} stroke="#ffffff" strokeWidth={2.5} />
      </Svg>
    </Animated.View>
  );
}

/** The pencil on the end of the line it is drawing. */
function Pencil({ at, xs, ys, height }: { at: SharedValue<number>; xs: number[]; ys: number[]; height: number }) {
  const anim = useAnimatedStyle(() => {
    const p = at.value * (xs.length - 1);
    const i = Math.min(xs.length - 2, Math.floor(p));
    const q = p - i;
    const y = ys[i] + (ys[i + 1] - ys[i]) * q;
    return { opacity: at.value <= 0 || at.value >= 1 || y < 0 || y > height ? 0 : 1, transform: [{ translateX: xs[i] + (xs[i + 1] - xs[i]) * q }, { translateY: y - 44 }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: 44, height: 44 }, anim]}>
      <Svg width={44} height={44} viewBox="0 0 44 44">
        <Path d="M0 44l4-14L30 4l10 10L14 40z" fill="#FFC93C" />
        <Path d="M0 44l4-14 10 10z" fill="#ffe7c2" />
        <Path d="M0 44l1.600-5.500 4 4z" fill="#191930" />
        <Path d="M26 8l4-4 10 10-4 4z" fill="#FF4D6D" />
      </Svg>
    </Animated.View>
  );
}

export interface GraphBoardProps {
  width: number;
  height: number;
  view: Viewport;
  /** While a finger is down (`done` false) and when it lifts. */
  onView: (v: Viewport, done: boolean) => void;
  curves: readonly Curve[];
  /** The dot on the chosen curve. */
  dot: { x: number; y: number; index: number } | null;
  onPick: (index: number, x: number) => void;
  flags: readonly FlagPoint[] | null;
  /** Changes when the pencil should draw the curves again. */
  draw: number;
  onTouch: (on: boolean) => void;
  onFit: () => void;
  num: (v: number) => string;
}

/** The squared paper with the curves on it: drag to move, pinch to zoom, tap a curve to pick it. */
export function GraphBoard({ width: W, height: H, view: vp, onView, curves, dot, onPick, flags, draw, onTouch, onFit, num }: GraphBoardProps) {
  const t = useT();
  const p = kp();
  const calm = useReducedMotion();
  const clip = useSharedValue(calm ? 1 : 0);

  useEffect(() => {
    if (calm) return;
    clip.value = 0;
    clip.value = withDelay(350, withTiming(1, { duration: DRAW, easing: Easing.inOut(Easing.quad) }));
  }, [calm, clip, draw]);
  const clipProps = useAnimatedProps(() => ({ width: clip.value * W }));

  const live = useRef({ vp, W, H, curves, onView, onPick, onTouch });
  useEffect(() => {
    live.current = { vp, W, H, curves, onView, onPick, onTouch };
  });
  const g = useRef({ vp, touches: 0, baseX: 0, baseY: 0, dist: 0, moved: false });
  // The refs are only read inside the touch handlers, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        live.current.onTouch(true);
        const f = e.nativeEvent.touches;
        g.current = { vp: live.current.vp, touches: f.length, baseX: f[0]?.pageX ?? 0, baseY: f[0]?.pageY ?? 0, dist: 0, moved: false };
      },
      onPanResponderMove: (e) => {
        const f = e.nativeEvent.touches;
        const at = g.current;
        const now = live.current;
        if (f.length >= 2) {
          const dist = Math.hypot(f[0].pageX - f[1].pageX, f[0].pageY - f[1].pageY) || 1;
          if (at.touches < 2) {
            // A second finger landed: this is a pinch from here.
            g.current = { ...at, vp: now.vp, touches: 2, dist, moved: true };
            return;
          }
          const k = Math.min(20, Math.max(0.05, at.dist / dist)) / 2;
          const s = at.vp;
          const cx = (s.xMin + s.xMax) / 2;
          const cy = (s.yMin + s.yMax) / 2;
          now.onView(clampViewport({ xMin: cx - (s.xMax - s.xMin) * k, xMax: cx + (s.xMax - s.xMin) * k, yMin: cy - (s.yMax - s.yMin) * k, yMax: cy + (s.yMax - s.yMin) * k }), false);
          return;
        }
        if (at.touches >= 2) {
          // Back to one finger: carry on moving from where it is now.
          g.current = { ...at, vp: now.vp, touches: 1, baseX: f[0].pageX, baseY: f[0].pageY };
          return;
        }
        const dx = (f[0]?.pageX ?? 0) - at.baseX;
        const dy = (f[0]?.pageY ?? 0) - at.baseY;
        if (Math.abs(dx) + Math.abs(dy) > 6) at.moved = true;
        if (at.moved) now.onView(panViewport(at.vp, (-dx / now.W) * (at.vp.xMax - at.vp.xMin), (dy / now.H) * (at.vp.yMax - at.vp.yMin)), false);
      },
      onPanResponderRelease: (e: GestureResponderEvent) => {
        const now = live.current;
        now.onTouch(false);
        if (g.current.moved) {
          now.onView(now.vp, true);
          return;
        }
        // A tap: the curve nearest to where the finger came down.
        const x = now.vp.xMin + (e.nativeEvent.locationX / now.W) * (now.vp.xMax - now.vp.xMin);
        let best: { index: number; d: number } | null = null;
        for (const c of now.curves) {
          const y = c.f(x);
          if (!Number.isFinite(y)) continue;
          const d = Math.abs(now.H - ((y - now.vp.yMin) / (now.vp.yMax - now.vp.yMin)) * now.H - e.nativeEvent.locationY);
          if (!best || d < best.d) best = { index: c.index, d };
        }
        if (best) now.onPick(best.index, x);
      },
      onPanResponderTerminate: () => {
        live.current.onTouch(false);
        live.current.onView(live.current.vp, true);
      },
    }),
  );

  const spanX = vp.xMax - vp.xMin;
  const spanY = vp.yMax - vp.yMin;
  const sx = (x: number) => ((x - vp.xMin) / spanX) * W;
  const sy = (y: number) => H - ((y - vp.yMin) / spanY) * H;
  const xs = gridTicks(vp.xMin, vp.xMax, niceStep(spanX, W / 62));
  const ys = gridTicks(vp.yMin, vp.yMax, niceStep(spanY, H / 55));
  // Where the numbers stand when an axis is off the paper.
  const axisX = Math.min(H - 22, Math.max(0, sy(0)));
  const axisY = Math.min(W - 6, Math.max(26, sx(0)));
  const paths = useMemo(
    () =>
      curves.map((c) => ({
        index: c.index,
        d: sampleRuns(c.f, vp, SAMPLES)
          .map((run) => run.map((q, i) => `${i === 0 ? 'M' : 'L'}${(((q.x - vp.xMin) / (vp.xMax - vp.xMin)) * W).toFixed(1)} ${Math.max(-4000, Math.min(4000, H - ((q.y - vp.yMin) / (vp.yMax - vp.yMin)) * H)).toFixed(1)}`).join(' '))
          .join(' '),
      })),
    [curves, vp, W, H],
  );
  // The pencil follows the newest function. Where that one has no value, it is lifted off the paper.
  const newest = curves.at(-1);
  const pen = useMemo(() => {
    const px = Array.from({ length: PEN + 1 }, (_, i) => (W * i) / PEN);
    return { xs: px, ys: px.map((x) => {
      const y = newest ? newest.f(vp.xMin + (x / W) * (vp.xMax - vp.xMin)) : NaN;
      return Number.isFinite(y) ? Math.max(-999, Math.min(H + 999, H - ((y - vp.yMin) / (vp.yMax - vp.yMin)) * H)) : -999;
    }) };
  }, [H, W, newest, vp]);
  const move = (dx: number, dy: number) => onView(panViewport(vp, dx * spanX * 0.25, dy * spanY * 0.25), true);
  const ink = isDark() ? '#e8e6ff' : '#191930';

  return (
    <View style={{ width: W, height: H, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${soft().lip}`, marginBottom: 4 }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('tl.graph.a11y', { a: num(vp.xMin), b: num(vp.xMax) })}
        accessibilityActions={[
          { name: 'left', label: t('tl.graph.a11yLeft') },
          { name: 'right', label: t('tl.graph.a11yRight') },
          { name: 'up', label: t('tl.graph.a11yUp') },
          { name: 'down', label: t('tl.graph.a11yDown') },
          { name: 'fit', label: t('tl.graph.fit') },
        ]}
        onAccessibilityAction={(e) => {
          const n = e.nativeEvent.actionName;
          if (n === 'left') move(-1, 0);
          else if (n === 'right') move(1, 0);
          else if (n === 'up') move(0, 1);
          else if (n === 'down') move(0, -1);
          else if (n === 'fit') onFit();
        }}
        style={{ width: W, height: H, borderRadius: 20, overflow: 'hidden' }}
        {...pan.panHandlers}
      >
        <View pointerEvents="none" style={{ width: W, height: H }}>
          <Svg width={W} height={H}>
            <Defs>
              <ClipPath id="drawn">
                <AnimatedRect x={0} y={0} height={H} animatedProps={clipProps} />
              </ClipPath>
            </Defs>
            {xs.map((x) => (x === 0 ? null : <Line key={`gx${x}`} x1={sx(x)} y1={0} x2={sx(x)} y2={H} stroke={soft().track} strokeWidth={1.5} />))}
            {ys.map((y) => (y === 0 ? null : <Line key={`gy${y}`} x1={0} y1={sy(y)} x2={W} y2={sy(y)} stroke={soft().track} strokeWidth={1.5} />))}
            {vp.yMin <= 0 && vp.yMax >= 0 ? <Line x1={0} y1={sy(0)} x2={W} y2={sy(0)} stroke={p.sub} strokeWidth={2.5} /> : null}
            {vp.xMin <= 0 && vp.xMax >= 0 ? <Line x1={sx(0)} y1={0} x2={sx(0)} y2={H} stroke={p.sub} strokeWidth={2.5} /> : null}
            {xs.map((x) =>
              Math.abs(x) < 1e-9 || sx(x) < 12 || sx(x) > W - 12 ? null : (
                <SvgText key={`lx${x}`} x={sx(x)} y={axisX + 18} fontSize={13} fontWeight="800" fill={p.sub} textAnchor="middle">
                  {num(x)}
                </SvgText>
              ),
            )}
            {ys.map((y) =>
              Math.abs(y) < 1e-9 || sy(y) < 12 || sy(y) > H - 8 ? null : (
                <SvgText key={`ly${y}`} x={axisY - 7} y={sy(y) + 5} fontSize={13} fontWeight="800" fill={p.sub} textAnchor="end">
                  {num(y)}
                </SvgText>
              ),
            )}
            <G clipPath={calm ? undefined : 'url(#drawn)'}>
              {paths.map(({ index, d }) => {
                const look = curveLook(index);
                return d ? <Path key={index} d={d} stroke={look.color} strokeWidth={5} strokeDasharray={look.dash} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null;
              })}
            </G>
            {dot && !flags ? (
              <G>
                <Line x1={sx(dot.x)} y1={sy(0)} x2={sx(dot.x)} y2={sy(dot.y)} stroke={isDark() ? '#ff9a4d' : '#c2410c'} strokeWidth={2.5} strokeDasharray="5 5" />
                <Circle cx={sx(dot.x)} cy={sy(dot.y)} r={10} fill="#FF8F1F" stroke="#ffffff" strokeWidth={3} />
              </G>
            ) : null}
          </Svg>
          {newest && !calm ? <Pencil at={clip} xs={pen.xs} ys={pen.ys} height={H} /> : null}
          {flags?.map((f, i) => <Flag key={`${f.kind}${f.x}:${f.y}`} x={sx(f.x)} y={sy(f.y)} color={FLAG[f.kind]} index={i} ink={ink} land={!calm} />)}
        </View>
      </View>
    </View>
  );
}

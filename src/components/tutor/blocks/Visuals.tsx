import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G as SvgG, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { K, kp, Ms, Row, T } from '@/components/kit';
import { Ping } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import {
  GRAPH_SLIDERS,
  graphSamples,
  MODEL_PARTS,
  nice,
  ohmsLaw,
  pendulumPeriod,
  project,
  quadraticFacts,
  SIM_CONTROLS,
  simStart,
  sliderRange,
  transformerOut,
  type ModelPart,
} from '@/lib/lesson-maths';
import { graphFormula, type TutorBlock } from '@/lib/tutor-blocks';

import { quiet } from '../quiet';
import { BlockCard, DrawPath, blockText } from './shared';
import { Slider } from './Slider';

type Of<Kind extends TutorBlock['kind']> = Extract<TutorBlock, { kind: Kind }>;

const W = 320;
const H = 200;

/* ------------------------------------------------------------------ graph */

/** y = f(x) drawn on the phone; with sliders the student changes a, b and c and watches the curve move. */
export function GraphBlock({ block }: { block: Of<'graph'> }) {
  const p = kp();
  const t = useT();
  const [v, setV] = useState({ a: block.a, b: block.b, c: block.c });
  const { points, x, y } = useMemo(() => graphSamples(block.fn, v.a, v.b, v.c), [block.fn, v.a, v.b, v.c]);
  const sx = (n: number) => ((n - x[0]) / (x[1] - x[0])) * W;
  const sy = (n: number) => H - ((Math.max(y[0], Math.min(y[1], n)) - y[0]) / (y[1] - y[0])) * H;
  const d = points
    .filter((pt) => Number.isFinite(pt.y))
    .map((pt, i) => `${i ? 'L' : 'M'}${sx(pt.x).toFixed(1)} ${sy(pt.y).toFixed(1)}`)
    .join(' ');
  const facts = block.fn === 'quadratic' ? quadraticFacts(v.a, v.b, v.c) : null;
  const inView = (pt: { x: number; y: number }) => pt.x >= x[0] && pt.x <= x[1] && pt.y >= y[0] && pt.y <= y[1];
  const formula = `y = ${graphFormula({ fn: block.fn, ...v })}`;
  const ticks = [];
  for (let n = Math.ceil(x[0]); n <= x[1]; n++) if (n) ticks.push(n);
  return (
    <BlockCard
      label={t('tc.gr.title')}
      art="graph"
      right={
        <T k="sm" w="900" color={p.onTint}>
          {formula}
        </T>
      }
    >
      {block.title && !/[=^]/.test(block.title) ? (
        <T k="h3" style={{ marginBottom: 8 }}>
          {blockText(block.title)}
        </T>
      ) : null}
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={facts?.roots.length ? t('tc.gr.a11yRoots', { formula, roots: facts.roots.map((r) => nice(r)).join(t('tc.mi.and')) }) : t('tc.gr.a11y', { formula })}
        style={{
          aspectRatio: W / H,
          borderRadius: 14,
          backgroundColor: p.halo,
          overflow: 'hidden',
        }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          {ticks.map((n) => (
            <Line key={n} x1={sx(n)} x2={sx(n)} y1={0} y2={H} stroke={p.line} strokeWidth={1} />
          ))}
          <Line x1={0} x2={W} y1={sy(0)} y2={sy(0)} stroke={p.mute} strokeWidth={1.5} />
          <Line x1={sx(0)} x2={sx(0)} y1={0} y2={H} stroke={p.mute} strokeWidth={1.5} />
          <DrawPath d={d} length={9000} duration={1100} stroke={K.blue} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {facts?.roots.map((r, i) => (inView({ x: r, y: 0 }) ? <Circle key={i} cx={sx(r)} cy={sy(0)} r={5} fill={K.rose} stroke="#ffffff" strokeWidth={2} /> : null))}
          {facts?.vertex && inView(facts.vertex) ? <Circle cx={sx(facts.vertex.x)} cy={sy(facts.vertex.y)} r={5} fill={K.gold} stroke="#ffffff" strokeWidth={2} /> : null}
        </Svg>
        {facts?.roots.map((r, i) =>
          inView({ x: r, y: 0 }) ? <Ping key={`${i}-${nice(r)}`} color={K.rose} style={{ position: 'absolute', left: `${(sx(r) / W) * 100}%`, top: `${(sy(0) / H) * 100}%`, width: 22, height: 22, marginLeft: -11, marginTop: -11, borderRadius: 11 }} /> : null,
        )}
      </View>
      {facts ? (
        <Row gap={14} wrap style={{ marginTop: 8 }}>
          <Key color={K.rose} text={facts.roots.length ? t('tc.gr.roots', { roots: facts.roots.map((r) => nice(r)).join(', ') }) : t('tc.gr.noRoots')} />
          {facts.vertex ? <Key color={K.gold} text={t('tc.gr.turn', { x: nice(facts.vertex.x), y: nice(facts.vertex.y) })} /> : null}
        </Row>
      ) : null}
      {block.sliders ? (
        <View style={{ gap: 6, marginTop: 10 }}>
          {GRAPH_SLIDERS[block.fn].map((s) => {
            const range = sliderRange(s, block[s.key]);
            return (
              <Slider key={s.key} label={t(s.label)} value={v[s.key]} min={range.min} max={range.max} step={s.step} format={(n) => nice(n)} onChange={(n) => setV((old) => ({ ...old, [s.key]: n }))} />
            );
          })}
        </View>
      ) : null}
    </BlockCard>
  );
}

function Key({ color, text }: { color: string; text: string }) {
  return (
    <Row gap={6}>
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: color,
        }}
      />
      <T k="sm" w="700" color={kp().sub}>
        {text}
      </T>
    </Row>
  );
}

/* ------------------------------------------------------------------ chart */

/** A bar or line chart of the numbers Ollie gives. */
export function ChartBlock({ block }: { block: Of<'chart'> }) {
  const t = useT();
  const p = kp();
  const lo = Math.min(0, ...block.values);
  const hi = Math.max(0, ...block.values);
  const span = hi - lo || 1;
  const top = 14;
  const bottom = H - 30;
  const sy = (v: number) => bottom - ((v - lo) / span) * (bottom - top);
  const slot = W / block.values.length;
  const unit = block.unit ? ` ${block.unit}` : '';
  const line = block.values.map((v, i) => `${i ? 'L' : 'M'}${(slot * (i + 0.5)).toFixed(1)} ${sy(v).toFixed(1)}`).join(' ');
  return (
    <BlockCard label={block.title ?? t('tc.gr.chart')} art="icon-stats">
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${block.title ?? t('tc.gr.chart')}: ${block.labels.map((l, i) => `${l} ${nice(block.values[i])}${unit}`).join(', ')}`}
        style={{ aspectRatio: W / H }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          <Line x1={0} x2={W} y1={sy(0)} y2={sy(0)} stroke={p.mute} strokeWidth={1.5} />
          {block.type === 'bar' ? (
            block.values.map((v, i) => {
              const y0 = sy(Math.max(0, v));
              const h = Math.max(2, Math.abs(sy(v) - sy(0)));
              return <Rect key={i} x={slot * i + slot * 0.18} y={y0} width={slot * 0.64} height={h} rx={6} fill={i % 2 ? K.violet : K.blue} />;
            })
          ) : (
            <>
              <DrawPath d={line} length={3000} stroke={K.blue} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              {block.values.map((v, i) => (
                <Circle key={i} cx={slot * (i + 0.5)} cy={sy(v)} r={4.5} fill={K.blue} stroke="#ffffff" strokeWidth={2} />
              ))}
            </>
          )}
          {block.values.map((v, i) => (
            <SvgText key={`v${i}`} x={slot * (i + 0.5)} y={Math.max(11, sy(Math.max(0, v)) - 5)} fontSize={10} fontWeight="800" fill={p.text} textAnchor="middle">
              {nice(v, 1)}
            </SvgText>
          ))}
          {block.labels.map((l, i) => (
            <SvgText key={`l${i}`} x={slot * (i + 0.5)} y={H - 10} fontSize={10} fontWeight="700" fill={p.sub} textAnchor="middle">
              {l.length > 9 ? `${l.slice(0, 8)}…` : l}
            </SvgText>
          ))}
        </Svg>
      </View>
      {block.unit ? (
        <T k="sm" color={p.mute} center>
          {t('tc.gr.values', { unit: block.unit })}
        </T>
      ) : null}
    </BlockCard>
  );
}

/* ------------------------------------------------------------------ simulations */

/** A small experiment with sliders, worked out on the phone with the real formula. */
export function SimBlock({ block }: { block: Of<'sim'> }) {
  const [v, setV] = useState(() => simStart(block.model, block.start));
  const t = useT();
  const controls = SIM_CONTROLS[block.model];
  return (
    <BlockCard label={t(`tc.sim.${block.model}`)} art="explore-science" right={<SimTag />}>
      {block.model === 'transformer' ? <TransformerSim np={v.np} ns={v.ns} vp={v.vp} /> : block.model === 'ohms-law' ? <OhmSim v={v.v} r={v.r} /> : <PendulumSim length={v.length} />}
      <View style={{ gap: 6, marginTop: 10 }}>
        {controls.map((c) => (
          <Slider
            key={c.key}
            label={t(c.label)}
            value={v[c.key]}
            min={c.min}
            max={c.max}
            step={c.step}
            format={(n) => `${nice(n)}${c.unit ? ` ${c.unit}` : ''}`}
            onChange={(n) => setV((old) => ({ ...old, [c.key]: n }))}
          />
        ))}
      </View>
    </BlockCard>
  );
}

function SimTag() {
  const t = useT();
  return (
    <Row gap={4}>
      <Ms name="tune" size={16} color={kp().mintInk} />
      <T k="tag" color={kp().mintInk}>
        {t('tc.sim.move')}
      </T>
    </Row>
  );
}

function Readout({ label, value, tone = 'blue' }: { label: string; value: string; tone?: 'blue' | 'mint' | 'gold' }) {
  const p = kp();
  const bg = tone === 'mint' ? p.mintBg : tone === 'gold' ? p.goldBg : p.tint;
  const fg = tone === 'mint' ? p.mintInk : tone === 'gold' ? p.goldInk : p.onTint;
  return (
    <View
      style={{
        flex: 1,
        borderRadius: 14,
        backgroundColor: bg,
        paddingVertical: 8,
        paddingHorizontal: 10,
      }}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <T k="tag" color={fg}>
        {label.toUpperCase()}
      </T>
      <T k="num" color={fg}>
        {value}
      </T>
    </View>
  );
}

function coilPath(x0: number, x1: number, y0: number, y1: number, turns: number) {
  const n = Math.max(2, Math.min(16, Math.round(turns)));
  const step = (y1 - y0) / n;
  let d = '';
  for (let i = 0; i <= n; i++) d += `M${x0} ${(y0 + i * step).toFixed(1)} L${x1} ${(y0 + i * step + step * 0.45).toFixed(1)} `;
  return d;
}

function TransformerSim({ np, ns, vp }: { np: number; ns: number; vp: number }) {
  const p = kp();
  const t = useT();
  const { vs, kind } = transformerOut(np, ns, vp);
  const glow = Math.max(0.12, Math.min(1, vs / 240));
  return (
    <View style={{ gap: 10 }}>
      <View
        style={{ aspectRatio: W / 150 }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('tc.sim.trA11y', { np, ns, vs: nice(vs), kind: t(`tc.sim.kind.${kind}`) })}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} 150`}>
          <Path d="M90 20 H230 V130 H90 Z M120 50 V100 H200 V50 Z" fill={p.field} fillRule="evenodd" />
          <Path d={coilPath(82, 128, 30, 120, np / 25)} stroke={K.orange} strokeWidth={3.5} strokeLinecap="round" />
          <Path d={coilPath(192, 238, 30, 120, ns / 25)} stroke={K.blue} strokeWidth={3.5} strokeLinecap="round" />
          <Path d="M82 30 H40 V60 M40 90 V120 H82" stroke={p.sub} strokeWidth={2} fill="none" />
          <Circle cx={40} cy={75} r={15} fill={p.card} stroke={p.sub} strokeWidth={2} />
          <SvgText x={40} y={81} fontSize={16} fontWeight="900" fill={p.text} textAnchor="middle">
            ~
          </SvgText>
          <Path d="M238 30 H285 V58 M285 92 V120 H238" stroke={p.sub} strokeWidth={2} fill="none" />
          <Circle cx={285} cy={75} r={26} fill={K.gold} opacity={glow * 0.45} />
          <Circle cx={285} cy={75} r={15} fill={K.gold} opacity={0.35 + glow * 0.65} stroke={K.goldEdge} strokeWidth={2} />
        </Svg>
      </View>
      <Scope vp={vp} vs={vs} />
      <Row gap={8}>
        <Readout label={t('tc.sim.out')} value={`${nice(vs, 1)} V`} tone="gold" />
        <Readout label={t('tc.sim.type')} value={t(kind === 'same' ? 'tc.sim.equal' : kind === 'step-up' ? 'tc.sim.up' : 'tc.sim.down')} tone={kind === 'step-down' ? 'blue' : 'mint'} />
      </Row>
      <T k="sm" color={p.sub} center>
        Vs = Vp × Ns ÷ Np = {nice(vp)} × {nice(ns)} ÷ {nice(np)} = {nice(vs, 1)} V
      </T>
    </View>
  );
}

/** Seconds since it started, ticking about 30 times a second while `playing` (and never under Reduce Motion). */
function useClock(playing: boolean): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    let last = 0;
    const start = Date.now() - t * 1000;
    const tick = (now: number) => {
      if (now - last > 33) {
        last = now;
        setT((Date.now() - start) / 1000);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Restart from where it was paused.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  return t;
}

/**
 * An oscilloscope under the transformer: the input (orange) and output (blue) voltages as waves of the same frequency,
 * their heights to scale with each other, so a step-down shows a smaller blue wave. Slowed down so the eye can follow.
 */
function Scope({ vp, vs }: { vp: number; vs: number }) {
  const calm = useReducedMotion();
  const [playing, setPlaying] = useState(true);
  const say = useT();
  const t = useClock(playing && !calm);
  const big = Math.max(vp, vs, 1);
  const wave = (v: number) => {
    const amp = (v / big) * 30;
    let d = '';
    for (let x = 0; x <= 280; x += 5) d += `${x ? 'L' : 'M'}${x + 10} ${(40 - amp * Math.sin((x / 280) * 4 * Math.PI - t * 2.5)).toFixed(1)} `;
    return d;
  };
  return (
    <View style={{ gap: 6 }}>
      <View style={{ borderRadius: 14, backgroundColor: '#1d1d33', overflow: 'hidden' }} accessible accessibilityRole="image" accessibilityLabel={say('tc.sim.scopeA11y', { vp: nice(vp), vs: nice(vs, 1) })}>
        <Svg width="100%" height={80} viewBox="0 0 300 80" preserveAspectRatio="none">
          {[20, 40, 60].map((y) => (
            <Line key={y} x1={0} x2={300} y1={y} y2={y} stroke="#34345a" strokeWidth={y === 40 ? 1.2 : 0.8} />
          ))}
          <Path d={wave(vp)} stroke={K.orange} strokeWidth={2.5} fill="none" />
          <Path d={wave(vs)} stroke="#7d8bff" strokeWidth={2.5} fill="none" />
        </Svg>
      </View>
      <Row gap={10}>
        {!calm ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? say('tc.sim.pause') : say('tc.sim.play')}
            onPress={() => {
              haptic.tap();
              setPlaying((v) => !v);
            }}
            style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: quiet().field }}
          >
            <Ms name={playing ? 'pause' : 'play_arrow'} size={16} color={quiet().text} fill />
          </Pressable>
        ) : null}
        <Key color={K.orange} text={say('tc.sim.in', { v: nice(vp) })} />
        <Key color="#7d8bff" text={say('tc.sim.outV', { v: nice(vs, 1) })} />
      </Row>
    </View>
  );
}

function OhmSim({ v, r }: { v: number; r: number }) {
  const p = kp();
  const calm = useReducedMotion();
  const t = useT();
  const { i, p: power } = ohmsLaw(v, r);
  // The needle: 0 A on the left, 2.4 A (24 V across 10 Ω) and more pinned on the right.
  const angle = useSharedValue(-60);
  useEffect(() => {
    angle.value = withTiming(-60 + Math.min(1, i / 2.4) * 120, {
      duration: calm ? 0 : 450,
      easing: Easing.out(Easing.back(1.4)),
    });
  }, [angle, i, calm]);
  const needle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.value}deg` }],
  }));
  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          height: 120,
          alignItems: 'center',
          justifyContent: 'flex-end',
        }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('tc.sim.ammeter', { i: nice(i) })}
      >
        <Svg width={220} height={120} viewBox="0 0 220 120">
          <Path d="M20 110 A90 90 0 0 1 200 110" stroke={p.track} strokeWidth={14} fill="none" strokeLinecap="round" />
          <Path d="M20 110 A90 90 0 0 1 110 20" stroke={K.mint} strokeWidth={14} fill="none" strokeLinecap="round" opacity={0.5} />
          <SvgText x={110} y={90} fontSize={13} fontWeight="900" fill={p.sub} textAnchor="middle">
            A
          </SvgText>
        </Svg>
        <Animated.View
          style={[
            {
              position: 'absolute',
              bottom: 10,
              left: '50%',
              marginLeft: -2,
              width: 4,
              height: 86,
              transformOrigin: 'bottom',
            },
            needle,
          ]}
        >
          <View style={{ flex: 1, borderRadius: 2, backgroundColor: K.rose }} />
        </Animated.View>
        <View
          style={{
            position: 'absolute',
            bottom: 2,
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: p.text,
          }}
        />
      </View>
      <Row gap={8}>
        <Readout label={t('tc.sim.current')} value={`${nice(i)} A`} tone="mint" />
        <Readout label={t('tc.sim.power')} value={`${nice(power, 1)} W`} tone="gold" />
      </Row>
      <T k="sm" color={p.sub} center>
        I = V ÷ R = {nice(v)} ÷ {nice(r)} = {nice(i)} A
      </T>
    </View>
  );
}

function PendulumSim({ length }: { length: number }) {
  const p = kp();
  const calm = useReducedMotion();
  const t = useT();
  const period = pendulumPeriod(length);
  const swing = useSharedValue(0);
  useEffect(() => {
    if (calm) {
      swing.value = 18;
      return;
    }
    const half = (period * 1000) / 2;
    swing.value = -18;
    swing.value = withRepeat(withSequence(withTiming(18, { duration: half, easing: Easing.inOut(Easing.sin) }), withTiming(-18, { duration: half, easing: Easing.inOut(Easing.sin) })), -1);
    return () => cancelAnimation(swing);
  }, [swing, period, calm]);
  const rod = 40 + (length / 2) * 100;
  const arm = useAnimatedStyle(() => ({
    transform: [{ rotate: `${swing.value}deg` }],
  }));
  return (
    <View style={{ gap: 10 }}>
      <View style={{ height: 160, alignItems: 'center' }} accessible accessibilityRole="image" accessibilityLabel={t('tc.sim.penA11y', { length: nice(length), period: nice(period) })}>
        <View
          style={{
            width: 120,
            height: 6,
            borderRadius: 3,
            backgroundColor: p.sub,
          }}
        />
        <Animated.View
          style={[
            {
              width: 2,
              height: rod,
              alignItems: 'center',
              transformOrigin: 'top',
            },
            arm,
          ]}
        >
          <View style={{ width: 2, flex: 1, backgroundColor: p.mute }} />
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              backgroundColor: K.violet,
              marginBottom: -11,
              boxShadow: `0 3px 0 0 ${K.violetEdge}`,
            }}
          />
        </Animated.View>
      </View>
      <Row gap={8}>
        <Readout label={t('tc.sim.period')} value={`${nice(period)} s`} tone="mint" />
        <Readout label={t('tc.sim.swings')} value={nice(60 / period, 0)} />
      </Row>
      <T k="sm" color={p.sub} center>
        T = 2π √(L ÷ g) = 2π √({nice(length)} ÷ 9.81) = {nice(period)} s
      </T>
    </View>
  );
}

/* ------------------------------------------------------------------ 3D */

/** A wire model the student turns with a finger. It turns by itself for a few seconds first (not under Reduce Motion). */
export function Model3DBlock({ block }: { block: Of<'model3d'> }) {
  const p = kp();
  const calm = useReducedMotion();
  const t = useT();
  const parts = MODEL_PARTS[block.model];
  const [view, setView] = useState({ yaw: -0.6, pitch: 0.35 });
  const [touched, setTouched] = useState(false);
  // The angle lives with the finger on the UI thread; the drawing follows it.
  const yaw = useSharedValue(view.yaw);
  const pitch = useSharedValue(view.pitch);
  const from = useSharedValue({ yaw: view.yaw, pitch: view.pitch });
  useEffect(() => {
    if (calm || touched) return;
    let frames = 0;
    const timer = setInterval(() => {
      frames += 1;
      if (frames > 200) return clearInterval(timer);
      yaw.set(yaw.get() + 0.025);
      setView({ yaw: yaw.get(), pitch: pitch.get() });
    }, 40);
    return () => clearInterval(timer);
  }, [calm, touched, yaw, pitch]);
  const toneOf = (part: ModelPart) =>
    ({
      core: p.mute,
      primary: K.orange,
      secondary: K.blue,
      north: K.rose,
      south: K.blue,
      coil: K.orange,
      field: K.violet,
    })[part.tone];
  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onBegin(() => {
      from.set({ yaw: yaw.get(), pitch: pitch.get() });
      scheduleOnRN(setTouched, true);
    })
    .onUpdate((e) => {
      yaw.set(from.get().yaw + e.translationX * 0.012);
      pitch.set(Math.max(-1.2, Math.min(1.2, from.get().pitch + e.translationY * 0.012)));
      scheduleOnRN(setView, { yaw: yaw.get(), pitch: pitch.get() });
    });
  const scale = block.model === 'transformer' ? 62 : 52;
  const cx = block.model === 'transformer' ? W / 2 : W / 2 + 6;
  return (
    <BlockCard
      art="explore-research"
      label={block.title ?? t(`tc.m3.${block.model}`)}
      right={
        <Row gap={4}>
          <Ms name="swipe" size={16} color={p.violetInk} />
          <T k="tag" color={p.violetInk}>
            {t('tc.m3.drag')}
          </T>
        </Row>
      }
    >
      <GestureHandlerRootView>
        <GestureDetector gesture={pan}>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={t(`tc.m3.a11y.${block.model}`, { parts: parts.map((x) => t(x.name)).join(', ') })}
            style={{
              aspectRatio: W / 220,
              borderRadius: 14,
              backgroundColor: p.halo,
            }}
          >
            <Svg width="100%" height="100%" viewBox={`0 0 ${W} 220`}>
              {parts.map((part) => (
                <SvgG key={part.name}>
                  {part.lines.map((ln, i) => (
                    <Path
                      key={i}
                      d={ln
                        .map((pt, j) => {
                          const s = project(pt, view.yaw, view.pitch, scale, cx, 110);
                          return `${j ? 'L' : 'M'}${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
                        })
                        .join(' ')}
                      stroke={toneOf(part)}
                      strokeWidth={part.tone === 'core' ? 2 : 2.5}
                      strokeDasharray={part.dashed ? [5, 5] : undefined}
                      fill="none"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  ))}
                </SvgG>
              ))}
            </Svg>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
      <Row gap={12} wrap style={{ marginTop: 8 }}>
        {parts.map((part) => (
          <Key key={part.name} color={toneOf(part)} text={t(part.name)} />
        ))}
      </Row>
    </BlockCard>
  );
}

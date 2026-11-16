import { useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { PanResponder, Platform, ScrollView, TextInput, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { images } from '@/assets';
import { Btn, Chip, Col, Field, IconBtn, K, KCard, LinkBtn, List, Ms, Note, Row, RowI, Sect, Seg, T, kp } from '@/components/kit';
import { ErrorNote, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import {
  clampViewport,
  DEFAULT_VIEWPORT,
  findIntersections,
  findRoots,
  fitYRange,
  gridTicks,
  niceStep,
  panViewport,
  parseFunctionInput,
  sampleRuns,
  shortNumber,
  undefinedRanges,
  yIntercept,
  zoomViewport,
  type Point,
  type Viewport,
} from '@/studytools/graph/plot';
import { recordLab } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { FONT_SCALE_CAP } from '@/theme';

const MAX_FUNCTIONS = 6;
const SAMPLES = 320;

interface Entry {
  id: number;
  text: string;
  visible: boolean;
}

const palette = () => [K.blue, K.orange, K.violet, K.rose, K.mint, '#19C6E6'];
const subscript = (n: number) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);

export default function GraphScreen() {
  useToolUsed('graph');
  const angle = useStudyToolsStore((s) => s.graphAngle);
  const setAngle = useStudyToolsStore((s) => s.setGraphAngle);
  const { width: windowWidth } = useWindowDimensions();
  const W = Math.max(260, Math.min(windowWidth - 32, 560));
  const H = Math.round(Math.min(380, W * 0.95));

  const [entries, setEntries] = useState<Entry[]>([{ id: 1, text: 'y = x^2', visible: true }]);
  const [nextId, setNextId] = useState(2);
  const [vp, setVp] = useState<Viewport>(DEFAULT_VIEWPORT);
  const [touching, setTouching] = useState(false);
  const [trace, setTrace] = useState<{ index: number; x: number; y: number } | null>(null);
  const [xMinText, setXMinText] = useState(String(DEFAULT_VIEWPORT.xMin));
  const [xMaxText, setXMaxText] = useState(String(DEFAULT_VIEWPORT.xMax));
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [evalAt, setEvalAt] = useState('');

  const colorsList = palette();

  const parsed = useMemo(() => entries.map((e) => ({ entry: e, result: parseFunctionInput(e.text, angle) })), [entries, angle]);

  // A function the student wrote themselves (not the y = x^2 the screen opens with), counted once they stop typing.
  const written = parsed
    .filter((p) => p.entry.visible && p.result.ok)
    .map((p) => p.entry.text.replace(/\s+/g, ''))
    .filter((t) => t !== 'y=x^2')
    .join('|');
  useEffect(() => {
    if (!written) return;
    const id = setTimeout(() => written.split('|').forEach((t) => recordLab('plot', t)), 1200);
    return () => clearTimeout(id);
  }, [written]);

  // Refs let the gesture handlers (created once) see the latest view, size and functions.
  const vpRef = useRef(vp);
  const sizeRef = useRef({ W, H });
  const fnsRef = useRef<{ f: (x: number) => number; index: number }[]>([]);
  useEffect(() => {
    vpRef.current = vp;
    sizeRef.current = { W, H };
    fnsRef.current = parsed.flatMap((p, i) => (p.entry.visible && p.result.ok ? [{ f: p.result.f, index: i }] : []));
  });
  const gesture = useRef<{ vp: Viewport; touches: number; baseX: number; baseY: number; dist: number; midX: number; midY: number; moved: boolean }>({
    vp,
    touches: 0,
    baseX: 0,
    baseY: 0,
    dist: 0,
    midX: 0,
    midY: 0,
    moved: false,
  });

  // The view the numbers (roots, intersections) are worked out for: it only moves when a drag ends or a button is used.
  const [settled, setSettled] = useState(vp);

  const setView = (next: Viewport) => {
    const v = clampViewport(next);
    setVp(v);
    setSettled(v);
    setXMinText(shortNumber(v.xMin));
    setXMaxText(shortNumber(v.xMax));
    setRangeError(null);
  };

  // The refs are only read inside the touch handlers (never while rendering), so the lint rule about reading refs in render does
  // not apply to this creation.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        setTouching(true);
        const t = e.nativeEvent.touches;
        gesture.current = { vp: vpRef.current, touches: t.length, baseX: t[0]?.pageX ?? 0, baseY: t[0]?.pageY ?? 0, dist: 0, midX: 0, midY: 0, moved: false };
      },
      onPanResponderMove: (e) => {
        const t = e.nativeEvent.touches;
        const g = gesture.current;
        const { W: w, H: h } = sizeRef.current;
        if (t.length >= 2) {
          const dx = t[0].pageX - t[1].pageX;
          const dy = t[0].pageY - t[1].pageY;
          const dist = Math.hypot(dx, dy) || 1;
          const midX = (t[0].pageX + t[1].pageX) / 2;
          const midY = (t[0].pageY + t[1].pageY) / 2;
          if (g.touches < 2) {
            // A second finger landed: this is a pinch from here.
            gesture.current = { ...g, vp: vpRef.current, touches: 2, dist, midX, midY, moved: true };
            return;
          }
          g.moved = true;
          const start = g.vp;
          const factor = Math.min(20, Math.max(0.05, g.dist / dist));
          setVp(clampViewport({
            xMin: (start.xMin + start.xMax) / 2 - ((start.xMax - start.xMin) * factor) / 2,
            xMax: (start.xMin + start.xMax) / 2 + ((start.xMax - start.xMin) * factor) / 2,
            yMin: (start.yMin + start.yMax) / 2 - ((start.yMax - start.yMin) * factor) / 2,
            yMax: (start.yMin + start.yMax) / 2 + ((start.yMax - start.yMin) * factor) / 2,
          }));
          return;
        }
        if (g.touches >= 2) {
          // Back to one finger: carry on panning from where it is now.
          gesture.current = { ...g, vp: vpRef.current, touches: 1, baseX: t[0].pageX, baseY: t[0].pageY };
          return;
        }
        const dx = (t[0]?.pageX ?? 0) - g.baseX;
        const dy = (t[0]?.pageY ?? 0) - g.baseY;
        if (Math.abs(dx) + Math.abs(dy) > 6) g.moved = true;
        if (!g.moved) return;
        const spanX = g.vp.xMax - g.vp.xMin;
        const spanY = g.vp.yMax - g.vp.yMin;
        setVp(clampViewport({ xMin: g.vp.xMin - (dx / w) * spanX, xMax: g.vp.xMax - (dx / w) * spanX, yMin: g.vp.yMin + (dy / h) * spanY, yMax: g.vp.yMax + (dy / h) * spanY }));
      },
      onPanResponderRelease: (e: GestureResponderEvent) => {
        setTouching(false);
        const g = gesture.current;
        const v = vpRef.current;
        setSettled(v);
        if (g.moved) {
          setXMinText(shortNumber(v.xMin));
          setXMaxText(shortNumber(v.xMax));
          return;
        }
        // A tap: snap to the curve nearest to where the finger came down.
        const { W: w, H: h } = sizeRef.current;
        const px = e.nativeEvent.locationX;
        const py = e.nativeEvent.locationY;
        const x = v.xMin + (px / w) * (v.xMax - v.xMin);
        const spanY = v.yMax - v.yMin;
        let best: { index: number; x: number; y: number; d: number } | null = null;
        for (const { f, index } of fnsRef.current) {
          const y = f(x);
          if (!Number.isFinite(y)) continue;
          const sy = h - ((y - v.yMin) / spanY) * h;
          const d = Math.abs(sy - py);
          if (!best || d < best.d) best = { index, x, y, d };
        }
        if (best) {
          haptic.tap();
          setTrace({ index: best.index, x: best.x, y: best.y });
        } else setTrace(null);
      },
      onPanResponderTerminate: () => setTouching(false),
    }),
  );

  const valid = parsed.filter((p) => p.entry.visible && p.result.ok) as { entry: Entry; result: Extract<ReturnType<typeof parseFunctionInput>, { ok: true }> }[];

  const analysis = useMemo(() => {
    const items = valid.map((v) => {
      const index = parsed.findIndex((p) => p.entry.id === v.entry.id);
      const f = v.result.f;
      const roots = findRoots(f, settled.xMin, settled.xMax);
      const gaps = undefinedRanges(f, settled.xMin, settled.xMax);
      return { index, f, roots, intercept: yIntercept(f), gaps };
    });
    const crossings: { a: number; b: number; points: Point[] }[] = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        crossings.push({ a: items[i].index, b: items[j].index, points: findIntersections(items[i].f, items[j].f, settled.xMin, settled.xMax) });
      }
    }
    return { items, crossings };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, settled]);

  const sx = (x: number) => ((x - vp.xMin) / (vp.xMax - vp.xMin)) * W;
  const sy = (y: number) => H - ((y - vp.yMin) / (vp.yMax - vp.yMin)) * H;

  const xs = gridTicks(vp.xMin, vp.xMax, niceStep(vp.xMax - vp.xMin, W / 70));
  const ys = gridTicks(vp.yMin, vp.yMax, niceStep(vp.yMax - vp.yMin, H / 60));
  const axisX = Math.min(H - 14, Math.max(12, sy(0)));
  const axisY = Math.min(W - 24, Math.max(4, sx(0)));

  const paths = useMemo(
    () =>
      parsed.map((p) => {
        if (!p.entry.visible || !p.result.ok) return '';
        return sampleRuns(p.result.f, vp, SAMPLES)
          .map((run) => run.map((pt, i) => `${i === 0 ? 'M' : 'L'}${sx(pt.x).toFixed(1)} ${Math.max(-4000, Math.min(4000, sy(pt.y))).toFixed(1)}`).join(' '))
          .join(' ');
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parsed, vp, W, H],
  );

  const applyRange = () => {
    const a = Number(xMinText.replace(',', '.'));
    const b = Number(xMaxText.replace(',', '.'));
    if (!Number.isFinite(a) || !Number.isFinite(b)) return setRangeError('Enter numbers for the x range.');
    if (a >= b) return setRangeError('x min must be smaller than x max.');
    const spanX = b - a;
    const spanY = vp.yMax - vp.yMin;
    const keepRatio = spanY / (vp.xMax - vp.xMin);
    const midY = (vp.yMin + vp.yMax) / 2;
    setRangeError(null);
    const half = (spanX * keepRatio) / 2;
    setView({ xMin: a, xMax: b, yMin: midY - half, yMax: midY + half });
  };

  const fit = () => {
    const fs = valid.map((v) => v.result.f);
    const range = fitYRange(fs, vp.xMin, vp.xMax);
    if (!range) return;
    haptic.tap();
    setView({ ...vp, yMin: range.yMin, yMax: range.yMax });
  };

  const update = (id: number, patch: Partial<Entry>) => setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const evalX = Number(evalAt.replace(',', '.'));
  const evalValid = evalAt.trim() !== '' && Number.isFinite(evalX);

  const colorOf = (index: number) => colorsList[index % colorsList.length];
  const traceColor = trace ? colorOf(trace.index) : K.blue;

  const p = kp();
  const move = (dx: number, dy: number) => setView(panViewport(vp, dx * (vp.xMax - vp.xMin) * 0.25, dy * (vp.yMax - vp.yMin) * 0.25));
  const reset = () => {
    haptic.tap();
    setView(DEFAULT_VIEWPORT);
    setTrace(null);
  };
  const addExample = (ex: string) => {
    haptic.select();
    if (entries.length >= MAX_FUNCTIONS) return;
    const blank = entries.find((e) => e.text.trim() === '');
    if (blank) update(blank.id, { text: ex });
    else {
      setEntries((l) => [...l, { id: nextId, text: ex, visible: true }]);
      setNextId((n) => n + 1);
    }
  };
  const first = analysis.items[0];
  const firstText = first ? parsed[first.index]?.entry.text.replace(/^\s*y\s*=\s*/i, '') : '';
  const tipX = trace ? Math.min(W - 92, Math.max(4, sx(trace.x) + 10)) : 0;
  const tipY = trace ? Math.min(H - 34, Math.max(4, sy(trace.y) - 38)) : 0;
  const zoomBtn = (icon: string, label: string, onPress: () => void) => <IconBtn solid icon={icon} label={label} onPress={onPress} />;

  return (
    <ToolScreen tool="graph" title="Graph Plotter" subtitle="Plot functions, zoom and find roots" scrollEnabled={!touching}>
      <Col gap={14} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <View style={{ alignSelf: 'center', width: W + 3, height: H + 3, borderRadius: 22, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, overflow: 'hidden', boxShadow: `0 4px 0 0 ${p.line}` }}>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Graph of ${valid.length} function${valid.length === 1 ? '' : 's'}, x from ${shortNumber(vp.xMin)} to ${shortNumber(vp.xMax)}. Drag to move, pinch to zoom, tap a curve to read a point.`}
            accessibilityActions={[
              { name: 'left', label: 'Move left' },
              { name: 'right', label: 'Move right' },
              { name: 'up', label: 'Move up' },
              { name: 'down', label: 'Move down' },
              { name: 'fit', label: 'Fit the curves to the screen' },
            ]}
            onAccessibilityAction={(e) => {
              const n = e.nativeEvent.actionName;
              if (n === 'left') move(-1, 0);
              else if (n === 'right') move(1, 0);
              else if (n === 'up') move(0, 1);
              else if (n === 'down') move(0, -1);
              else if (n === 'fit') fit();
            }}
            style={{ width: W, height: H }}
            {...responder.panHandlers}
          >
            <View pointerEvents="none" style={{ width: W, height: H }}>
              <Svg width={W} height={H}>
                <Rect x={0} y={0} width={W} height={H} fill={p.card} />
                {xs.map((t) => (
                  <Line key={`gx${t}`} x1={sx(t)} y1={0} x2={sx(t)} y2={H} stroke={p.line} strokeWidth={t === 0 ? 0 : 1} />
                ))}
                {ys.map((t) => (
                  <Line key={`gy${t}`} x1={0} y1={sy(t)} x2={W} y2={sy(t)} stroke={p.line} strokeWidth={t === 0 ? 0 : 1} />
                ))}
                {vp.yMin <= 0 && vp.yMax >= 0 ? <Line x1={0} y1={sy(0)} x2={W} y2={sy(0)} stroke={p.sub} strokeWidth={1.5} /> : null}
                {vp.xMin <= 0 && vp.xMax >= 0 ? <Line x1={sx(0)} y1={0} x2={sx(0)} y2={H} stroke={p.sub} strokeWidth={1.5} /> : null}
                {xs.filter((t) => Math.abs(t) > 1e-9).map((t) => (
                  <SvgText key={`lx${t}`} x={sx(t)} y={Math.min(H - 3, axisX + 13)} fontSize={10} fontWeight="700" fill={p.sub} textAnchor={sx(t) < 16 ? 'start' : sx(t) > W - 16 ? 'end' : 'middle'}>
                    {shortNumber(t)}
                  </SvgText>
                ))}
                {ys.filter((t) => Math.abs(t) > 1e-9).map((t) => (
                  <SvgText key={`ly${t}`} x={Math.max(2, axisY - 4)} y={sy(t) + 3} fontSize={10} fontWeight="700" fill={p.sub} textAnchor={axisY > 20 ? 'end' : 'start'}>
                    {shortNumber(t)}
                  </SvgText>
                ))}
                {paths.map((d, i) => (d ? <Path key={`p${parsed[i].entry.id}`} d={d} stroke={colorOf(i)} strokeWidth={i === 0 ? 3.5 : 3} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null))}
                {!touching
                  ? analysis.items.flatMap((it) => it.roots.slice(0, 12).map((r) => <Circle key={`r${it.index}-${r}`} cx={sx(r)} cy={sy(0)} r={7} fill={K.mint} stroke="#ffffff" strokeWidth={2.5} />))
                  : null}
                {!touching ? analysis.items.map((it) => (it.intercept !== null && vp.xMin <= 0 && vp.xMax >= 0 ? <Circle key={`y${it.index}`} cx={sx(0)} cy={sy(it.intercept)} r={6} fill={colorOf(it.index)} stroke="#ffffff" strokeWidth={2.5} /> : null)) : null}
                {!touching ? analysis.crossings.flatMap((c) => c.points.slice(0, 12).map((pt) => <Circle key={`c${c.a}-${c.b}-${pt.x}`} cx={sx(pt.x)} cy={sy(pt.y)} r={7} fill={K.violet} stroke="#ffffff" strokeWidth={2.5} />)) : null}
                {trace ? (
                  <G>
                    <Line x1={sx(trace.x)} y1={0} x2={sx(trace.x)} y2={H} stroke={traceColor} strokeWidth={1} strokeDasharray="4 4" />
                    <Circle cx={sx(trace.x)} cy={sy(trace.y)} r={7} fill={traceColor} stroke="#ffffff" strokeWidth={2.5} />
                  </G>
                ) : null}
              </Svg>
              {trace ? (
                <View style={{ position: 'absolute', left: tipX, top: tipY, backgroundColor: K.ink, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10 }}>
                  <T k="lbl" size={12} color="#ffffff" accessibilityLiveRegion="polite">
                    ({shortNumber(trace.x)}, {shortNumber(trace.y)})
                  </T>
                </View>
              ) : null}
            </View>
          </View>
          <View style={{ position: 'absolute', right: 10, bottom: 10, gap: 6 }}>
            {zoomBtn('add', 'Zoom in', () => setView(zoomViewport(vp, 0.6)))}
            {zoomBtn('remove', 'Zoom out', () => setView(zoomViewport(vp, 1 / 0.6)))}
            {zoomBtn('center_focus_strong', 'Reset the view', reset)}
          </View>
        </View>
        {trace ? (
          <Row gap={8} center>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: traceColor }} />
            <T k="sm" w="700">
              Point on f{subscript(trace.index + 1)}: ({shortNumber(trace.x)}, {shortNumber(trace.y)})
            </T>
            <LinkBtn label="Clear" onPress={() => setTrace(null)} accessibilityLabel="Clear the point" />
          </Row>
        ) : (
          <T k="sm" center color={p.sub}>
            Drag to move · pinch or use + / − to zoom · tap a curve to read a point
          </T>
        )}

        <Col gap={8}>
          {parsed.map((entry, i) => (
            <Col key={entry.entry.id} gap={6}>
              <KCard tight style={{ paddingVertical: 4 }}>
                <Row gap={10}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: entry.entry.visible ? colorOf(i) : p.track }} />
                  <T k="tag" color={p.sub}>
                    y =
                  </T>
                  <TextInput
                    value={entry.entry.text.replace(/^\s*y\s*=\s*/i, '')}
                    onChangeText={(v) => {
                      // A student may type the "y =" too: it is already shown, so it is not doubled.
                      const body = v.replace(/^\s*y\s*=\s*/i, '');
                      update(entry.entry.id, { text: body.trim() === '' ? '' : `y = ${body}` });
                    }}
                    placeholder="x^2"
                    placeholderTextColor={p.mute}
                    maxLength={120}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    accessibilityLabel={`Function ${i + 1}`}
                    maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                    style={{ flex: 1, minHeight: 44, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontWeight: '800', fontSize: 15, color: !entry.result.ok && entry.entry.text.trim() !== '' ? p.roseInk : p.text }}
                  />
                  <IconBtn icon={entry.entry.visible ? 'visibility' : 'visibility_off'} size={20} color={p.sub} label={`${entry.entry.visible ? 'Hide' : 'Show'} function ${i + 1}`} onPress={() => update(entry.entry.id, { visible: !entry.entry.visible })} />
                  {entries.length > 1 ? <IconBtn icon="close" size={20} color={p.sub} label={`Remove function ${i + 1}`} onPress={() => setEntries((l) => l.filter((e) => e.id !== entry.entry.id))} /> : null}
                </Row>
              </KCard>
              {!entry.result.ok && entry.entry.text.trim() !== '' ? <ErrorNote>{entry.result.error}</ErrorNote> : null}
            </Col>
          ))}
          {entries.length < MAX_FUNCTIONS ? (
            <Btn
              sm
              tone="soft"
              icon="add"
              label="Add a function"
              onPress={() => {
                setEntries((l) => [...l, { id: nextId, text: '', visible: true }]);
                setNextId((n) => n + 1);
              }}
            />
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }}>
            {['y = x^2', 'y = 2x + 3', 'y = sin(x)', 'y = cos(x)', 'y = log(x)'].map((ex) => (
              <Chip key={ex} label={ex.replace('y = ', '')} onPress={() => addExample(ex)} accessibilityLabel={`Plot ${ex}`} />
            ))}
          </ScrollView>
        </Col>

        <KCard tight style={{ gap: 10 }}>
          <Row gap={10}>
            <T k="lbl" style={{ flex: 1 }}>
              x range
            </T>
            <T k="tag" color={p.sub}>
              From
            </T>
            <Field value={xMinText} onChangeText={setXMinText} onSubmitEditing={applyRange} onBlur={applyRange} keyboardType="numbers-and-punctuation" accessibilityLabel="x minimum" maxLength={12} style={{ width: 64, height: 44, textAlign: 'center', paddingHorizontal: 6 }} />
            <T k="tag" color={p.sub}>
              To
            </T>
            <Field value={xMaxText} onChangeText={setXMaxText} onSubmitEditing={applyRange} onBlur={applyRange} keyboardType="numbers-and-punctuation" accessibilityLabel="x maximum" maxLength={12} style={{ width: 64, height: 44, textAlign: 'center', paddingHorizontal: 6 }} />
          </Row>
          {rangeError ? <ErrorNote>{rangeError}</ErrorNote> : null}
          <Seg
            items={[
              { key: 'rad' as const, label: 'Radians' },
              { key: 'deg' as const, label: 'Degrees' },
            ]}
            value={angle}
            onChange={setAngle}
            accessibilityLabel="Angle unit for sin, cos and tan"
          />
          <Row gap={8}>
            <Field value={evalAt} onChangeText={setEvalAt} keyboardType="numbers-and-punctuation" placeholder="Work out y at x = …" accessibilityLabel="Evaluate every function at x" maxLength={14} style={{ flex: 1, height: 44 }} />
            <Btn sm tone="soft" icon="fit_screen" label="Fit" onPress={fit} accessibilityLabel="Fit the curves to the screen vertically" />
          </Row>
          {evalValid
            ? valid.map((v) => {
                const index = parsed.findIndex((e) => e.entry.id === v.entry.id);
                const y = v.result.f(evalX);
                return (
                  <T key={v.entry.id} k="b" w="800" color={colorOf(index)}>
                    f{subscript(index + 1)}({shortNumber(evalX)}) = {Number.isFinite(y) ? shortNumber(y) : 'undefined here'}
                  </T>
                );
              })
            : null}
        </KCard>

        <Col gap={8}>
          <Sect
            title="Treasure On The Map"
            right={
              <T k="tag" color={p.sub}>
                In this view
              </T>
            }
          />
          {analysis.items.length === 0 ? (
            <Note icon="info">Enter a valid function to see its roots and intercepts.</Note>
          ) : (
            <List>
              {analysis.items.flatMap((it, n) => {
                const name = analysis.items.length > 1 ? `f${subscript(it.index + 1)}` : 'the curve';
                const rows = [
                  <RowI key={`r${it.index}`}>
                    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: K.mint }} />
                    <Col f1>
                      <T k="b" w="800">
                        Roots
                      </T>
                      <T k="sm" color={p.sub}>
                        Where {name} crosses the x-axis
                      </T>
                    </Col>
                    <T k="lbl" style={{ maxWidth: 150, textAlign: 'right' }}>
                      {it.roots.length === 0 ? 'none here' : `${it.roots.slice(0, 4).map((r) => `x ≈ ${shortNumber(r)}`).join(', ')}${it.roots.length > 4 ? ' …' : ''}`}
                    </T>
                  </RowI>,
                  <RowI key={`y${it.index}`} last={n === analysis.items.length - 1 && analysis.crossings.length === 0 && it.gaps.length === 0}>
                    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colorOf(it.index) }} />
                    <Col f1>
                      <T k="b" w="800">
                        y-intercept
                      </T>
                      <T k="sm" color={p.sub}>
                        {analysis.items.length > 1 ? `f${subscript(it.index + 1)}` : 'Where it crosses the y-axis'}
                      </T>
                    </Col>
                    <T k="lbl">{it.intercept === null ? 'not defined' : `(0, ${shortNumber(it.intercept)})`}</T>
                  </RowI>,
                ];
                if (it.gaps.length > 0)
                  rows.push(
                    <RowI key={`g${it.index}`} last={n === analysis.items.length - 1 && analysis.crossings.length === 0}>
                      <Ms name="warning" size={18} color={p.goldInk} />
                      <T k="sm" color={p.sub} style={{ flex: 1 }}>
                        Not defined for x in {it.gaps.slice(0, 3).map(([a, b]) => `[${shortNumber(a)}, ${shortNumber(b)}]`).join(', ')}
                        {it.gaps.length > 3 ? ' …' : ''}
                      </T>
                    </RowI>,
                  );
                return rows;
              })}
              {analysis.crossings.map((c, i) => (
                <RowI key={`${c.a}-${c.b}`} last={i === analysis.crossings.length - 1}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: K.violet }} />
                  <Col f1>
                    <T k="b" w="800">
                      Intersections
                    </T>
                    <T k="sm" color={p.sub}>
                      Where f{subscript(c.a + 1)} and f{subscript(c.b + 1)} meet
                    </T>
                  </Col>
                  <T k="lbl" style={{ maxWidth: 150, textAlign: 'right' }}>
                    {c.points.length === 0 ? 'none here' : c.points.slice(0, 3).map((pt) => `(${shortNumber(pt.x)}, ${shortNumber(pt.y)})`).join(', ')}
                  </T>
                </RowI>
              ))}
            </List>
          )}
          <T k="sm" color={p.mute}>
            Numerical approximations, found in the part of the graph on screen.
          </T>
        </Col>

        {first && firstText ? (
          <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => openTutorWith(`Explain, step by step, how to find the roots and the y-intercept of y = ${firstText}${first.roots.length ? ` (the graph shows roots near ${first.roots.slice(0, 4).map((r) => shortNumber(r)).join(' and ')})` : ''}.`)} accessibilityRole="button" accessibilityLabel={`Ask Ollie about the roots of y = ${firstText}`}>
            <Row gap={12}>
              <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
              <T k="b" w="800" color={p.violetInk} style={{ flex: 1 }}>
                {first.roots.length ? `Ask Ollie why the roots are ${first.roots.slice(0, 3).map((r) => shortNumber(r)).join(' and ')}` : `Ask Ollie about y = ${firstText}`}
              </T>
              <Ms name="arrow_forward" color={p.violetInk} />
            </Row>
          </KCard>
        ) : null}
      </Col>
    </ToolScreen>
  );
}

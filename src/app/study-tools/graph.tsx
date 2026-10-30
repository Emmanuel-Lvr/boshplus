import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Card, ErrorNote, Field, IconButton, Note, Segmented, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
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
import { colors, game } from '@/theme';

const MAX_FUNCTIONS = 6;
const SAMPLES = 320;

interface Entry {
  id: number;
  text: string;
  visible: boolean;
}

const palette = () => [game.blue, game.rose, game.mint, game.orange, game.purple, '#19C6E6'];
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
  const traceColor = trace ? colorOf(trace.index) : colors.primary;

  return (
    <ToolScreen tool="graph" title="Graph Plotter" subtitle="Plot functions, zoom and find roots" scrollEnabled={!touching}>
      <View className="gap-space-md px-gutter">
        <View
          accessible
          accessibilityLabel={`Graph of ${valid.length} function${valid.length === 1 ? '' : 's'}, x from ${shortNumber(vp.xMin)} to ${shortNumber(vp.xMax)}. Drag to move, pinch to zoom, tap a curve to read a point.`}
          className="self-center overflow-hidden rounded-2xl bg-surface-container-lowest"
          style={{ width: W, height: H, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
          {...responder.panHandlers}
        >
          <View pointerEvents="none" style={{ width: W, height: H }}>
            <Svg width={W} height={H}>
              <Rect x={0} y={0} width={W} height={H} fill={colors['surface-container-lowest']} />
              {xs.map((t) => (
                <Line key={`gx${t}`} x1={sx(t)} y1={0} x2={sx(t)} y2={H} stroke={colors['outline-variant']} strokeWidth={t === 0 ? 0 : 1} opacity={0.7} />
              ))}
              {ys.map((t) => (
                <Line key={`gy${t}`} x1={0} y1={sy(t)} x2={W} y2={sy(t)} stroke={colors['outline-variant']} strokeWidth={t === 0 ? 0 : 1} opacity={0.7} />
              ))}
              {vp.yMin <= 0 && vp.yMax >= 0 ? <Line x1={0} y1={sy(0)} x2={W} y2={sy(0)} stroke={colors['on-surface']} strokeWidth={1.6} /> : null}
              {vp.xMin <= 0 && vp.xMax >= 0 ? <Line x1={sx(0)} y1={0} x2={sx(0)} y2={H} stroke={colors['on-surface']} strokeWidth={1.6} /> : null}
              {xs.filter((t) => Math.abs(t) > 1e-9).map((t) => (
                <SvgText key={`lx${t}`} x={sx(t)} y={Math.min(H - 3, axisX + 12)} fontSize={10} fontWeight="700" fill={colors['on-surface-variant']} textAnchor={sx(t) < 16 ? 'start' : sx(t) > W - 16 ? 'end' : 'middle'}>
                  {shortNumber(t)}
                </SvgText>
              ))}
              {ys.filter((t) => Math.abs(t) > 1e-9).map((t) => (
                <SvgText key={`ly${t}`} x={axisY + 4} y={sy(t) - 3} fontSize={10} fontWeight="700" fill={colors['on-surface-variant']}>
                  {shortNumber(t)}
                </SvgText>
              ))}
              <SvgText x={W - 6} y={Math.max(12, axisX - 5)} fontSize={11} fontWeight="900" fill={colors['on-surface']} textAnchor="end">
                x
              </SvgText>
              <SvgText x={Math.min(W - 12, axisY + 6)} y={12} fontSize={11} fontWeight="900" fill={colors['on-surface']}>
                y
              </SvgText>
              {paths.map((d, i) => (d ? <Path key={`p${parsed[i].entry.id}`} d={d} stroke={colorOf(i)} strokeWidth={2.6} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null))}
              {!touching
                ? analysis.items.flatMap((it) =>
                    it.roots.slice(0, 12).map((r) => <Circle key={`r${it.index}-${r}`} cx={sx(r)} cy={sy(0)} r={4} fill={colors['surface-container-lowest']} stroke={colorOf(it.index)} strokeWidth={2} />),
                  )
                : null}
              {!touching ? analysis.crossings.flatMap((c) => c.points.slice(0, 12).map((p) => <Circle key={`c${c.a}-${c.b}-${p.x}`} cx={sx(p.x)} cy={sy(p.y)} r={4.5} fill={colors['on-surface']} />)) : null}
              {trace ? (
                <G>
                  <Line x1={sx(trace.x)} y1={0} x2={sx(trace.x)} y2={H} stroke={traceColor} strokeWidth={1} strokeDasharray="4 4" />
                  <Circle cx={sx(trace.x)} cy={sy(trace.y)} r={6} fill={traceColor} stroke={colors['surface-container-lowest']} strokeWidth={2} />
                </G>
              ) : null}
            </Svg>
          </View>
        </View>

        <View className="flex-row flex-wrap items-center justify-center gap-2">
          <IconButton icon="add" label="Zoom in" onPress={() => setView(zoomViewport(vp, 0.6))} />
          <IconButton icon="remove" label="Zoom out" onPress={() => setView(zoomViewport(vp, 1 / 0.6))} />
          <IconButton icon="arrow_back" label="Move left" onPress={() => setView(panViewport(vp, -(vp.xMax - vp.xMin) * 0.25, 0))} />
          <IconButton icon="arrow_forward" label="Move right" onPress={() => setView(panViewport(vp, (vp.xMax - vp.xMin) * 0.25, 0))} />
          <IconButton icon="arrow_upward" label="Move up" onPress={() => setView(panViewport(vp, 0, (vp.yMax - vp.yMin) * 0.25))} />
          <IconButton icon="arrow_downward" label="Move down" onPress={() => setView(panViewport(vp, 0, -(vp.yMax - vp.yMin) * 0.25))} />
          <IconButton icon="fit_screen" label="Fit the curves to the screen vertically" onPress={fit} />
          <IconButton
            icon="restart_alt"
            label="Reset the view"
            onPress={() => {
              haptic.tap();
              setView(DEFAULT_VIEWPORT);
              setTrace(null);
            }}
          />
        </View>

        {trace ? (
          <Card className="flex-row items-center gap-3">
            <View className="h-3 w-3 rounded-full" style={{ backgroundColor: traceColor }} />
            <View className="min-w-0 flex-1">
              <Text variant="label-sm" weight="800" className="text-on-surface-variant">
                Point on f{subscript(trace.index + 1)}
              </Text>
              <Text variant="headline-sm" accessibilityLiveRegion="polite">
                ({shortNumber(trace.x)}, {shortNumber(trace.y)})
              </Text>
            </View>
            <IconButton icon="close" label="Clear the point" size={36} onPress={() => setTrace(null)} />
          </Card>
        ) : (
          <Text variant="label-sm" className="text-center text-on-surface-variant">
            Drag to move · pinch or use + / − to zoom · tap a curve to read a point
          </Text>
        )}

        <Segmented
          label="Angle unit for sin, cos and tan"
          value={angle}
          onChange={setAngle}
          options={[
            { id: 'rad', label: 'Radians' },
            { id: 'deg', label: 'Degrees' },
          ]}
        />

        <View className="gap-space-sm">
          {parsed.map((p, i) => (
            <View key={p.entry.id} className="gap-1.5">
              <View className="flex-row items-center gap-2">
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: p.entry.visible }}
                  accessibilityLabel={`${p.entry.visible ? 'Hide' : 'Show'} function ${i + 1}`}
                  onPress={() => update(p.entry.id, { visible: !p.entry.visible })}
                  className="h-11 w-11 items-center justify-center rounded-full"
                  style={{ backgroundColor: p.entry.visible ? colorOf(i) : colors['surface-container-high'] }}
                >
                  <Text weight="900" style={{ color: p.entry.visible ? '#fff' : colors['on-surface-variant'], fontSize: 13 }}>
                    f{subscript(i + 1)}
                  </Text>
                </Pressable>
                <View className="min-w-0 flex-1">
                  <Field
                    label={`Function ${i + 1}`}
                    value={p.entry.text}
                    onChangeText={(v) => update(p.entry.id, { text: v })}
                    placeholder="y = x^2"
                    error={!p.result.ok && p.entry.text.trim() !== ''}
                    maxLength={120}
                  />
                </View>
                {entries.length > 1 ? <IconButton icon="delete" label={`Remove function ${i + 1}`} onPress={() => setEntries((l) => l.filter((e) => e.id !== p.entry.id))} /> : null}
              </View>
              {!p.result.ok && p.entry.text.trim() !== '' ? <ErrorNote>{p.result.error}</ErrorNote> : null}
            </View>
          ))}
          {entries.length < MAX_FUNCTIONS ? (
            <TactileButton
              label="Add a function"
              leadingIcon="add"
              tone="soft"
              size="md"
              onPress={() => {
                setEntries((l) => [...l, { id: nextId, text: '', visible: true }]);
                setNextId((n) => n + 1);
              }}
            />
          ) : null}
          <View className="flex-row flex-wrap gap-2">
            {['y = x^2', 'y = 2x + 3', 'y = sin(x)', 'y = cos(x)', 'y = log(x)'].map((ex) => (
              <Pressable
                key={ex}
                accessibilityRole="button"
                accessibilityLabel={`Plot ${ex}`}
                onPress={() => {
                  haptic.select();
                  if (entries.length >= MAX_FUNCTIONS) return;
                  const blank = entries.find((e) => e.text.trim() === '');
                  if (blank) update(blank.id, { text: ex });
                  else {
                    setEntries((l) => [...l, { id: nextId, text: ex, visible: true }]);
                    setNextId((n) => n + 1);
                  }
                }}
                className="min-h-[36px] justify-center rounded-full bg-surface-container px-3"
              >
                <Text variant="label-md" weight="700" className="text-on-surface-variant">
                  {ex}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Card className="gap-space-sm">
          <Text variant="headline-sm">x range</Text>
          <View className="flex-row items-center gap-2">
            <View className="flex-1">
              <Field label="x minimum" value={xMinText} onChangeText={setXMinText} onSubmit={applyRange} onBlur={applyRange} keyboardType="decimal-pad" placeholder="x min" maxLength={12} />
            </View>
            <Text variant="body-md" weight="800">
              to
            </Text>
            <View className="flex-1">
              <Field label="x maximum" value={xMaxText} onChangeText={setXMaxText} onSubmit={applyRange} onBlur={applyRange} keyboardType="decimal-pad" placeholder="x max" maxLength={12} />
            </View>
          </View>
          {rangeError ? <ErrorNote>{rangeError}</ErrorNote> : null}
          <Field label="Evaluate every function at x" value={evalAt} onChangeText={setEvalAt} keyboardType="decimal-pad" placeholder="Evaluate at x = …" maxLength={14} />
          {evalValid
            ? valid.map((v) => {
                const index = parsed.findIndex((p) => p.entry.id === v.entry.id);
                const y = v.result.f(evalX);
                return (
                  <Text key={v.entry.id} variant="body-md" weight="700" style={{ color: colorOf(index) }}>
                    f{subscript(index + 1)}({shortNumber(evalX)}) = {Number.isFinite(y) ? shortNumber(y) : 'undefined here'}
                  </Text>
                );
              })
            : null}
        </Card>

        <Card className="gap-space-sm">
          <Text variant="headline-sm">Roots, intercepts and intersections</Text>
          <Note>These are numerical approximations found in the part of the graph on screen.</Note>
          {analysis.items.length === 0 ? <Text variant="body-sm" className="text-on-surface-variant">Enter a valid function to see its roots and intercepts.</Text> : null}
          {analysis.items.map((it) => (
            <View key={it.index} className="gap-0.5 border-b border-outline-variant pb-2">
              <View className="flex-row items-center gap-2">
                <View className="h-3 w-3 rounded-full" style={{ backgroundColor: colorOf(it.index) }} />
                <Text variant="label-md" weight="800">
                  f{subscript(it.index + 1)}
                </Text>
              </View>
              <Text variant="body-sm">
                Roots (where it crosses the x-axis):{' '}
                {it.roots.length === 0 ? 'none in this view' : `${it.roots.slice(0, 8).map((r) => `x ≈ ${shortNumber(r)}`).join(', ')}${it.roots.length > 8 ? ` (+${it.roots.length - 8} more)` : ''}`}
              </Text>
              <Text variant="body-sm">y-intercept: {it.intercept === null ? 'not defined at x = 0' : `(0, ${shortNumber(it.intercept)})`}</Text>
              {it.gaps.length > 0 ? (
                <View className="flex-row items-start gap-1.5 pt-0.5">
                  <Icon name="warning" size={16} color={colors.secondary} />
                  <Text variant="body-sm" className="min-w-0 flex-1" style={{ color: colors.secondary }}>
                    Not defined for x in {it.gaps.slice(0, 3).map(([a, b]) => `[${shortNumber(a)}, ${shortNumber(b)}]`).join(', ')}
                    {it.gaps.length > 3 ? ' …' : ''}
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
          {analysis.crossings.map((c) => (
            <Text key={`${c.a}-${c.b}`} variant="body-sm">
              f{subscript(c.a + 1)} and f{subscript(c.b + 1)} meet at:{' '}
              {c.points.length === 0 ? 'no point in this view' : c.points.slice(0, 6).map((p) => `(${shortNumber(p.x)}, ${shortNumber(p.y)})`).join(', ')}
            </Text>
          ))}
        </Card>
      </View>
    </ToolScreen>
  );
}

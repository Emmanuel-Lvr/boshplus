import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { Btn, Col, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard } from '@/components/kit/SoftParts';
import { useToolUsed } from '@/components/studytools/parts';
import { curveLook, FLAG, GraphBoard, type FlagKind, type FlagPoint } from '@/components/tools/GraphBoard';
import { SlideBar } from '@/components/tools/SlideBar';
import { Head, OllieSays, Quiet, SlideIn, ToolPage, toolInk, ToolSeg, useNum } from '@/components/tools/ToolKit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { recordLab } from '@/studytools/game/store';
import { clampViewport, findIntersections, findRoots, fitYRange, parseFunctionInput, shortNumber, undefinedRanges, yIntercept, zoomViewport, type Point, type Viewport } from '@/studytools/graph/plot';
import { sumProblem } from '@/studytools/math/problem';
import { useStudyToolsStore } from '@/studytools/store';
import { FONT_SCALE_CAP } from '@/theme';

const MAX_FUNCTIONS = 6;
/** Flags of one kind on one curve: sin x over a wide view would cover the paper with them. */
const MAX_FLAGS = 8;
/** The function the page opens with, and the part of the paper that shows it well. */
const FIRST = 'x² − 4x + 3';
const START = { xMin: -1.4, xMax: 5.6, yMid: 1.3 };
const EXAMPLES = ['x²', '2x + 3', 'sin(x)', 'cos(x)', 'log(x)', '1/x'];
/** Signs that are hard to find on a phone's keyboard. */
const SIGNS = ['x', '²', '^', '+', '−', '(', ')', '/', '√(', 'sin(', 'cos(', 'π'];

interface Entry {
  id: number;
  /** Without the "y =". */
  text: string;
  visible: boolean;
}

/** "x^2 - 4x" → "x² − 4x", once the student has finished typing it. */
export const tidyFunction = (text: string): string =>
  text
    .replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '')
    .replace(/\^2(?![\d.])/g, '²')
    .replace(/\^3(?![\d.])/g, '³')
    .replace(/-/g, '−')
    .trim();

/** Up to `max` answers on one line: "x = 1 and x = 3". */
const joined = (parts: string[], and: string, max = 4) => {
  const list = parts.slice(0, max);
  if (parts.length > max) return `${list.join(', ')} …`;
  return list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} ${and} ${list.at(-1)}`;
};

const FlagIcon = ({ kind }: { kind: FlagKind }) => (
  <Svg width={24} height={28} viewBox="0 0 24 28">
    <Path d="M4 27V3" stroke={kp().text} strokeWidth={3} strokeLinecap="round" />
    <Path d="M5 3l17 6-17 6z" fill={FLAG[kind]} />
  </Svg>
);

export default function GraphScreen() {
  useToolUsed('graph');
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const local = useNum();
  const french = useSettingsStore((x) => x.language) === 'fr';
  const angle = useStudyToolsStore((x) => x.graphAngle);
  const setAngle = useStudyToolsStore((x) => x.setGraphAngle);
  const { width } = useWindowDimensions();
  const W = Math.max(260, Math.min(width - 32, 560));
  const H = Math.round(Math.min(360, W * 0.92));
  const num = (v: number) => local(shortNumber(v)).replace(/-/g, '−');
  const pair = (q: Point) => `(${num(q.x)}${french ? ' ; ' : ', '}${num(q.y)})`;

  const home = useMemo<Viewport>(() => {
    const half = (((START.xMax - START.xMin) * H) / W) / 2;
    return { xMin: START.xMin, xMax: START.xMax, yMin: START.yMid - half, yMax: START.yMid + half };
  }, [H, W]);
  const [entries, setEntries] = useState<Entry[]>([{ id: 1, text: FIRST, visible: true }]);
  const [nextId, setNextId] = useState(2);
  const [view, setView] = useState<Viewport>(home);
  /** The view the special points are worked out for: it moves only when a drag ends or a button is used. */
  const [settled, setSettled] = useState<Viewport>(home);
  const [touching, setTouching] = useState(false);
  const [draw, setDraw] = useState(0);
  const [picked, setPicked] = useState(0);
  const [at, setAt] = useState(0.35);
  const [page, setPage] = useState<'graph' | 'points'>('graph');
  const [editing, setEditing] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const [xMin, setXMin] = useState(num(home.xMin));
  const [xMax, setXMax] = useState(num(home.xMax));
  const [badRange, setBadRange] = useState(false);
  const [evalAt, setEvalAt] = useState('');
  const inputs = useRef<Record<number, TextInputInstance | null>>({});

  const parsed = useMemo(() => entries.map((entry) => ({ entry, result: parseFunctionInput(entry.text, angle) })), [entries, angle]);
  const curves = useMemo(() => parsed.flatMap((x, index) => (x.entry.visible && x.result.ok ? [{ index, f: x.result.f }] : [])), [parsed]);

  // A function the student wrote themselves (not the one the page opens with), counted once they stop typing.
  const written = parsed
    .filter((x) => x.entry.visible && x.result.ok && x.entry.text !== FIRST)
    .map((x) => `y=${x.entry.text.replace(/\s+/g, '')}`)
    .join('|');
  useEffect(() => {
    if (!written) return;
    const id = setTimeout(() => written.split('|').forEach((f) => recordLab('plot', f)), 1200);
    return () => clearTimeout(id);
  }, [written]);

  const show = (next: Viewport, done = true) => {
    const v = clampViewport(next);
    setView(v);
    if (!done) return;
    setSettled(v);
    setXMin(num(v.xMin));
    setXMax(num(v.xMax));
    setBadRange(false);
  };

  const found = useMemo(() => {
    const items = curves.map(({ index, f }) => ({ index, roots: findRoots(f, settled.xMin, settled.xMax), start: yIntercept(f), gaps: undefinedRanges(f, settled.xMin, settled.xMax) }));
    const meets = curves.flatMap((a, i) => curves.slice(i + 1).map((b) => ({ a: a.index, b: b.index, points: findIntersections(a.f, b.f, settled.xMin, settled.xMax) })));
    const flags: FlagPoint[] = [];
    // The first flag on a point stays: where the two curves meet on an axis is one place, not three.
    const put = (f: FlagPoint) => {
      if (!flags.some((g) => Math.abs(g.x - f.x) < (settled.xMax - settled.xMin) * 1e-5 && Math.abs(g.y - f.y) < (settled.yMax - settled.yMin) * 1e-5)) flags.push(f);
    };
    items.forEach((it) => {
      it.roots.slice(0, MAX_FLAGS).forEach((x) => put({ x, y: 0, kind: 'x' }));
      if (it.start !== null && settled.xMin <= 0 && settled.xMax >= 0) put({ x: 0, y: it.start, kind: 'y' });
    });
    meets.forEach((m) => m.points.slice(0, MAX_FLAGS).forEach((q) => put({ ...q, kind: 'meet' })));
    return { items, meets, flags };
  }, [curves, settled]);

  const chosen = curves.find((x) => x.index === picked) ?? curves[0];
  const dotX = view.xMin + at * (view.xMax - view.xMin);
  const dotY = chosen ? chosen.f(dotX) : NaN;
  const dot = chosen && Number.isFinite(dotY) ? { x: Number(dotX.toPrecision(3)), y: chosen.f(Number(dotX.toPrecision(3))), index: chosen.index } : null;

  const update = (id: number, patch: Partial<Entry>) => setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const add = (text: string) => {
    haptic.tap();
    const blank = entries.find((e) => e.text.trim() === '');
    if (blank) update(blank.id, { text, visible: true });
    else if (entries.length < MAX_FUNCTIONS) {
      setEntries((l) => [...l, { id: nextId, text, visible: true }]);
      setNextId((n) => n + 1);
      setPicked(entries.length);
    } else return;
    setPage('graph');
    if (text) setDraw((n) => n + 1);
  };
  const remove = (id: number) => {
    haptic.tap();
    setEntries((l) => l.filter((e) => e.id !== id));
    setPicked(0);
  };
  const finish = (id: number, text: string) => {
    const tidy = tidyFunction(text);
    if (tidy !== text) update(id, { text: tidy });
    setEditing((e) => (e === id ? null : e));
    if (tidy && parseFunctionInput(tidy, angle).ok) setDraw((n) => n + 1);
  };

  const fit = () => {
    const range = fitYRange(curves.map((x) => x.f), view.xMin, view.xMax);
    if (!range) return;
    haptic.tap();
    show({ ...view, yMin: range.yMin, yMax: range.yMax });
  };
  const readNumber = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(/−/g, '-').replace(',', '.')));
  const applyRange = () => {
    const a = readNumber(xMin);
    const b = readNumber(xMax);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) return setBadRange(true);
    const half = ((b - a) * (view.yMax - view.yMin)) / (view.xMax - view.xMin) / 2;
    const mid = (view.yMin + view.yMax) / 2;
    show({ xMin: a, xMax: b, yMin: mid - half, yMax: mid + half });
  };
  const evalX = readNumber(evalAt);

  /** The first function that cannot be drawn, and what Ollie says about it. */
  const broken = parsed.find((x) => x.entry.visible && !x.result.ok && (x.entry.text.trim() !== '' || entries.length === 1));
  const trailing = broken ? /([+\-−×*/÷^])\s*$/.exec(broken.entry.text)?.[1] : undefined;
  const brokenText = () => {
    if (!broken || broken.result.ok) return '';
    if (broken.entry.text.trim() === '') return t('tl.graph.empty');
    if (trailing) return t('tl.graph.missing', { sign: trailing.replace('-', '−').replace('*', '×') });
    if (broken.entry.text.includes('=')) return t('tl.graph.equals');
    const bad = sumProblem(broken.result.error, t);
    return `${bad.title} ${bad.hint}.`;
  };

  const functionRow = (index: number, last: boolean) => {
    const { entry, result } = parsed[index];
    const look = curveLook(index);
    const bad = !result.ok && entry.text.trim() !== '';
    const n = index + 1;
    return (
      <View key={entry.id} style={last ? null : { borderBottomWidth: 1.5, borderBottomColor: s.track }}>
        <Row gap={10} style={{ minHeight: 54 }}>
          <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: bad || !entry.visible ? 'transparent' : look.color, borderWidth: 4, borderColor: bad ? c.no : look.color, opacity: entry.visible ? 1 : 0.5 }} />
          <T size={19} lh={26} w="900" maxFontSizeMultiplier={1.15}>
            y =
          </T>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' }}>
            <TextInput
              ref={(r) => {
                inputs.current[entry.id] = r;
              }}
              value={entry.text}
              // A student may type the "y =" too: it is already there, so it is not doubled.
              onChangeText={(v) => update(entry.id, { text: v.replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '') })}
              onFocus={() => setEditing(entry.id)}
              onBlur={() => finish(entry.id, entry.text)}
              placeholder="x²"
              placeholderTextColor={p.sub}
              maxLength={120}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="done"
              accessibilityLabel={t('tl.graph.fn', { n })}
              maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              style={{ flexGrow: trailing && broken?.entry.id === entry.id ? 0 : 1, flexShrink: 1, minWidth: 30, minHeight: 48, padding: 0, fontFamily: 'NunitoSans_900Black', fontSize: 19, color: bad ? c.no : p.text }}
            />
            {trailing && broken?.entry.id === entry.id ? <View pointerEvents="none" style={{ width: 30, height: 32, marginLeft: 6, borderRadius: 8, borderWidth: 2.5, borderStyle: 'dashed', borderColor: c.no }} /> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t(entry.visible ? 'tl.graph.hide' : 'tl.graph.show', { n })} onPress={() => update(entry.id, { visible: !entry.visible })} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ms name={entry.visible ? 'visibility' : 'visibility_off'} size={24} color={p.sub} />
          </Pressable>
          {entries.length > 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('tl.graph.remove', { n })} onPress={() => remove(entry.id)} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Ms name="close" size={22} color={p.sub} />
            </Pressable>
          ) : null}
        </Row>
        {editing === entry.id ? (
          <Row gap={6} wrap style={{ paddingBottom: 12 }}>
            {SIGNS.map((sign) => (
              <Pressable
                key={sign}
                accessibilityRole="button"
                accessibilityLabel={t('tl.graph.type', { k: sign })}
                onPress={() => {
                  haptic.select();
                  update(entry.id, { text: `${entry.text}${sign === '+' || sign === '−' ? ` ${sign} ` : sign}` });
                }}
                style={{ minWidth: 44, height: 44, paddingHorizontal: 10, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: s.track }}
              >
                <T size={17} lh={23} w="900" color={s.ink} maxFontSizeMultiplier={1.1}>
                  {sign}
                </T>
              </Pressable>
            ))}
          </Row>
        ) : null}
      </View>
    );
  };

  const board = (
    <View>
      <GraphBoard
        width={W}
        height={H}
        view={view}
        onView={show}
        curves={curves}
        dot={dot}
        onPick={(index, x) => {
          haptic.select();
          setPicked(index);
          setAt((x - view.xMin) / (view.xMax - view.xMin));
        }}
        flags={page === 'points' ? found.flags : null}
        draw={draw}
        onTouch={setTouching}
        onFit={fit}
        num={num}
      />
      <View style={{ position: 'absolute', right: 8, bottom: 12, flexDirection: 'row', gap: 6 }}>
        {(
          [
            ['remove', 'tl.graph.out', () => show(zoomViewport(view, 1 / 0.6))],
            ['add', 'tl.graph.in', () => show(zoomViewport(view, 0.6))],
            ['center_focus_strong', 'tl.graph.reset', () => show(home)],
          ] as const
        ).map(([icon, label, go]) => (
          <Pressable
            key={icon}
            accessibilityRole="button"
            accessibilityLabel={t(label)}
            hitSlop={3}
            onPress={() => {
              haptic.tap();
              go();
            }}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: s.track }}
          >
            <Ms name={icon} size={22} color={s.ink} />
          </Pressable>
        ))}
      </View>
    </View>
  );
  const addButton = entries.length < MAX_FUNCTIONS ? <RoundBtn icon="add" label={t('tl.graph.add')} onPress={() => add('')} /> : undefined;

  if (page === 'points') {
    const many = found.items.length > 1;
    const dotFor = (index: number) => (many ? <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: curveLook(index).color }} /> : null);
    const and = t('tl.graph.and');
    const rows: { key: string; icon: React.ReactNode; dots?: React.ReactNode; name: string; value: string }[] = [
      ...found.items.map((it) => ({ key: `x${it.index}`, icon: <FlagIcon kind="x" />, dots: dotFor(it.index), name: t('tl.graph.xAxis'), value: it.roots.length ? joined(it.roots.map((r) => `x = ${num(r)}`), and) : t('tl.graph.none') })),
      ...found.items.map((it) => ({ key: `y${it.index}`, icon: <FlagIcon kind="y" />, dots: dotFor(it.index), name: t('tl.graph.yAxis'), value: it.start === null ? t('tl.graph.noValue') : pair({ x: 0, y: it.start }) })),
      ...found.meets.map((m) => ({
        key: `m${m.a}-${m.b}`,
        icon: <FlagIcon kind="meet" />,
        dots: found.items.length > 2 ? (
          <Row gap={4}>
            {dotFor(m.a)}
            {dotFor(m.b)}
          </Row>
        ) : null,
        name: t('tl.graph.meet'),
        value: m.points.length ? joined(m.points.map(pair), and, 3) : t('tl.graph.none'),
      })),
      ...found.items.filter((it) => it.gaps.length > 0).map((it) => ({ key: `g${it.index}`, icon: <Ms name="block" size={22} color={p.sub} />, dots: dotFor(it.index), name: t('tl.graph.gap'), value: joined(it.gaps.map(([a, b]) => `[${num(a)}${french ? ' ; ' : ', '}${num(b)}]`), and, 2) })),
    ];
    const first = parsed[found.items[0]?.index ?? 0]?.entry.text ?? '';
    return (
      <ToolPage title={t('tl.tool.graph')} onBack={() => setPage('graph')} right={addButton} scrollEnabled={!touching}>
        <Col gap={16}>
          {board}
          <SoftCard style={{ paddingVertical: 0, paddingHorizontal: 14 }}>
            {parsed.map((x, i) => (
              <Row key={x.entry.id} gap={11} style={{ minHeight: 54, opacity: x.entry.visible ? 1 : 0.5, borderBottomWidth: i === parsed.length - 1 ? 0 : 1.5, borderBottomColor: s.track }}>
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: curveLook(i).color }} />
                <T size={19} lh={26} w="900" style={{ flex: 1 }}>{`y = ${x.entry.text}`}</T>
              </Row>
            ))}
          </SoftCard>
          <Col gap={8}>
            <Head title={t('tl.graph.points')} />
            <SoftCard style={{ paddingVertical: 0, paddingHorizontal: 14 }}>
              {rows.map((r, i) => (
                <SlideIn key={r.key} index={i}>
                  <Row gap={12} style={{ minHeight: 56, paddingVertical: 8, borderBottomWidth: i === rows.length - 1 ? 0 : 1.5, borderBottomColor: s.track }}>
                    {r.icon}
                    {r.dots}
                    <T size={16} lh={21} w="800" style={{ flex: 1 }}>
                      {r.name}
                    </T>
                    <T size={17} lh={23} w="900" style={{ maxWidth: '52%', textAlign: 'right' }}>
                      {r.value}
                    </T>
                  </Row>
                </SlideIn>
              ))}
            </SoftCard>
            <T size={14} lh={20} w="700" color={p.sub}>
              {t('tl.graph.near')}
            </T>
          </Col>
          {first ? <Btn label={t('tl.graph.why')} tone="lilac" onPress={() => openTutorWith(t('tl.graph.askWhy', { f: `y = ${first}` }))} /> : null}
        </Col>
      </ToolPage>
    );
  }

  const count = found.flags.length;
  return (
    <ToolPage
      title={t('tl.tool.graph')}
      right={addButton}
      scrollEnabled={!touching}
      footer={broken && editing === null ? <Btn label={t('tl.graph.finish')} tone="violet" onPress={() => inputs.current[broken.entry.id]?.focus()} /> : undefined}
    >
      <Col gap={14}>
        <SoftCard style={{ paddingVertical: 0, paddingLeft: 14, paddingRight: 6 }}>{parsed.map((_, i) => functionRow(i, i === parsed.length - 1))}</SoftCard>
        {board}
        {broken ? (
          <OllieSays picture={images.lab} text={brokenText()} />
        ) : (
          <>
            {chosen ? (
              <SoftCard style={{ paddingVertical: 10, gap: 0 }}>
                <Row between gap={10} style={{ alignItems: 'baseline' }}>
                  <T size={16} lh={22} w="800" color={p.sub} style={{ flexShrink: 1 }}>
                    {t('tl.graph.slide')}
                  </T>
                  <T size={20} lh={27} w="900" color={curves.length > 1 ? curveLook(chosen.index).color : undefined} numberOfLines={1}>
                    {dot ? pair(dot) : t('tl.graph.noValue')}
                  </T>
                </Row>
                <SlideBar value={at} onChange={setAt} onActive={setTouching} label={t('tl.graph.slide')} text={dot ? pair(dot) : t('tl.graph.noValue')} />
              </SoftCard>
            ) : null}
            {curves.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptic.tap();
                  setPage('points');
                }}
                style={{ marginBottom: 4 }}
              >
                {({ pressed }) => (
                  <View style={[{ minHeight: 70, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.goldBg }, pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: `0 4px 0 0 ${c.goldLip}` }]}>
                    <ArtIcon name="ui-flag" size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T size={16} lh={21} w="900" color={c.goldInk}>
                        {count === 0 ? t('tl.graph.foundNone') : count === 1 ? t('tl.graph.foundOne') : t('tl.graph.found', { n: count })}
                      </T>
                      <T size={14} lh={19} w="700" color={c.goldInk}>
                        {t(curves.length > 1 ? 'tl.graph.foundNote2' : 'tl.graph.foundNote')}
                      </T>
                    </View>
                    <Ms name="chevron_right" size={24} color={c.goldInk} />
                  </View>
                )}
              </Pressable>
            ) : null}
          </>
        )}
        <Row gap={8} wrap>
          <T size={15} lh={44} w="900">
            {t('tl.graph.try')}
          </T>
          {EXAMPLES.filter((x) => !entries.some((e) => e.text === x)).map((x) => (
            <Pressable key={x} accessibilityRole="button" accessibilityLabel={t('tl.graph.plot', { f: `y = ${x}` })} onPress={() => add(x)} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: p.card }}>
              <T size={16} lh={22} w="900" color={s.ink}>
                {x}
              </T>
            </Pressable>
          ))}
        </Row>

        <Quiet label={t('tl.graph.more')} icon={more ? 'expand_less' : 'expand_more'} onPress={() => setMore((v) => !v)} />
        {more ? (
          <SoftCard style={{ gap: 14 }}>
            <Row gap={10}>
              <T size={16} lh={22} w="800" style={{ flex: 1 }}>
                {t('tl.graph.from')}
              </T>
              <NumberBox value={xMin} onChange={setXMin} onDone={applyRange} label={t('tl.graph.xMin')} />
              <T size={16} lh={22} w="800">
                {t('tl.graph.to')}
              </T>
              <NumberBox value={xMax} onChange={setXMax} onDone={applyRange} label={t('tl.graph.xMax')} />
            </Row>
            {badRange ? (
              <T size={15} lh={21} w="800" color={c.no} accessibilityRole="alert">
                {t('tl.graph.rangeBad')}
              </T>
            ) : null}
            <Btn sm label={t('tl.graph.fit')} tone="lilac" onPress={fit} />
            <Col gap={6}>
              <T size={15} lh={21} w="800" color={p.sub}>
                {t('tl.graph.angles')}
              </T>
              <ToolSeg
                label={t('tl.graph.angles')}
                value={angle}
                onChange={setAngle}
                items={[
                  { key: 'rad', label: t('tl.graph.radians') },
                  { key: 'deg', label: t('tl.graph.degrees') },
                ]}
              />
            </Col>
            <Row gap={10}>
              <T size={16} lh={22} w="800" style={{ flex: 1 }}>
                {t('tl.graph.yAt')}
              </T>
              <NumberBox value={evalAt} onChange={setEvalAt} label={t('tl.graph.yAt')} />
            </Row>
            {Number.isFinite(evalX)
              ? curves.map(({ index, f }) => (
                  <Row key={index} gap={10}>
                    <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: curveLook(index).color }} />
                    <T size={18} lh={24} w="900" style={{ flex: 1 }}>
                      {Number.isFinite(f(evalX)) ? `y = ${num(f(evalX))}` : t('tl.graph.noValue')}
                    </T>
                  </Row>
                ))
              : null}
          </SoftCard>
        ) : null}
      </Col>
    </ToolPage>
  );
}

function NumberBox({ value, onChange, onDone, label }: { value: string; onChange: (v: string) => void; onDone?: () => void; label: string }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      onSubmitEditing={onDone}
      onBlur={onDone}
      keyboardType="numbers-and-punctuation"
      returnKeyType="done"
      accessibilityLabel={label}
      maxLength={12}
      maxFontSizeMultiplier={FONT_SCALE_CAP.input}
      style={{ width: 84, height: 48, borderRadius: 14, textAlign: 'center', backgroundColor: soft().track, color: kp().text, fontFamily: 'NunitoSans_900Black', fontSize: 18, padding: 0 }}
    />
  );
}

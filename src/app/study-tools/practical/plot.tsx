import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { Btn, Col, K, Ms, Row, T, kp } from '@/components/kit';
import { BenchScene, EngineHeading, IntroCard, ResultCard, ResultsTable, StatCard } from '@/components/lab/engine';
import { GlassBlock } from '@/components/lab/Instruments';
import { PencilGraph } from '@/components/lab/PencilGraph';
import { SpringRig } from '@/components/lab/SpringRig';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { playEvent } from '@/lib/sounds';
import { findPractical, practicalTag } from '@/lab/catalogue';
import { analyse, examinerChecks, findPlot, plotPoint, plotRows, type PlotPractical } from '@/lab/plot';
import { awardLabXp, usePracticalStore } from '@/lab/store';

const PLOT_XP = 15;

/**
 * Measure and plot (canvas board MeasurePlot): change one thing a step at a time, read the instrument, watch the results
 * table and the pencil graph fill, then get the answer from the line of best fit.
 */
export default function PlotPracticalScreen() {
  useToolUsed('practical');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const practical = findPlot(id);
  const entry = findPractical(id);
  if (!practical || !entry) {
    return (
      <ToolScreen title="Practical not found" fallback="/study-tools/practical">
        <View style={{ padding: 16 }}>
          <T k="b">This practical is not in the lab. Go back and pick another one.</T>
        </View>
      </ToolScreen>
    );
  }
  return <PlotRun key={practical.id} practical={practical} title={entry.title} tag={practicalTag(entry)} subject={entry.subject} />;
}

function PlotRun({ practical: p, title, tag, subject }: { practical: PlotPractical; title: string; tag: string; subject: 'chemistry' | 'physics' | 'biology' }) {
  const kit = kp();
  const rows = useMemo(() => plotRows(p), [p]);
  const all = useMemo(() => rows.map((r) => plotPoint(p, r)), [p, rows]);
  const last = rows.length - 1;
  const [n, setN] = useState(0);
  const [reward, setReward] = useState<number | null>(null);
  const awarded = useRef(false);
  const complete = n === last;
  const taken = useMemo(() => rows.slice(0, n + 1), [rows, n]);
  const graph = useMemo(() => analyse(p, taken), [p, taken]);
  const answer = complete ? p.result(graph) : null;
  const row = rows[n];

  const markOpened = usePracticalStore((s) => s.markOpened);
  useEffect(() => {
    markOpened(p.id, complete ? 'Finished: your graph and answer are ready.' : `${n + 1} of ${rows.length} readings taken.`);
  }, [complete, markOpened, n, p.id, rows.length]);

  useEffect(() => {
    if (!complete || awarded.current || !answer) return;
    awarded.current = true;
    const xp = awardLabXp(PLOT_XP);
    setReward(xp);
    playEvent('answer.right');
    if (xp > 0) playEvent('xp.reward');
    usePracticalStore.getState().addEntry({
      kind: 'plot',
      title,
      subject,
      score: 4,
      max: 4,
      summary: answer.line,
      details: [p.intro.replace(/\*\*/g, ''), ...rows.map((r) => `${p.xHead} ${r.x.toFixed(p.xDp)} · ${p.readHead} ${r.r.toFixed(p.readDp)}${r.d.map((d, i) => ` · ${p.derived[i].head} ${d.toFixed(p.derived[i].dp)}`).join('')}`), answer.line, answer.note],
    });
  }, [answer, complete, p, rows, subject, title]);

  const xText = row.x.toFixed(p.xDp);
  const readText = row.r.toFixed(p.readDp);
  const derivedCard = p.derived[0];
  const heads = [p.xHead, p.readHead, ...p.derived.map((d) => d.head)];
  const tableRows = rows.map((r, i) => (i <= n ? [r.x.toFixed(p.xDp), r.r.toFixed(p.readDp), ...r.d.map((d, j) => d.toFixed(p.derived[j].dp))] : heads.map(() => null)));
  const checks = examinerChecks(p, n + 1, rows.length);
  const left = last - n;
  const rigLabel = `${p.xCard.toLowerCase()} ${xText} ${p.xUnit}; ${p.instrument.toLowerCase()} reads ${readText} ${p.readUnit}`;

  return (
    <ToolScreen title={title} subtitle={tag} fallback="/study-tools/practical">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <IntroCard text={p.intro} />

        {p.rig === 'spring' ? <SpringRig reading={row.r} masses={Math.round(row.x)} accessibilityLabel={`Steel spring hanging from a clamp beside a vertical metre rule, ${Math.round(row.x)} slotted masses on the hanger; pointer at ${readText} cm`} /> : null}
        {p.rig === 'glass' ? (
          <View style={{ borderRadius: 16, overflow: 'hidden', boxShadow: `0 4px 0 0 ${kit.line}` }}>
            <GlassBlock i={Math.round(row.x)} r={Math.round(row.r)} accessibilityLabel={`A ray enters the glass block at ${xText} degrees and bends to ${readText} degrees`} />
          </View>
        ) : null}
        {p.rig === 'bench' && p.apparatus.length > 0 ? <BenchScene pictures={p.apparatus} height={170} accessibilityLabel={`On the bench: ${p.apparatus.join(', ')}. ${rigLabel}`} /> : null}

        <Row gap={8}>
          <StatCard label={p.xCard} value={xText} unit={p.xUnit} />
          <StatCard label={p.instrument} value={readText} unit={p.readUnit} accent />
          {derivedCard?.card ? <StatCard label={derivedCard.card} value={row.d[0].toFixed(derivedCard.dp)} unit={derivedCard.head.split(' / ')[1]} /> : null}
        </Row>
        <Row gap={10}>
          <Btn label={p.back} tone="soft" flex disabled={n === 0} onPress={() => setN((v) => Math.max(0, v - 1))} />
          <Btn label={p.next} flex disabled={complete} onPress={() => setN((v) => Math.min(last, v + 1))} />
        </Row>

        <Col gap={8}>
          <EngineHeading>Results Table</EngineHeading>
          <ResultsTable heads={heads} rows={tableRows} current={n} />
        </Col>

        <Col gap={8}>
          <EngineHeading>Your Graph</EngineHeading>
          <PencilGraph result={graph} all={all} fit={p.fit} xLabel={p.xLabel} yLabel={p.yLabel} complete={complete} accessibilityLabel={`Pencil graph of ${p.yLabel} against ${p.xLabel}, ${taken.length} points plotted${complete ? ', with the line drawn' : ''}`} />
        </Col>

        {answer ? (
          <ResultCard tag={reward === 0 ? answer.tag.replace(/ · \+\d+ XP/, '') : answer.tag} line={answer.line} note={answer.note} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: kit.tint }}>
            <Ms name="show_chart" size={22} color={kit.primary} />
            <T k="b" w="700" style={{ flex: 1 }}>
              {`${left} more ${left === 1 ? 'reading' : 'readings'} to go, then draw your ${p.fit === 'curve' ? 'curve' : p.fit === 'peak' ? 'two lines' : 'best-fit line'}.`}
            </T>
          </View>
        )}

        <View style={{ backgroundColor: kit.card, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, gap: 8, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)' }}>
          <EngineHeading>What the Examiner Marks</EngineHeading>
          {checks.map((c) => (
            <View key={c.text} accessible accessibilityLabel={`${c.text}${c.ok ? ', done' : ''}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ok ? K.mint : kit.line }}>
                <T k="sm" w="900" color={c.ok ? '#FFFFFF' : kit.sub}>
                  {c.ok ? '✓' : '•'}
                </T>
              </View>
              <T k="b" style={{ flex: 1 }}>
                {c.text}
              </T>
            </View>
          ))}
        </View>
      </Col>
    </ToolScreen>
  );
}

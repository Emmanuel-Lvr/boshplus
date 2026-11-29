import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Col, K, KPill, Ms, T, kp } from '@/components/kit';
import { EngineHeading, LetterOption, OllieTip, ResultCard, ResultsTable } from '@/components/lab/engine';
import { TubeSceneView } from '@/components/lab/TubeScene';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { findPractical, LEVELS, practicalTag } from '@/lab/catalogue';
import { awardLabXp, usePracticalStore } from '@/lab/store';
import { findTube, type TubePractical } from '@/lab/tests';

const TEST_XP = 5;
const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Test-tube analysis (canvas board TestTube): one tab per test. Read the reagent, look at the tube (or the flame), pick the
 * observation you would write, and the observation and inference go into the results table.
 */
export default function TestTubeScreen() {
  useToolUsed('practical');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const practical = findTube(id);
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
  return <TubeRun key={practical.id} practical={practical} title={entry.title} tag={practicalTag(entry)} level={LEVELS[entry.level].tag} subject={entry.subject} />;
}

function TubeRun({ practical, title, tag, level, subject }: { practical: TubePractical; title: string; tag: string; level: string; subject: 'chemistry' | 'physics' | 'biology' }) {
  const p = kp();
  const [tab, setTab] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const rewarded = useRef(new Set<number>());
  const finished = useRef(false);
  const t = practical.tests[tab];
  const picked = picks[tab];
  const solved = picked === t.correct;
  const done = practical.tests.filter((x, i) => picks[i] === x.correct).length;
  const all = done === practical.tests.length;

  const markOpened = usePracticalStore((s) => s.markOpened);
  useEffect(() => {
    markOpened(practical.id, all ? 'Every test done: your table is complete.' : `${done} of ${practical.tests.length} tests done.`);
  }, [all, done, markOpened, practical.id, practical.tests.length]);

  useEffect(() => {
    if (!all || finished.current) return;
    finished.current = true;
    usePracticalStore.getState().addEntry({
      kind: 'tests',
      title,
      subject,
      score: practical.tests.length,
      max: practical.tests.length,
      summary: `${practical.tests.length} tests, every observation right`,
      details: practical.tests.map((x) => `${x.label}: ${x.obs} → ${x.inf}`),
    });
  }, [all, practical.tests, subject, title]);

  const pick = (i: number) => {
    setPicks((prev) => ({ ...prev, [tab]: i }));
    const right = i === t.correct;
    playEvent(right ? 'answer.right' : 'answer.wrong');
    if (right && !rewarded.current.has(tab)) {
      rewarded.current.add(tab);
      if (awardLabXp(TEST_XP) > 0) playEvent('xp.reward');
    }
  };

  return (
    <ToolScreen title={title} subtitle={tag} fallback="/study-tools/practical">
      <Col gap={12} style={{ paddingBottom: 24 }}>
        <View style={{ paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T k="tag" w="800" color={p.sub}>
            {`${practical.tests.length} tests`}
          </T>
          <KPill label={`${done} / ${practical.tests.length} DONE`} tone={all ? 'mint' : 'blue'} style={{ alignSelf: 'center' }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel="Tests" contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }}>
          {practical.tests.map((x, i) => {
            const on = i === tab;
            const ok = picks[i] === x.correct;
            return (
              <Pressable
                key={x.label}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${x.label}${ok ? ', done' : ''}`}
                onPress={() => {
                  haptic.select();
                  setTab(i);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 2, borderColor: on ? K.blue : 'transparent', backgroundColor: on ? p.tint : p.card, boxShadow: `0 3px 0 0 ${on ? K.blueEdge : p.line}` }}
              >
                <Ms name={x.icon} size={18} color={on ? p.primary : p.text} />
                <T k="b" w="800" size={14} color={on ? p.primary : p.text}>
                  {x.label}
                </T>
                {ok ? (
                  <T k="b" w="900" size={14} color={K.mintEdge}>
                    ✓
                  </T>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>

        <Col gap={16} style={{ paddingHorizontal: 16 }}>
          <View style={{ backgroundColor: p.card, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, gap: 6, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <T k="tag" w="800" color={p.sub}>
                {t.sample}
              </T>
              <KPill label={level} tone={level === 'A LEVEL' ? 'violet' : 'grey'} style={{ alignSelf: 'center' }} />
            </View>
            <T k="b">{t.reagent}</T>
          </View>

          <TubeSceneView scene={t.scene} bottle={t.bottle} label={t.picture} />

          <View style={{ gap: 2 }}>
            <T k="tag" w="800" color={p.primary}>
              What do you see?
            </T>
            <T k="b" w="700">
              Pick the observation you would write in the table.
            </T>
            <T k="sm" color={p.sub}>
              {t.hint}
            </T>
          </View>
          <Col gap={10}>
            {t.options.map((text, i) => (
              <LetterOption key={text} letter={LETTERS[i]} text={text} state={picked === i ? (i === t.correct ? 'right' : 'wrong') : 'idle'} onPress={() => pick(i)} />
            ))}
          </Col>

          {solved ? <ResultCard tag={`INFERENCE · +${TEST_XP} XP`} line={t.inf} /> : null}

          <Col gap={8}>
            <EngineHeading>Your Results Table</EngineHeading>
            <ResultsTable
              firstColumnLeft
              heads={['TEST', 'OBSERVATION', 'INFERENCE']}
              rows={practical.tests.map((x, i) => (picks[i] === x.correct ? [x.label, x.obs, x.inf] : [x.label, null, null]))}
              current={tab}
            />
          </Col>

          <OllieTip text={t.tip} />
        </Col>
      </Col>
    </ToolScreen>
  );
}

import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Btn, Col, K, KPill, Row, T, kp } from '@/components/kit';
import { EngineHeading, LetterOption, OllieTip, ResultCard, ResultsTable } from '@/components/lab/engine';
import { TubeSceneView } from '@/components/lab/TubeScene';
import { Bench3D } from '@/components/lab3d/Bench3D';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { findPractical, LEVELS, practicalTag } from '@/lab/catalogue';
import { awardLabXp, usePracticalStore } from '@/lab/store';
import { findTube, type TubePractical, type TubeScene, type TubeTest } from '@/lab/tests';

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

/** What a test has been through so far: drops of reagent, whether it went in excess, or (for a one-step test) whether it is done. */
interface Progress {
  drops: number;
  excess: boolean;
  done: boolean;
}
const FRESH: Progress = { drops: 0, excess: false, done: false };

/** A test the student does in two stages (a drop at a time, then in excess), as the qualitative-analysis notes ask. */
const inStages = (x: TubeTest) => x.scene.kind === 'tube' && /in excess/i.test(x.reagent);
/** A precipitate that dissolves in excess is not in the finished picture: only the solution it leaves is. */
const dissolves = (x: TubeTest) => x.scene.kind === 'tube' && !x.scene.ppt;
/** For those, the solution and the precipitate before the excess, from what the observation says first. */
const BEFORE_EXCESS: [RegExp, string, string][] = [
  [/^grey-green ppt/i, '#DDE9D8', '#6F8F6A'],
  [/^blue ppt/i, '#D6E6F7', '#3F7FD0'],
  [/^white ppt/i, '#EEF1F5', '#F7F8FA'],
];
/** The blue edge of a Bunsen flame before anything is held in it. */
const PLAIN_FLAME: TubeScene = { kind: 'flame', flame: '#7FA8FF', core: '#D6E4FF' };

/** The tube as it looks so far: plain liquid, the precipitate after a couple of drops, then what excess does to it. */
function sceneNow(x: TubeTest, at: Progress): TubeScene {
  if (x.scene.kind === 'flame') return at.done ? x.scene : PLAIN_FLAME;
  if (inStages(x)) {
    if (at.excess) return x.scene;
    const [, liquid, ppt] = dissolves(x) ? (BEFORE_EXCESS.find(([re]) => re.test(x.obs)) ?? BEFORE_EXCESS[2]) : [null, x.scene.liquid, x.scene.ppt];
    return at.drops >= 2 ? { kind: 'tube', liquid: liquid as string, ppt: ppt as string } : { kind: 'tube', liquid: liquid as string };
  }
  return at.done ? x.scene : { kind: 'tube', liquid: x.scene.liquid };
}

function TubeRun({ practical, title, tag, level, subject }: { practical: TubePractical; title: string; tag: string; level: string; subject: 'chemistry' | 'physics' | 'biology' }) {
  const [grab, setGrab] = useState(false);
  const p = kp();
  const [tab, setTab] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [progress, setProgress] = useState<Record<number, Progress>>({});
  const rewarded = useRef(new Set<number>());
  const finished = useRef(false);
  const t = practical.tests[tab];
  const at = progress[tab] ?? FRESH;
  const staged = inStages(t);
  const ready = staged ? at.excess : at.done;
  const picked = picks[tab];
  const solved = picked === t.correct;
  const done = practical.tests.filter((x, i) => picks[i] === x.correct).length;
  const all = done === practical.tests.length;
  const set = (next: Partial<Progress>) => setProgress((prev) => ({ ...prev, [tab]: { ...(prev[tab] ?? FRESH), ...next } }));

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

  const steps: [string, string][] = staged
    ? [
        [`Add ${t.bottle[0]} a drop at a time`, at.drops >= 2 ? 'Something has formed. Look closely.' : 'Watch the tube as each drop lands.'],
        ['Then add it in excess', at.excess ? 'Look again: has anything changed?' : 'Does what formed dissolve?'],
        ['Say what you see', solved ? 'Right: write both parts.' : 'Pick the observation for your table.'],
      ]
    : [
        [t.scene.kind === 'flame' ? 'Hold the wire in the flame' : 'Do the test', at.done ? 'Look closely at what happens.' : t.reagent],
        ['Say what you see', solved ? 'Right: that goes in your table.' : 'Pick the observation for your table.'],
      ];
  const step = staged ? (at.drops < 2 ? 0 : !at.excess ? 1 : 2) : at.done ? 1 : 0;
  const shortInf = (x: TubeTest) => x.inf.replace(/ present$/, '');

  return (
    <ToolScreen scrollEnabled={!grab} title={title} subtitle={tag} fallback="/study-tools/practical">
      <Col gap={12} style={{ paddingBottom: 24 }}>
        <View style={{ paddingHorizontal: 16 }}>
          <Bench3D practicalId={practical.id} height={240} companion onGrab={setGrab} />
        </View>
        <View style={{ paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T k="tag" w="800" color={p.sub}>
            {`${practical.tests.length} unknowns`}
          </T>
          <KPill label={`${done} / ${practical.tests.length} DONE`} tone={all ? 'mint' : 'blue'} style={{ alignSelf: 'center' }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel="Unknown solutions" contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }}>
          {practical.tests.map((x, i) => {
            const on = i === tab;
            const ok = picks[i] === x.correct;
            return (
              <Pressable
                key={x.label}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${x.label}${ok ? `, done: ${x.inf}` : ''}`}
                onPress={() => {
                  haptic.select();
                  setTab(i);
                }}
                style={{ alignItems: 'center', minWidth: 72, minHeight: 52, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderColor: on ? K.blue : ok ? K.mint : 'transparent', backgroundColor: on ? p.tint : ok ? p.mintBg : p.card, boxShadow: `0 3px 0 0 ${on ? K.blueEdge : ok ? K.mintEdge : p.line}` }}
              >
                <T k="b" w="900" size={14} color={on ? p.primary : ok ? p.mintInk : p.text}>
                  {ok ? `${x.label} ✓` : x.label}
                </T>
                <T k="tag" w="900" color={on ? p.primary : ok ? p.mintInk : p.mute} style={{ fontSize: 11 }}>
                  {ok ? shortInf(x) : on ? 'NOW' : '?'}
                </T>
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

          <View>
            <TubeSceneView scene={sceneNow(t, at)} bottle={t.bottle} label={ready ? t.picture : `${t.sample}, before the test`} />
            {staged && at.drops > 0 ? (
              <View style={{ position: 'absolute', left: 12, top: 12, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: 'rgba(25,25,48,0.75)' }}>
                <T k="tag" w="900" color="#ffffff">
                  {at.excess ? `EXCESS ${t.bottle[0]}` : `${at.drops} ${at.drops === 1 ? 'DROP' : 'DROPS'}`}
                </T>
              </View>
            ) : null}
          </View>

          <Col gap={8} accessibilityRole="list" accessibilityLabel="Steps">
            {steps.map(([head, note], i) => {
              const isDone = i < step || (i === steps.length - 1 && solved);
              const current = i === step && !solved;
              return (
                <View key={head} accessible accessibilityLabel={`Step ${i + 1}: ${head}. ${note}${isDone ? '. Done' : ''}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: current ? p.tint : p.card, boxShadow: current ? undefined : `0 2px 0 0 ${p.line}` }}>
                  <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: isDone ? K.mint : current ? K.blue : p.halo }}>
                    <T k="b" w="900" size={14} color={isDone || current ? '#ffffff' : p.mute}>
                      {isDone ? '✓' : String(i + 1)}
                    </T>
                  </View>
                  <Col f1>
                    <T k="b" w="800">
                      {head}
                    </T>
                    <T k="sm" color={p.sub}>
                      {note}
                    </T>
                  </Col>
                </View>
              );
            })}
          </Col>

          {staged ? (
            <Row gap={10}>
              <Btn
                label="Add a drop"
                icon="water_drop"
                flex
                disabled={at.excess}
                onPress={() => {
                  haptic.tap();
                  set({ drops: at.drops + 1 });
                }}
              />
              <Btn
                label="Add in excess"
                flex
                disabled={at.drops < 2 || at.excess}
                onPress={() => {
                  haptic.tap();
                  set({ excess: true });
                }}
              />
            </Row>
          ) : !at.done ? (
            <Btn
              label={t.scene.kind === 'flame' ? 'Hold it in the flame' : 'Do the test'}
              onPress={() => {
                haptic.tap();
                set({ done: true });
              }}
            />
          ) : null}

          {ready ? (
            <Col gap={10}>
              <EngineHeading>What Do You Write?</EngineHeading>
              <T k="sm" color={p.sub}>
                {t.hint}
              </T>
              {t.options.map((text, i) => (
                <LetterOption key={text} letter={LETTERS[i]} text={text} state={picked === i ? (i === t.correct ? 'right' : 'wrong') : 'idle'} onPress={() => pick(i)} />
              ))}
            </Col>
          ) : null}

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

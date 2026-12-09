import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, K, Ms, Row, T, kp } from '@/components/kit';
import { BenchScene, EngineHeading, LetterOption } from '@/components/lab/engine';
import { Bench3D } from '@/components/lab3d/Bench3D';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { findPractical, LAB_SUBJECTS, LEVELS } from '@/lab/catalogue';
import { awardLabXp, usePracticalStore } from '@/lab/store';
import { findSteps, type StepsPractical } from '@/lab/steps';

const DONE_XP = 20;
const LETTERS = ['A', 'B', 'C'];

/**
 * Step-by-step (canvas board Walkthrough): the method one step at a time, with the equipment, why it is done and any
 * safety point. Each step's quick check must be right before the next one opens.
 */
export default function StepsScreen() {
  useToolUsed('practical');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const practical = findSteps(id);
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
  const subject = LAB_SUBJECTS.find((s) => s.id === entry.subject)?.short ?? '';
  return <StepsRun key={practical.id} practical={practical} title={entry.title} tag={`${LEVELS[entry.level].tag} · ${subject} · ${practical.tag}`} subject={entry.subject} />;
}

/** The answers in a fixed order of their own for each step, so the right one is not always A. */
function orderFor(step: number, n: number): number[] {
  const orders = [
    [0, 1, 2],
    [1, 0, 2],
    [2, 0, 1],
    [1, 2, 0],
    [0, 2, 1],
    [2, 1, 0],
  ];
  return orders[(step * 5 + n) % orders.length];
}

function StepsRun({ practical: sp, title, tag, subject }: { practical: StepsPractical; title: string; tag: string; subject: 'chemistry' | 'physics' | 'biology' }) {
  const [grab, setGrab] = useState(false);
  const p = kp();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [finished, setFinished] = useState(false);
  const [xp, setXp] = useState<number | null>(null);
  const rewarded = useRef(false);
  const s = sp.steps[step];
  const order = useMemo(() => orderFor(step, sp.steps.length), [step, sp.steps.length]);
  const picked = answers[step];
  const solved = picked === s.correct;
  const right = (i: number) => answers[i] === sp.steps[i].correct;
  const last = step === sp.steps.length - 1;

  const markOpened = usePracticalStore((st) => st.markOpened);
  useEffect(() => {
    markOpened(sp.id, finished ? 'Method done.' : `Step ${step + 1} of ${sp.steps.length}: ${s.title.toLowerCase()}.`);
  }, [finished, markOpened, s.title, sp.id, sp.steps.length, step]);

  const finish = () => {
    setFinished(true);
    if (rewarded.current) return;
    rewarded.current = true;
    const given = awardLabXp(DONE_XP);
    setXp(given);
    playEvent('answer.right');
    if (given > 0) playEvent('xp.reward');
    usePracticalStore.getState().addEntry({ kind: 'steps', title, subject, score: sp.steps.length, max: sp.steps.length, summary: sp.done.title, details: sp.steps.map((x, i) => `${i + 1}. ${x.title}: ${x.body}`) });
  };

  return (
    <ToolScreen scrollEnabled={!grab} title={title} subtitle={tag} fallback="/study-tools/practical">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <Bench3D practicalId={sp.id} height={240} companion onGrab={setGrab} />
        <View style={{ backgroundColor: p.card, borderRadius: 12, padding: 14, gap: 4, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <T k="tag" w="800" color={p.primary}>
            {sp.lead.title}
          </T>
          <T k="b" w="900" size={16} lh={22}>
            {sp.lead.line}
          </T>
          <T k="sm" color={p.sub}>
            {sp.lead.body}
          </T>
        </View>

        <View style={{ gap: 6 }} accessible accessibilityLabel={finished ? 'Every step done' : `Step ${step + 1} of ${sp.steps.length}`}>
          <Row gap={6}>
            {sp.steps.map((x, i) => (
              <View key={x.title} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: finished || right(i) ? K.blue : i === step ? '#BBC3FF' : p.line }} />
            ))}
          </Row>
          <T k="tag" w="800" color={p.sub}>
            {finished ? 'EVERY STEP DONE' : `STEP ${step + 1} OF ${sp.steps.length}`}
          </T>
        </View>

        {!finished ? (
          <>
            <BenchScene pictures={s.pictures} height={190} />
            <View style={{ backgroundColor: p.card, borderRadius: 16, padding: 14, gap: 10, boxShadow: `0 4px 0 0 ${p.line}` }}>
              <Row gap={10}>
                <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: K.blue }}>
                  <T k="b" w="900" color="#FFFFFF">
                    {String(step + 1)}
                  </T>
                </View>
                <T k="h3" accessibilityRole="header" style={{ flex: 1 }}>
                  {s.title}
                </T>
              </Row>
              <T k="b">{s.body}</T>
              <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderRadius: 10, backgroundColor: p.goldBg }}>
                <Ms name="lightbulb" size={20} color={p.goldInk} />
                <T k="sm" color={p.goldInk} style={{ flex: 1 }}>
                  <T k="sm" w="900" color={p.goldInk}>
                    Why:{' '}
                  </T>
                  {s.why}
                </T>
              </View>
              {s.safety ? (
                <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderRadius: 10, backgroundColor: p.roseBg }}>
                  <Ms name="health_and_safety" size={20} color={p.roseInk} />
                  <T k="sm" color={p.roseInk} style={{ flex: 1 }}>
                    <T k="sm" w="900" color={p.roseInk}>
                      Safety:{' '}
                    </T>
                    {s.safety}
                  </T>
                </View>
              ) : null}
            </View>

            <Col gap={10}>
              <T k="h3" accessibilityRole="header">{`Quick Check: ${s.q}`}</T>
              {order.map((i, pos) => (
                <LetterOption
                  key={s.opts[i]}
                  letter={LETTERS[pos]}
                  text={s.opts[i]}
                  state={picked === i ? (i === s.correct ? 'right' : 'wrong') : 'idle'}
                  wrongTag="NOT QUITE, TRY ANOTHER"
                  onPress={() => {
                    setAnswers((a) => ({ ...a, [step]: i }));
                    playEvent(i === s.correct ? 'answer.right' : 'answer.wrong');
                  }}
                />
              ))}
            </Col>

            <Row gap={10}>
              <Btn label="Back" tone="soft" flex disabled={step === 0} onPress={() => setStep((v) => Math.max(0, v - 1))} />
              <Btn label={last ? 'Finish' : 'Next step'} flex trailingIcon={last ? 'check' : 'arrow_forward'} disabled={!solved} onPress={() => (last ? finish() : setStep((v) => v + 1))} />
            </Row>
          </>
        ) : (
          <View style={{ alignItems: 'center', gap: 8, padding: 18, borderRadius: 20, backgroundColor: p.mintBg, boxShadow: `0 4px 0 0 ${K.mint}` }}>
            <Image source={images.labCheer} contentFit="contain" style={{ width: 120, height: 120 }} accessibilityIgnoresInvertColors />
            <T k="tag" w="800" color={p.mintInk}>
              {xp ? `PRACTICAL DONE · +${xp} XP` : 'PRACTICAL DONE'}
            </T>
            <T k="h2" center color={p.mintInk}>
              {sp.done.title}
            </T>
            <T k="b" center color={p.mintInk}>
              {sp.done.body}
            </T>
            <Btn
              label="Go through it again"
              tone="soft"
              onPress={() => {
                setFinished(false);
                setStep(0);
                setAnswers({});
              }}
            />
          </View>
        )}

        <Col gap={8}>
          <EngineHeading>The Whole Method</EngineHeading>
          {sp.steps.map((x, i) => {
            const done = finished || right(i);
            const cur = !finished && i === step;
            return (
              <Pressable
                key={x.title}
                accessibilityRole="button"
                accessibilityLabel={`Step ${i + 1}: ${x.title}${done ? ', done' : ''}`}
                onPress={() => {
                  haptic.select();
                  setFinished(false);
                  setStep(i);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 2, borderColor: cur ? K.blue : 'transparent', backgroundColor: cur ? p.tint : p.card }}
              >
                <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? K.mint : cur ? K.blue : p.line }}>
                  <T k="sm" w="900" color={done || cur ? '#FFFFFF' : p.sub}>
                    {done ? '✓' : String(i + 1)}
                  </T>
                </View>
                <T k="b" w="800" style={{ flex: 1 }}>
                  {x.title}
                </T>
              </Pressable>
            );
          })}
        </Col>
      </Col>
    </ToolScreen>
  );
}

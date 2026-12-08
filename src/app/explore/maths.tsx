import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChipRow, ExploreScreen } from '@/components/edu/parts';
import { Btn, Chip, Col, Field, KCard, LinkBtn, Note, Row, Sect, Seg, T, K, kp } from '@/components/kit';
import { algebra, calculate, pretty, solvePair, type AlgebraResult, type AlgebraTask, type Angle, type CalcResult } from '@/edu/maths';

type Tab = 'calc' | 'algebra' | 'pair';

const CALC_EXAMPLES: { label: string; input: string }[] = [
  { label: 'Fractions', input: '3/4 + 5/6' },
  { label: 'Percentage', input: '15% of 200' },
  { label: 'Power', input: '2^10' },
  { label: 'Square root', input: 'sqrt(144)' },
  { label: 'Cube root', input: 'root(27, 3)' },
  { label: 'Sine', input: 'sin(30)' },
  { label: 'Log base 10', input: 'log(1000)' },
  { label: 'Natural log', input: 'ln(e^2)' },
];
const ALGEBRA_EXAMPLES: Record<AlgebraTask, string[]> = {
  solve: ['x^2 - 5x + 6 = 0', '2x + 7 = 15', 'x^3 - 6x^2 + 11x - 6 = 0'],
  expand: ['(x + 1)^3', '(2x - 3)(x + 4)'],
  factor: ['x^2 - 5x + 6', 'x^2 - 9'],
  simplify: ['(x^2 - 1)/(x - 1)', '2x + 3x - x'],
};
const KEYS = ['(', ')', '^', '/', '*', '+', '-', '%', 'sqrt(', 'pi'];

function Answer({ title, children, problem }: { title: string; children?: React.ReactNode; problem?: string }) {
  const p = kp();
  return (
    <KCard flat bg={problem ? undefined : p.tint} style={{ gap: 6 }}>
      <View accessible accessibilityLiveRegion="polite" style={{ gap: 6 }}>
        <T k="tag" color={problem ? K.rose : p.onTint}>
          {problem ? 'Check your working' : title}
        </T>
        {problem ? <T k="b">{problem}</T> : children}
      </View>
    </KCard>
  );
}

/** Mathematics Lab: a calculator that understands fractions, percentages, powers, roots, trig and logs, and an algebra solver. All worked out on the phone. */
export default function MathsScreen() {
  const router = useRouter();
  const p = kp();
  const [tab, setTab] = useState<Tab>('calc');

  const [calcText, setCalcText] = useState('');
  const [angle, setAngle] = useState<Angle>('deg');
  const [calcResult, setCalcResult] = useState<CalcResult | null>(null);
  const runCalc = (input = calcText, unit = angle) => setCalcResult(input.trim() ? calculate(input, unit) : null);

  const [task, setTask] = useState<AlgebraTask>('solve');
  const [algText, setAlgText] = useState('');
  const [algResult, setAlgResult] = useState<AlgebraResult | null>(null);
  const runAlgebra = (input = algText, what = task) => setAlgResult(input.trim() ? algebra(what, input) : null);

  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [pairResult, setPairResult] = useState<AlgebraResult | null>(null);

  return (
    <ExploreScreen title="Mathematics Lab">
      <Seg
        value={tab}
        onChange={(key) => setTab(key as Tab)}
        items={[
          { key: 'calc', label: 'Calculate' },
          { key: 'algebra', label: 'Algebra' },
          { key: 'pair', label: 'Two unknowns' },
        ]}
      />

      {tab === 'calc' ? (
        <>
          <Field value={calcText} onChangeText={(v) => { setCalcText(v); setCalcResult(null); }} placeholder="Type a sum, e.g. 3/4 + 5/6" autoCorrect={false} autoCapitalize="none" returnKeyType="done" onSubmitEditing={() => runCalc()} accessibilityLabel="Your sum" />
          <ChipRow label="Quick keys" value={'' as string} onChange={(key) => { setCalcText((t) => t + key); setCalcResult(null); }} items={KEYS.map((key) => ({ key, label: key === '*' ? '×' : key === '/' ? '÷' : key === 'sqrt(' ? '√(' : key === 'pi' ? 'π' : key }))} />
          <Row gap={10}>
            <Seg
              style={{ flex: 1 }}
              accessibilityLabel="Angles in"
              value={angle}
              onChange={(key) => { setAngle(key as Angle); if (calcResult) runCalc(calcText, key as Angle); }}
              items={[
                { key: 'deg', label: 'Degrees' },
                { key: 'rad', label: 'Radians' },
              ]}
            />
            <Btn sm label="Work it out" icon="calculate" onPress={() => runCalc()} disabled={!calcText.trim()} />
          </Row>
          {calcResult ? (
            calcResult.ok ? (
              <Answer title="Answer">
                <T k="big" selectable>
                  {calcResult.value}
                </T>
                {calcResult.fraction ? (
                  <T k="b" color={p.sub} selectable>
                    As a fraction: {calcResult.fraction}
                    {calcResult.mixed ? `  (${calcResult.mixed})` : ''}
                  </T>
                ) : null}
              </Answer>
            ) : (
              <Answer title="" problem={calcResult.message} />
            )
          ) : null}
          <Col gap={8}>
            <Sect title="Examples" />
            <Row gap={8} wrap>
              {CALC_EXAMPLES.map((example) => (
                <Chip key={example.label} label={`${example.label}: ${example.input}`} onPress={() => { setCalcText(example.input); runCalc(example.input); }} />
              ))}
            </Row>
          </Col>
          <LinkBtn label="Open the scientific calculator" trailingIcon="arrow_forward" onPress={() => router.push('/study-tools/calculator')} />
        </>
      ) : null}

      {tab === 'algebra' ? (
        <>
          <ChipRow
            label="What to do"
            value={task}
            onChange={(key) => { setTask(key); setAlgResult(null); }}
            items={[
              { key: 'solve', label: 'Solve' },
              { key: 'expand', label: 'Expand' },
              { key: 'factor', label: 'Factorise' },
              { key: 'simplify', label: 'Simplify' },
            ]}
          />
          <Field value={algText} onChangeText={(v) => { setAlgText(v); setAlgResult(null); }} placeholder={task === 'solve' ? 'An equation, e.g. x^2 - 5x + 6 = 0' : 'An expression, e.g. (x + 1)^3'} autoCorrect={false} autoCapitalize="none" returnKeyType="done" onSubmitEditing={() => runAlgebra()} accessibilityLabel={task === 'solve' ? 'Your equation' : 'Your expression'} />
          <Btn label={task === 'solve' ? 'Solve' : task === 'expand' ? 'Expand' : task === 'factor' ? 'Factorise' : 'Simplify'} icon="function" onPress={() => runAlgebra()} disabled={!algText.trim()} />
          {algResult ? (
            algResult.ok ? (
              <Answer title={task === 'solve' ? 'Solution' : 'Result'}>
                <T k="sm" color={p.sub}>
                  {pretty(algText)}
                </T>
                {algResult.lines.map((line) => (
                  <T key={line} k="h2" selectable>
                    {line}
                  </T>
                ))}
                {algResult.note ? (
                  <T k="sm" color={p.sub}>
                    {algResult.note}
                  </T>
                ) : null}
              </Answer>
            ) : (
              <Answer title="" problem={algResult.message} />
            )
          ) : null}
          <Col gap={8}>
            <Sect title="Examples" />
            <Row gap={8} wrap>
              {ALGEBRA_EXAMPLES[task].map((example) => (
                <Chip key={example} label={pretty(example)} onPress={() => { setAlgText(example); runAlgebra(example); }} />
              ))}
            </Row>
          </Col>
        </>
      ) : null}

      {tab === 'pair' ? (
        <>
          <T k="b" color={p.sub}>
            Two equations with x and y (simultaneous equations).
          </T>
          <Field value={first} onChangeText={(v) => { setFirst(v); setPairResult(null); }} placeholder="First equation, e.g. x + y = 5" autoCorrect={false} autoCapitalize="none" accessibilityLabel="First equation" />
          <Field value={second} onChangeText={(v) => { setSecond(v); setPairResult(null); }} placeholder="Second equation, e.g. x - y = 1" autoCorrect={false} autoCapitalize="none" accessibilityLabel="Second equation" />
          <Row gap={10}>
            <Btn flex label="Solve both" icon="function" disabled={!first.trim() || !second.trim()} onPress={() => setPairResult(solvePair(first, second))} />
            <Btn tone="soft" label="Example" onPress={() => { setFirst('2x + 3y = 12'); setSecond('x - y = 1'); setPairResult(solvePair('2x + 3y = 12', 'x - y = 1')); }} />
          </Row>
          {pairResult ? (
            pairResult.ok ? (
              <Answer title="Solution">
                {pairResult.lines.map((line) => (
                  <T key={line} k="h2" selectable>
                    {line}
                  </T>
                ))}
                {pairResult.note ? (
                  <T k="sm" color={p.sub}>
                    {pairResult.note}
                  </T>
                ) : null}
              </Answer>
            ) : (
              <Answer title="" problem={pairResult.message} />
            )
          ) : null}
        </>
      ) : null}

      <Note icon="mobile">Worked out on your phone with Math.js and Nerdamer (open-source libraries). It works without internet. Always show your own working in an exam.</Note>
    </ExploreScreen>
  );
}

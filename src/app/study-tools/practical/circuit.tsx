import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Btn, Col, Field, Row, T, kp } from '@/components/kit';
import { APPARATUS_BG } from '@/components/lab/Apparatus';
import { ApparatusStrip, OllieCard } from '@/components/lab/parts';
import { Bench3D } from '@/components/lab3d/Bench3D';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { circuitVerdict, markCircuit, newCircuit, NEXT_METER, VERDICT_TEXT, type CircuitMarks, type Meter } from '@/lab/circuit';
import { awardLabXp, usePracticalStore } from '@/lab/store';

const W = 356;
const H = 300;
const INK = '#1B1B2F';
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

const meterName = (m: Meter) => (m === 'A' ? 'ammeter' : m === 'V' ? 'voltmeter' : 'empty');

/** One tappable spot in the circuit: empty (dashed), an ammeter (blue) or a voltmeter (gold). */
function Spot({ value, x, y, label, onPress, disabled }: { value: Meter; x: number; y: number; label: string; onPress: () => void; disabled?: boolean }) {
  const filled = value !== '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${meterName(value)}. Tap to change`}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      hitSlop={6}
      style={{ position: 'absolute', left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(44 / W) * 100}%`, aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderStyle: filled ? 'solid' : 'dashed', borderColor: value === 'A' ? '#3D5AFE' : value === 'V' ? '#DDA312' : '#9AA6D6', backgroundColor: value === 'A' ? '#EEF0FF' : value === 'V' ? '#FFF1C9' : '#FFFFFF' }}
    >
      <T k="h3" w="900" color={filled ? INK : '#5C5F77'} maxFontSizeMultiplier={1}>
        {value || '+'}
      </T>
    </Pressable>
  );
}

/**
 * The circuit builder (canvas board "Circuit"): place an ammeter and a voltmeter to measure the resistance of R, switch on,
 * then work out R from the meter readings.
 */
export default function CircuitBuilder() {
  const [grab, setGrab] = useState(false);
  useToolUsed('practical');
  const p = kp();
  const [setup, setSetup] = useState(newCircuit);
  const [across, setAcross] = useState<Meter>('');
  const [loop, setLoop] = useState<Meter>('');
  const [checked, setChecked] = useState(false);
  const [firstTry, setFirstTry] = useState<{ ammeter: boolean; voltmeter: boolean } | null>(null);
  const [rText, setRText] = useState('');
  const [marks, setMarks] = useState<CircuitMarks | null>(null);
  const [xp, setXp] = useState(0);
  const addEntry = usePracticalStore((s) => s.addEntry);
  const recordSkill = usePracticalStore((s) => s.recordSkill);

  const verdict = circuitVerdict(across, loop);
  const ok = checked && verdict === 'ok';

  const check = () => {
    setChecked(true);
    if (!firstTry) setFirstTry({ ammeter: loop === 'A', voltmeter: across === 'V' });
    playEvent(verdict === 'ok' ? 'answer.right' : 'answer.wrong');
  };
  const submitR = () => {
    if (!firstTry || marks) return;
    const m = markCircuit(setup, firstTry, rText);
    setMarks(m);
    recordSkill('tables', m.valueOk && m.figuresOk);
    const given = awardLabXp(m.total * 3);
    setXp(given);
    playEvent(m.total === m.max ? 'result.perfect' : m.total >= 2 ? 'result.pass' : 'result.low');
    addEntry({
      kind: 'circuit',
      title: 'Resistance of a resistor',
      subject: 'physics',
      score: m.total,
      max: m.max,
      summary: `R = ${(setup.voltage / setup.current).toPrecision(2)} Ω`,
      details: [`Current: ${setup.current.toFixed(2)} A`, `Voltage across R: ${setup.voltage.toFixed(2)} V`, `Your answer: R = ${rText.trim() || '?'} Ω`, `R = V ÷ I = ${(setup.voltage / setup.current).toPrecision(2)} Ω`],
    });
  };
  const clear = () => {
    setSetup(newCircuit());
    setAcross('');
    setLoop('');
    setChecked(false);
    setFirstTry(null);
    setRText('');
    setMarks(null);
    setXp(0);
  };

  const fb = !checked ? { tone: 'info' as const, title: 'Where does each meter go?', body: 'The top spot is across R. The side spot is in the main loop.' } : { tone: ok ? ('ok' as const) : ('bad' as const), ...VERDICT_TEXT[verdict] };

  return (
    <ToolScreen scrollEnabled={!grab}
      title="Circuit builder"
      subtitle="Measure the resistance of R"
      fallback="/study-tools/practical"
      footer={
        <Row gap={8} style={{ paddingHorizontal: 16 }}>
          <Btn label="Clear" tone="ghost" onPress={clear} style={{ width: 110 }} />
          {ok ? <Btn label={marks ? 'New circuit' : 'Check R'} onPress={marks ? clear : submitR} disabled={!marks && rText.trim() === ''} flex /> : <Btn label="Switch on and check" onPress={check} flex />}
        </Row>
      }
    >
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Bench3D practicalId="o-ohm" height={240} companion onGrab={setGrab} />
        <ApparatusStrip items={[{ picture: 'cells', label: 'Two 1.5 V cells' }, { picture: 'resistor', label: 'Resistor R' }, { picture: 'ammeter', label: 'Ammeter', dial: 'A' }, { picture: 'ammeter', label: 'Voltmeter', dial: 'V' }]} />
        <T k="b" w="800" lh={21}>
          Tap each empty spot to place an ammeter (A) or a voltmeter (V).
        </T>
        <View style={{ borderRadius: 22, backgroundColor: APPARATUS_BG, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 5px 0 0 ${p.line}` }}>
          <View style={{ width: '100%', aspectRatio: W / H }}>
            <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
              <G stroke={INK} strokeWidth={3} fill="none" strokeLinecap="round">
                <Path d="M40 90 L140 90" />
                <Path d="M220 90 L316 90 L316 168" />
                <Path d="M316 212 L316 270 L40 270 L40 200" />
                <Path d="M40 160 L40 90" />
                <Path d="M120 90 L120 40 L156 40" />
                <Path d="M200 40 L240 40 L240 90" />
              </G>
              <Rect x={140} y={78} width={80} height={24} rx={3} fill="#FFFFFF" stroke={INK} strokeWidth={3} />
              <SvgText x={174} y={96} fontSize={15} fontWeight="900" fill={INK} fontFamily="Nunito Sans">
                R
              </SvgText>
              <Line x1={22} y1={162} x2={58} y2={162} stroke={INK} strokeWidth={3} />
              <Line x1={30} y1={174} x2={50} y2={174} stroke={INK} strokeWidth={6} />
              <Line x1={22} y1={186} x2={58} y2={186} stroke={INK} strokeWidth={3} />
              <Line x1={30} y1={198} x2={50} y2={198} stroke={INK} strokeWidth={6} />
              <SvgText x={62} y={186} fontSize={12} fontWeight="800" fill="#5C5F77" fontFamily="Nunito Sans">
                3.0 V
              </SvgText>
              <Circle cx={40} cy={90} r={4} fill={INK} />
              <Circle cx={120} cy={90} r={4} fill={INK} />
              <Circle cx={240} cy={90} r={4} fill={INK} />
            </Svg>
            <Spot value={across} x={156} y={18} label="Spot across R" onPress={() => {
                setAcross(NEXT_METER[across]);
                setChecked(false);
              }} disabled={!!marks || ok} />
            <Spot value={loop} x={294} y={168} label="Spot in the main loop" onPress={() => {
                setLoop(NEXT_METER[loop]);
                setChecked(false);
              }} disabled={!!marks || ok} />
            {ok ? (
              <View style={{ position: 'absolute', left: `${(90 / W) * 100}%`, top: `${(146 / H) * 100}%`, gap: 6 }} accessible accessibilityLabel={`Ammeter reads ${setup.current.toFixed(2)} amps. Voltmeter reads ${setup.voltage.toFixed(2)} volts.`}>
                {[`A: ${setup.current.toFixed(2)} A`, `V: ${setup.voltage.toFixed(2)} V`].map((r) => (
                  <View key={r} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: INK }}>
                    <T k="b" w="700" color="#7CFFB2" style={{ fontFamily: MONO }} maxFontSizeMultiplier={1.1}>
                      {r}
                    </T>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        <OllieCard tone={marks ? (marks.total === marks.max ? 'ok' : 'bad') : fb.tone} title={marks ? `${marks.total}/${marks.max} marks${xp ? ` · +${xp} XP` : ''}` : fb.title} body={marks ? marks.note : fb.body} />

        {ok && !marks ? (
          <View style={{ gap: 8, borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14 }}>
            <T k="tag" w="900" color={p.violetInk}>
              Work out R
            </T>
            <T k="sm" color={p.sub}>
              R = V ÷ I = {setup.voltage.toFixed(2)} ÷ {setup.current.toFixed(2)} =
            </T>
            <Row gap={8}>
              <Field value={rText} onChangeText={setRText} keyboardType="decimal-pad" placeholder="R" maxLength={8} accessibilityLabel="Resistance of R in ohms" style={{ flex: 1, fontSize: 20, fontWeight: '900' }} onSubmitEditing={submitR} returnKeyType="done" />
              <T k="b" w="900" color={p.sub}>
                Ω
              </T>
            </Row>
          </View>
        ) : null}
      </Col>
    </ToolScreen>
  );
}

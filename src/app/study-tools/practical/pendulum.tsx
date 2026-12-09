import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';

import { Btn, Col, Field, K, Row, T, kp } from '@/components/kit';
import { APPARATUS_BG } from '@/components/lab/Apparatus';
import { Pendulum } from '@/components/lab/Instruments';
import { LAB_ASPECT, LAB_PICTURES, STOPWATCH_SCREEN } from '@/components/lab/pictures';
import { Choice, Label, OllieCard, Panel, Tip } from '@/components/lab/parts';
import { Bench3D } from '@/components/lab3d/Bench3D';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { gamePicture } from '@/components/ui/GameIcon';
import { playEvent } from '@/lib/sounds';
import { gradientThroughOrigin, gradientTriangle, LENGTHS, markPendulum, period, rowT, rowT2, SWINGS, type PendulumMarks, type PendulumRow } from '@/lab/pendulum';
import { awardLabXp, usePracticalStore } from '@/lab/store';

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** The graph of T² against l: 300 px = 1.0 m across, 200 px = 4.0 s² up (the design's scale). */
function TSquaredGraph({ rows, gradient }: { rows: PendulumRow[]; gradient: number }) {
  const X = (l: number) => 38 + l * 300;
  const Y = (t2: number) => 214 - (t2 / 4) * 200;
  const tri = gradientTriangle(gradient);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Graph of T squared against length: ${rows.length} points close to a straight line through the origin, with a gradient triangle from 0.1 to 0.9 metres`} style={{ borderRadius: 18, backgroundColor: APPARATUS_BG, borderWidth: 1.5, borderColor: kp().line, overflow: 'hidden' }}>
      <View style={{ width: '100%', aspectRatio: 356 / 250 }}>
      <Svg width="100%" height="100%" viewBox="0 0 356 250">
        {Array.from({ length: 11 }, (_, k) => (
          <Line key={`v${k}`} x1={X(k / 10)} x2={X(k / 10)} y1={14} y2={214} stroke="#EEF0FF" strokeWidth={1} />
        ))}
        {Array.from({ length: 9 }, (_, k) => (
          <Line key={`h${k}`} x1={38} x2={338} y1={Y(k / 2)} y2={Y(k / 2)} stroke="#EEF0FF" strokeWidth={1} />
        ))}
        <Line x1={38} x2={38} y1={14} y2={214} stroke="#1B1B2F" strokeWidth={2} />
        <Line x1={38} x2={338} y1={214} y2={214} stroke="#1B1B2F" strokeWidth={2} />
        {[0, 1, 2, 3, 4].map((v) => (
          <SvgText key={`y${v}`} x={24} y={Y(v) + 4} fontSize={10} fontWeight="800" fill="#5C5F77" fontFamily="Nunito Sans">
            {String(v)}
          </SvgText>
        ))}
        {[0.2, 0.4, 0.6, 0.8, 1.0].map((v) => (
          <SvgText key={`x${v}`} x={X(v) - 8} y={228} fontSize={10} fontWeight="800" fill="#5C5F77" fontFamily="Nunito Sans">
            {v.toFixed(1)}
          </SvgText>
        ))}
        <Line x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(gradient)} stroke={K.blue} strokeWidth={2.5} />
        <Line x1={X(tri.x1)} x2={X(tri.x2)} y1={Y(tri.y1)} y2={Y(tri.y1)} stroke="#FF8F1F" strokeWidth={2} strokeDasharray="6 4" />
        <Line x1={X(tri.x2)} x2={X(tri.x2)} y1={Y(tri.y1)} y2={Y(tri.y2)} stroke="#FF8F1F" strokeWidth={2} strokeDasharray="6 4" />
        {rows.map((r) => (
          <Circle key={r.length} cx={X(r.length)} cy={Y(rowT2(r))} r={5.5} fill={K.rose} />
        ))}
        <SvgText x={X(0.38)} y={Y(tri.y1) + 15} fontSize={11} fontWeight="900" fill="#8F4400" fontFamily="Nunito Sans">
          {`Δl = ${tri.dl.toFixed(2)} m`}
        </SvgText>
        <SvgText x={X(tri.x2) - 96} y={(Y(tri.y1) + Y(tri.y2)) / 2} fontSize={11} fontWeight="900" fill="#8F4400" fontFamily="Nunito Sans">
          {`ΔT² = ${tri.dT2.toFixed(2)} s²`}
        </SvgText>
        <SvgText x={4} y={10} fontSize={11} fontWeight="900" fill="#5C5F77" fontFamily="Nunito Sans">
          T²/s²
        </SvgText>
        <SvgText x={300} y={245} fontSize={11} fontWeight="900" fill="#5C5F77" fontFamily="Nunito Sans">
          l / m
        </SvgText>
      </Svg>
      </View>
    </View>
  );
}

/**
 * The simple pendulum (canvas board "Graph"): time 20 swings at four lengths with a stopwatch, then plot T² against l and
 * find g from the gradient. The pendulum swings at its true period, so the scatter comes from the student's own timing.
 */
export default function PendulumScreen() {
  const [grab, setGrab] = useState(false);
  useToolUsed('practical');
  const p = kp();
  const [rows, setRows] = useState<PendulumRow[]>([]);
  const [length, setLength] = useState(LENGTHS[0]);
  const [startAt, setStartAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [gradText, setGradText] = useState('');
  const [gText, setGText] = useState('');
  const [marks, setMarks] = useState<PendulumMarks | null>(null);
  const [xp, setXp] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const addEntry = usePracticalStore((s) => s.addEntry);
  const recordSkill = usePracticalStore((s) => s.recordSkill);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const swingT = period(length);
  const timing = startAt !== null;
  const elapsed = timing ? Math.max(0, (now - startAt) / 1000) : 0;
  const counted = Math.floor(elapsed / swingT + 1e-9);
  const done = rows.length === LENGTHS.length;
  const timedThis = rows.some((r) => r.length === length);

  const start = () => {
    const t = Date.now();
    setStartAt(t);
    setNow(t);
    playEvent('timer.start');
    timer.current = setInterval(() => setNow(Date.now()), 50);
  };
  const stop = () => {
    if (startAt === null) return;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    const end = Date.now();
    const secs = Math.round(((end - startAt) / 1000) * 10) / 10;
    const n = Math.floor((end - startAt) / 1000 / swingT + 1e-9);
    setStartAt(null);
    playEvent('timer.stop');
    const next = [...rows.filter((r) => r.length !== length), { length, time: secs, counted: n }].sort((a, b) => a.length - b.length);
    setRows(next);
    const left = LENGTHS.find((l) => !next.some((r) => r.length === l));
    if (left !== undefined) setLength(left);
  };
  const handIn = () => {
    const m = markPendulum(rows, gradText, gText);
    setMarks(m);
    recordSkill('graphs', m.notes[1].ok && m.notes[2].ok);
    const given = awardLabXp(m.total * 4);
    setXp(given);
    playEvent(m.total === m.max ? 'result.perfect' : m.total >= 3 ? 'result.pass' : 'result.low');
    addEntry({
      kind: 'pendulum',
      title: 'Simple pendulum',
      subject: 'physics',
      score: m.total,
      max: m.max,
      summary: `g = ${gText.trim() || m.g.toFixed(2)} m s⁻²`,
      details: [...rows.map((r) => `l = ${r.length.toFixed(2)} m: 20T = ${r.time.toFixed(1)} s, T = ${rowT(r).toFixed(3)} s, T² = ${rowT2(r).toFixed(3)} s²`), `Gradient: ${gradText.trim() || '?'} s² m⁻¹`, `g = ${gText.trim() || '?'} m s⁻²`],
    });
  };
  const restart = () => {
    setRows([]);
    setLength(LENGTHS[0]);
    setGradText('');
    setGText('');
    setMarks(null);
    setXp(0);
  };

  const gradient = gradientThroughOrigin(rows);
  const clock = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${(elapsed % 60).toFixed(1).padStart(4, '0')}`;

  let footer;
  if (marks) footer = <Btn label="New readings" tone="ghost" onPress={restart} />;
  else if (done) footer = <Btn label="Hand in to Ollie" onPress={handIn} disabled={!gradText.trim() || !gText.trim()} />;
  else if (timing) footer = <Btn label={`Stop at ${SWINGS} swings`} tone="mint" onPress={stop} />;
  else footer = <Btn label={timedThis ? `Time ${length.toFixed(2)} m again` : `Start timing ${length.toFixed(2)} m`} onPress={start} />;

  return (
    <ToolScreen scrollEnabled={!grab} title="Simple pendulum" subtitle="Plot T² against l · find g" fallback="/study-tools/practical" footer={<View style={{ paddingHorizontal: 16 }}>{footer}</View>}>
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Bench3D practicalId="o-pendulum" height={240} companion onGrab={setGrab} drive={[{ key: 'pendulum', id: length, cmd: { type: 'range', index: 0, value: Math.round(length * 100) }, initial: true }, { key: 'pendulum', id: startAt ?? 0, cmd: { type: 'press', label: 'Release' } }]} />
        {!done ? (
          <>
            <Panel>
              {/* The bench runs under the whole panel, not just the stand. */}
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(16 / 260) * 100}%`, backgroundColor: '#E4DBCC' }} />
              <Row style={{ alignItems: 'center' }}>
                <View style={{ width: '55%' }}>
                  <Pendulum length={length} periodS={swingT} swinging={timing} accessibilityLabel={`A pendulum ${length.toFixed(2)} metres long${timing ? ', swinging' : ', at rest'}`} />
                </View>
                <Col gap={4} f1 style={{ paddingRight: 12, alignItems: 'center' }}>
                  {/* The real stopwatch picture, with the time drawn on its blank screen. */}
                  <View style={{ width: '64%', aspectRatio: LAB_ASPECT.stopwatch }} accessible accessibilityRole="timer" accessibilityLabel={`Stopwatch ${elapsed.toFixed(1)} seconds`}>
                    <Image source={LAB_PICTURES.stopwatch} contentFit="contain" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} accessibilityIgnoresInvertColors />
                    <View style={{ position: 'absolute', left: `${STOPWATCH_SCREEN.left * 100}%`, right: `${(1 - STOPWATCH_SCREEN.right) * 100}%`, top: `${STOPWATCH_SCREEN.top * 100}%`, bottom: `${(1 - STOPWATCH_SCREEN.bottom) * 100}%`, alignItems: 'center', justifyContent: 'center' }}>
                      <T k="b" w="700" size={12} color="#1F2A1F" style={{ fontFamily: MONO }} maxFontSizeMultiplier={1} adjustsFontSizeToFit numberOfLines={1}>
                        {clock}
                      </T>
                    </View>
                  </View>
                  <T k="tag" w="900" color={p.sub}>
                    Swings counted
                  </T>
                  <T k="h1" w="900" color={K.blueEdge} accessibilityLiveRegion="polite">
                    {String(counted)}
                  </T>
                </Col>
              </Row>
            </Panel>
            <Col gap={6}>
              <Label>Length of the pendulum</Label>
              <Row gap={6}>
                {LENGTHS.map((l) => {
                  const has = rows.some((r) => r.length === l);
                  return <Choice key={l} label={`${l.toFixed(2)} m`} size={14} height={44} center style={{ flex: 1, paddingHorizontal: 4 }} state={l === length ? 'chosen' : has ? 'right' : 'idle'} onPress={() => setLength(l)} disabled={timing} accessibilityLabel={`${l.toFixed(2)} metres${has ? ', timed' : ''}`} />;
                })}
              </Row>
            </Col>
            <Tip>Start the clock as the bob passes the middle, and stop it on the 20th swing. Timing 20 swings and dividing by 20 makes T far more precise than timing one swing.</Tip>
          </>
        ) : null}

        {rows.length > 0 ? (
          <View style={{ borderRadius: 18, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', backgroundColor: p.bg }}>
              {['l / m', '20T / s', 'T / s', 'T² / s²'].map((h) => (
                <T key={h} k="lbl" w="900" color={p.sub} style={{ flex: 1, padding: 8 }}>
                  {h}
                </T>
              ))}
            </View>
            {rows.map((r) => (
              <View key={r.length} style={{ flexDirection: 'row', borderTopWidth: 1.5, borderColor: p.line }}>
                {[r.length.toFixed(2), r.time.toFixed(1), rowT(r).toFixed(3), rowT2(r).toFixed(3)].map((v, i) => (
                  <T key={i} k="sm" w="800" style={{ flex: 1, paddingVertical: 6, paddingHorizontal: 8 }}>
                    {v}
                  </T>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        {done ? (
          <>
            <TSquaredGraph rows={rows} gradient={gradient} />
            {marks ? null : (
              <View style={{ borderRadius: 18, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, gap: 12 }}>
                <Col gap={6}>
                  <Label color={p.violetInk}>Gradient = ΔT² ÷ Δl</Label>
                  <Row gap={8}>
                    <Field value={gradText} onChangeText={setGradText} keyboardType="decimal-pad" placeholder="gradient" maxLength={10} accessibilityLabel="Gradient in seconds squared per metre" style={{ flex: 1, fontSize: 20, fontWeight: '900' }} />
                    <T k="b" w="900" color={p.sub}>
                      s² m⁻¹
                    </T>
                  </Row>
                </Col>
                <Col gap={6}>
                  <Label color={p.violetInk}>g = 4π² ÷ gradient</Label>
                  <Row gap={8}>
                    <Field value={gText} onChangeText={setGText} keyboardType="decimal-pad" placeholder="g" maxLength={10} accessibilityLabel="g in metres per second squared" style={{ flex: 1, fontSize: 20, fontWeight: '900' }} />
                    <T k="b" w="900" color={p.sub}>
                      m s⁻²
                    </T>
                  </Row>
                </Col>
              </View>
            )}
          </>
        ) : null}

        {marks ? (
          <>
            <OllieCard tone={marks.total >= 4 ? 'ok' : 'bad'} title={`${marks.total}/${marks.max} marks${xp ? ` · +${xp} XP` : ''}`} body="Saved in your practical notebook." />
            <Col gap={6}>
              {marks.notes.map((n) => (
                <Row key={n.text} gap={8} top>
                  <Image source={gamePicture(n.ok ? 'check_circle' : 'cancel')} contentFit="contain" style={{ width: 20, height: 20, marginTop: 1 }} accessibilityLabel={n.ok ? 'Right' : 'Wrong'} />
                  <T k="sm" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
                    {n.text}
                  </T>
                </Row>
              ))}
            </Col>
          </>
        ) : null}
      </Col>
    </ToolScreen>
  );
}

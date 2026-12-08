import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Field, K, Ring, Row, T, kp } from '@/components/kit';
import { ApparatusStrip, Panel } from '@/components/lab/parts';
import { LAB_ASPECT, LAB_PICTURES } from '@/components/lab/pictures';
import { GlassBlock, MicrometerScale, VernierScale } from '@/components/lab/Instruments';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { gamePicture } from '@/components/ui/GameIcon';
import { playEvent } from '@/lib/sounds';
import { markStation, newStations, STATION_SECONDS, STATIONS_MAX, type Station, type StationMark } from '@/lab/stations';
import { awardLabXp, usePracticalStore } from '@/lab/store';

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The instrument as it looks on the bench, above the close-up of its scale. */
function Instrument({ picture, label }: { picture: 'vernier' | 'micrometer'; label: string }) {
  return (
    <View style={{ paddingTop: 12, paddingHorizontal: 16, gap: 4, alignItems: 'center' }}>
      <Image source={LAB_PICTURES[picture]} contentFit="contain" style={{ width: '100%', aspectRatio: LAB_ASPECT[picture], maxHeight: 110 }} accessibilityIgnoresInvertColors />
      <T k="tag" w="800" color="#5C5F77">
        {`${label} · close-up of the scale below`}
      </T>
    </View>
  );
}

/** The apparatus for one station. */
function Apparatus({ s }: { s: Station }) {
  switch (s.id) {
    case 'vernier':
      return (
        <View>
          <Instrument picture="vernier" label="Vernier calipers" />
          <VernierScale reading={s.data.reading} accessibilityLabel="Vernier calipers: the main scale in centimetres above, the vernier scale with ten divisions below" />
        </View>
      );
    case 'micrometer':
      return (
        <View>
          <Instrument picture="micrometer" label="Micrometer screw gauge" />
          <MicrometerScale reading={s.data.reading} accessibilityLabel="Micrometer screw gauge: the sleeve scale in millimetres and the thimble scale in hundredths of a millimetre" />
        </View>
      );
    case 'refraction':
      return <GlassBlock i={s.data.i} r={s.data.r} accessibilityLabel={`A ray enters a glass block. Angle of incidence ${s.data.i} degrees, angle of refraction ${s.data.r} degrees`} />;
    case 'resistor':
      return (
        <View style={{ padding: 16, gap: 12, alignItems: 'center' }} accessible accessibilityLabel={`Ammeter reads ${s.data.current.toFixed(2)} amps. Voltmeter across R reads ${s.data.voltage.toFixed(2)} volts.`}>
          <View style={{ alignSelf: 'stretch' }}>
            <ApparatusStrip title="At this station" items={[{ picture: 'cells', label: 'Cells' }, { picture: 'resistor', label: 'Resistor R' }, { picture: 'ammeter', label: 'Ammeter', dial: 'A' }, { picture: 'ammeter', label: 'Voltmeter', dial: 'V' }]} />
          </View>
          {[`A: ${s.data.current.toFixed(2)} A`, `V: ${s.data.voltage.toFixed(2)} V`].map((r) => (
            <View key={r} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#1B1B2F' }}>
              <T k="h3" w="700" color="#7CFFB2" style={{ fontFamily: 'Menlo' }} maxFontSizeMultiplier={1.1}>
                {r}
              </T>
            </View>
          ))}
        </View>
      );
  }
}

/**
 * Practical exam mode (canvas board "Stations"): four timed stations under exam rules, no hints until hand-in, each moving
 * on by itself when its time is up. Then Ollie marks every station and opens the main experiment.
 */
export default function Stations() {
  useToolUsed('practical');
  const p = kp();
  const router = useRouter();
  const [stations, setStations] = useState(newStations);
  const [at, setAt] = useState(-1);
  const [answers, setAnswers] = useState<string[]>(['', '', '', '']);
  const [stationStart, setStationStart] = useState(0);
  const [now, setNow] = useState(0);
  const [marks, setMarks] = useState<StationMark[] | null>(null);
  const [xp, setXp] = useState(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const addEntry = usePracticalStore((s) => s.addEntry);
  const recordSkill = usePracticalStore((s) => s.recordSkill);

  const startRef = useRef(0);
  const running = at >= 0 && at < stations.length && !marks;
  const next = () => {
    playEvent('timer.phase');
    const t = Date.now();
    startRef.current = t;
    setStationStart(t);
    setNow(t);
    setAt((a) => a + 1);
  };
  useEffect(() => {
    if (!running) return;
    tick.current = setInterval(() => {
      const t = Date.now();
      setNow(t);
      // A station moves on by itself when its time is up, as in the exam.
      if (t - startRef.current >= STATION_SECONDS * 1000) {
        startRef.current = t;
        setStationStart(t);
        setAt((a) => a + 1);
        playEvent('timer.phase');
      }
    }, 250);
    return () => {
      if (tick.current) clearInterval(tick.current);
    };
  }, [running]);

  const left = running ? Math.max(0, STATION_SECONDS - (now - stationStart) / 1000) : STATION_SECONDS;

  const handIn = () => {
    const m = stations.map((s, i) => markStation(s, answers[i]));
    setMarks(m);
    const total = m.reduce((a, x) => a + (x.value ? 1 : 0) + (x.precise ? 1 : 0), 0);
    recordSkill('reading', m[0].value && m[1].value);
    setXp(awardLabXp(total * 3));
    playEvent(total === STATIONS_MAX ? 'result.perfect' : total >= 5 ? 'result.pass' : 'result.low');
    addEntry({ kind: 'stations', title: 'Physics practical stations', subject: 'physics', score: total, max: STATIONS_MAX, summary: '4 timed stations', details: stations.map((s, i) => `${s.title}: you wrote ${answers[i].trim() || 'nothing'}${s.unit ? ` ${s.unit}` : ''}. ${m[i].note}`) });
  };
  const restart = () => {
    setStations(newStations());
    setAnswers(['', '', '', '']);
    setMarks(null);
    setXp(0);
    setAt(-1);
  };

  const total = marks ? marks.reduce((a, x) => a + (x.value ? 1 : 0) + (x.precise ? 1 : 0), 0) : 0;
  const done = at >= stations.length;
  const s = running ? stations[at] : null;

  let footer;
  if (marks) footer = <Btn label="New stations" tone="ghost" onPress={restart} />;
  else if (at < 0) footer = <Btn label="Start the exam" onPress={next} />;
  else if (done) footer = <Btn label="Hand in to Ollie" onPress={handIn} />;
  else footer = <Btn label={at === stations.length - 1 ? 'Finish the stations' : 'Next station'} onPress={next} />;

  return (
    <ToolScreen title="Practical exam mode" subtitle="A Level Physics · Paper 3" fallback="/study-tools/practical" footer={<View style={{ paddingHorizontal: 16 }}>{footer}</View>}>
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        {s ? (
          <>
            <View style={{ borderRadius: 22, backgroundColor: p.hero, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16, boxShadow: `0 5px 0 0 ${p.heroEdge}` }}>
              <Ring size="md" value={(left / STATION_SECONDS) * 100} color={K.gold} track="rgba(255,255,255,0.18)" hole={p.hero} accessibilityLabel={`${mmss(left)} left at this station`}>
                <T k="h3" w="900" color="#FFFFFF" maxFontSizeMultiplier={1}>
                  {mmss(left)}
                </T>
                <T k="tag" w="800" color={p.heroSub} maxFontSizeMultiplier={1}>
                  Left
                </T>
              </Ring>
              <View style={{ flex: 1 }}>
                <T k="tag" w="900" color={p.heroSub}>
                  {`Station ${at + 1} of ${stations.length}`}
                </T>
                <T k="h3" w="900" color="#FFFFFF" lh={23} style={{ marginTop: 2 }}>
                  {s.task}
                </T>
              </View>
            </View>
            <Panel>
              <Apparatus s={s} />
            </Panel>
            <View style={{ borderRadius: 18, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, gap: 8 }}>
              <T k="sm" color={p.sub}>
                Give your answer {s.precision}.
              </T>
              <Row gap={8}>
                <Field value={answers[at]} onChangeText={(v) => setAnswers((a) => a.map((x, i) => (i === at ? v : x)))} keyboardType="decimal-pad" maxLength={10} placeholder="answer" accessibilityLabel={`Answer for ${s.title}`} style={{ flex: 1, fontSize: 20, fontWeight: '900' }} />
                {s.unit ? (
                  <T k="b" w="900" color={p.sub}>
                    {s.unit}
                  </T>
                ) : null}
              </Row>
            </View>
          </>
        ) : null}

        <Col gap={8}>
          {stations.map((st, i) => {
            const isNow = i === at && running;
            const doneHere = i < at || done;
            const m = marks?.[i];
            return (
              <View key={st.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, backgroundColor: p.card, borderWidth: isNow ? 2 : 1.5, borderColor: isNow ? K.gold : p.line, boxShadow: isNow ? `0 4px 0 0 ${K.goldEdge}` : undefined, opacity: doneHere || isNow || marks ? 1 : 0.75 }}>
                {m ? (
                  <Image source={gamePicture(m.value && m.precise ? 'check_circle' : 'cancel')} contentFit="contain" style={{ width: 28, height: 28 }} accessibilityIgnoresInvertColors />
                ) : doneHere ? (
                  <Image source={gamePicture('check_circle')} contentFit="contain" style={{ width: 28, height: 28 }} accessibilityIgnoresInvertColors />
                ) : isNow ? (
                  <Image source={gamePicture('timer')} contentFit="contain" style={{ width: 28, height: 28 }} accessibilityIgnoresInvertColors />
                ) : (
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: p.track, alignItems: 'center', justifyContent: 'center' }}>
                    <T k="lbl" w="900" color={p.sub}>
                      {String(i + 1)}
                    </T>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <T k="b" w="900">
                    {`${i + 1} · ${st.title}`}
                  </T>
                  <T k="sm" color={isNow ? p.goldInk : p.sub}>
                    {m ? `${(m.value ? 1 : 0) + (m.precise ? 1 : 0)}/2 · ${m.note}` : isNow ? `Now · moves on by itself at ${mmss(STATION_SECONDS)}` : doneHere ? `Done · you wrote ${answers[i].trim() || 'nothing'}` : `${STATION_SECONDS / 60} min`}
                  </T>
                </View>
              </View>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !marks }}
            disabled={!marks}
            onPress={() => router.push('/study-tools/practical/pendulum')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, backgroundColor: p.tint, borderWidth: 1.5, borderStyle: marks ? 'solid' : 'dashed', borderColor: K.blue }}
          >
            <Image source={gamePicture(marks ? 'bolt' : 'lock')} contentFit="contain" style={{ width: 28, height: 28 }} accessibilityIgnoresInvertColors />
            <View style={{ flex: 1 }}>
              <T k="b" w="900">
                Main experiment: simple pendulum
              </T>
              <T k="sm" color={K.blueEdge}>
                {marks ? 'Open now: time the swings and find g' : 'Opens after the stations'}
              </T>
            </View>
          </Pressable>
        </Col>

        {marks ? (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 18, padding: 12, backgroundColor: total >= 6 ? p.mintBg : p.goldBg }}>
            <Image source={total >= 6 ? images.labMarking : images.labOops} contentFit="contain" style={{ width: 52, height: 58 }} accessibilityIgnoresInvertColors />
            <T k="b" w="900" color={total >= 6 ? p.mintInk : p.goldInk} style={{ flex: 1 }}>
              {`${total}/${STATIONS_MAX} marks${xp ? ` · +${xp} XP` : ''}. Saved in your practical notebook.`}
            </T>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 18, padding: 12, backgroundColor: p.goldBg }}>
            <Image source={images.labExaminer} contentFit="contain" style={{ width: 44, height: 48 }} accessibilityIgnoresInvertColors />
            <T k="sm" color={p.sub} style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
              <T k="sm" w="900" color={p.goldInk} style={{ fontSize: 14, lineHeight: 20 }}>
                Exam rules:{' '}
              </T>
              {`no hints until you hand in. Each station has ${STATION_SECONDS / 60} minutes and moves on by itself. Then Ollie marks every station and shows where the marks went.`}
            </T>
          </View>
        )}
      </Col>
    </ToolScreen>
  );
}

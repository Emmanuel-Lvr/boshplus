import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Btn, Col, K, Row, T, kp } from '@/components/kit';
import { haptic } from '@/lib/haptics';
import type { PlotPractical, PlotRow } from '@/lab/plot';

import { GlassBlock } from './Instruments';
import { LAB_ASPECT, LAB_PICTURES } from './pictures';
import { SpringRig } from './SpringRig';

/* The set-ups of the measure-and-plot practicals (canvas "BoshPlus screen redesigns", row "Lab set-ups"): one bench for each
   kind of experiment, drawn so the student sees the thing change as each reading is taken. How a reading is taken depends on
   the bench: a clock that runs until the cross vanishes (or 20 oscillations, or one minute of bubbles), something to move
   until it is right (a sharp image, a level rule), or a plain step. The readings themselves still come from the practical's
   data, so the table, graph and answer stay the same. */

export type RigKind = 'spring' | 'cross' | 'thermo' | 'circuit' | 'lens' | 'glass' | 'oscillate' | 'balance' | 'gas' | 'moments' | 'bench';
export type TakeMode = 'step' | 'timed' | 'adjust';

export interface RigInfo {
  kind: RigKind;
  mode: TakeMode;
  /** For a timed reading: what "done" looks like, said on the button. */
  stopLabel?: string;
  startLabel?: string;
}

const RIGS: Record<string, RigInfo> = {
  'o-hooke': { kind: 'spring', mode: 'step' },
  'o-rate': {
    kind: 'cross',
    mode: 'timed',
    startLabel: 'Add acid: start',
    stopLabel: 'Cross gone: stop',
  },
  'a-order': {
    kind: 'cross',
    mode: 'timed',
    startLabel: 'Mix: start',
    stopLabel: 'Blue-black: stop',
  },
  'o-cooling': { kind: 'thermo', mode: 'step' },
  'o-temp-change': { kind: 'thermo', mode: 'step' },
  'a-hess': { kind: 'thermo', mode: 'step' },
  'o-enzymes': { kind: 'thermo', mode: 'step' },
  'o-ohm': { kind: 'circuit', mode: 'step' },
  'a-internal': { kind: 'circuit', mode: 'step' },
  'a-resistivity': { kind: 'circuit', mode: 'step' },
  'a-capacitor': { kind: 'circuit', mode: 'step' },
  'o-lens': { kind: 'lens', mode: 'adjust' },
  'o-refraction': { kind: 'glass', mode: 'step' },
  'a-mass-spring': {
    kind: 'oscillate',
    mode: 'timed',
    startLabel: 'Let go: start',
    stopLabel: 'Stop at 20',
  },
  'o-osmosis': { kind: 'balance', mode: 'step' },
  'a-water-potential': { kind: 'balance', mode: 'step' },
  'o-density': { kind: 'balance', mode: 'step' },
  'a-photosynthesis': {
    kind: 'gas',
    mode: 'timed',
    startLabel: 'Start counting',
    stopLabel: 'Record',
  },
  'a-catalase': {
    kind: 'gas',
    mode: 'timed',
    startLabel: 'Start collecting',
    stopLabel: 'Record',
  },
  'o-moments': { kind: 'moments', mode: 'adjust' },
};

export const rigFor = (id: string): RigInfo => RIGS[id] ?? { kind: 'bench', mode: 'step' };

/** How long a timed reading really lasts, in the practical's own seconds. */
function timedLength(id: string, r: number): number {
  if (id === 'a-photosynthesis') return 60;
  if (id === 'a-catalase') return 120;
  return r;
}

/** A clock run fast, so a 2-minute reading takes a few seconds on the phone (the screen says it is sped up). */
function useFastClock(running: boolean, length: number) {
  const [t, setT] = useState(0);
  const started = useRef(0);
  useEffect(() => {
    if (!running) return;
    started.current = Date.now();
    const speed = Math.max(1, length / 8);
    const id = setInterval(() => setT(Math.min(length, ((Date.now() - started.current) / 1000) * speed)), 100);
    return () => clearInterval(id);
  }, [running, length]);
  return running ? t : 0;
}

const fmtClock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/* ------------------------------------------------------------------ the bench around each rig */

function Wall({ height, dark, children, label }: { height: number; dark?: boolean; children: React.ReactNode; label: string }) {
  const p = kp();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{
        height,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: dark ? '#23262E' : '#EEF0F4',
        boxShadow: `0 4px 0 0 ${p.line}`,
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 52,
          backgroundColor: '#3A3E46',
          borderTopWidth: 1,
          borderColor: '#8A909C',
        }}
      />
      {children}
    </View>
  );
}

function Stopwatch({ seconds, size = 96, style }: { seconds: number; size?: number; style?: object }) {
  const w = size * LAB_ASPECT.stopwatch;
  return (
    <View style={[{ width: w, height: size }, style]}>
      <Image
        source={LAB_PICTURES.stopwatch}
        contentFit="contain"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: w,
          height: size,
        }}
        accessibilityIgnoresInvertColors
      />
      <View
        style={{
          position: 'absolute',
          left: '20%',
          right: '20%',
          top: '39%',
          height: '20%',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T k="b" w="900" size={Math.round(size * 0.15)} lh={Math.round(size * 0.18)} color="#14142B" style={{ fontVariant: ['tabular-nums'] }}>
          {fmtClock(seconds)}
        </T>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ rate of reaction / iodine clock */

function CrossRig({ id, fade, seconds }: { id: string; fade: number; seconds: number }) {
  const clock = id === 'a-order';
  // Thiosulphate clouds over with pale yellow sulphur; the iodine clock turns blue-black all at once.
  const liquid = clock ? (fade >= 1 ? 'rgba(31,38,96,0.85)' : 'rgba(190,210,235,0.45)') : `rgba(${Math.round(200 + 40 * fade)},${Math.round(215 + 15 * fade)},${Math.round(235 - 120 * fade)},${(0.45 + 0.45 * fade).toFixed(2)})`;
  const cover = clock ? (fade >= 1 ? 1 : 0) : fade;
  return (
    <Wall height={300} label={`Conical flask on a paper cross, with a stopwatch at ${seconds.toFixed(1)} seconds; from above the cross is ${cover >= 1 ? 'gone' : cover > 0.5 ? 'faint' : 'clear'}`}>
      <Svg width="100%" height="100%" viewBox="0 0 358 300" style={{ position: 'absolute' }}>
        <Path d="M40 262 L210 262 L190 238 L60 238 Z" fill="#FFFFFF" />
        <Path d="M100 242 L150 258 M150 242 L100 258" stroke="#14142B" strokeWidth={5} strokeLinecap="round" />
      </Svg>
      <Image
        source={LAB_PICTURES.conicalFlask}
        contentFit="fill"
        style={{
          position: 'absolute',
          left: 70,
          top: 92,
          width: 110,
          height: 163,
        }}
        accessibilityIgnoresInvertColors
      />
      <Svg width={110} height={163} viewBox="0 0 608 900" style={{ position: 'absolute', left: 70, top: 92 }}>
        <Path d="M232 560 L376 560 L548 852 Q552 874 530 878 L78 878 Q56 874 60 852 Z" fill={liquid} />
      </Svg>
      <Stopwatch seconds={seconds} size={110} style={{ position: 'absolute', right: 16, bottom: 46 }} />
      <View
        style={{
          position: 'absolute',
          right: 16,
          top: 14,
          alignItems: 'center',
          gap: 4,
        }}
      >
        <View
          style={{
            width: 104,
            height: 104,
            borderRadius: 52,
            overflow: 'hidden',
            borderWidth: 5,
            borderColor: '#3A3E46',
            backgroundColor: '#FFFFFF',
          }}
        >
          <Svg width="100%" height="100%" viewBox="0 0 100 100">
            <Path d="M24 24 L76 76 M76 24 L24 76" stroke="#14142B" strokeWidth={11} strokeLinecap="round" />
            <Rect x={0} y={0} width={100} height={100} fill={clock ? '#1F2660' : '#EEE296'} opacity={clock ? cover : 0.15 + 0.85 * cover} />
          </Svg>
        </View>
        <T k="tag" w="800" color="#191930" style={{ fontSize: 10 }}>
          LOOKING DOWN
        </T>
      </View>
    </Wall>
  );
}

/* ------------------------------------------------------------------ thermometer bench */

const THERMO_VESSEL: Record<string, 'beaker' | 'cup' | 'bath'> = {
  'o-cooling': 'beaker',
  'o-temp-change': 'cup',
  'a-hess': 'cup',
  'o-enzymes': 'bath',
};

function ThermoRig({ id, temp, lo, hi }: { id: string; temp: number; lo: number; hi: number }) {
  const vessel = THERMO_VESSEL[id] ?? 'beaker';
  const span = Math.max(10, hi - lo);
  const bottom = Math.floor((lo - 2) / 10) * 10;
  const top = bottom + Math.ceil((span + 6) / 10) * 10;
  const Y = (v: number) => 190 - ((v - bottom) / (top - bottom)) * 180;
  const ticks = [] as number[];
  for (let v = bottom; v <= top; v += top - bottom > 40 ? 5 : 2) ticks.push(v);
  return (
    <Wall height={320} label={`${vessel === 'cup' ? 'Polystyrene cup' : vessel === 'bath' ? 'Water bath' : 'Beaker'} with a thermometer reading ${temp.toFixed(1)} degrees`}>
      {vessel === 'bath' ? (
        <Image
          source={LAB_PICTURES.waterBath}
          contentFit="contain"
          style={{
            position: 'absolute',
            left: 12,
            bottom: 40,
            width: 190,
            height: 160,
          }}
          accessibilityIgnoresInvertColors
        />
      ) : vessel === 'cup' ? (
        <View
          style={{
            position: 'absolute',
            left: 50,
            bottom: 46,
            width: 110,
            height: 130,
          }}
        >
          <Svg width="100%" height="100%" viewBox="0 0 110 130">
            <Path d="M6 6 L104 6 L92 126 L18 126 Z" fill="#FAFAF6" stroke="#D9D9D2" strokeWidth={2} />
            <Path d="M10 40 L100 40 L92 120 L18 120 Z" fill="#DCE8F5" opacity={0.6} />
          </Svg>
        </View>
      ) : (
        <>
          <View style={{ position: 'absolute', left: 54, bottom: 52, width: 100, height: 84, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, backgroundColor: 'rgba(140,190,235,0.35)' }} />
          <Image
            source={LAB_PICTURES.beaker}
            contentFit="contain"
            style={{
              position: 'absolute',
              left: 34,
              bottom: 46,
              width: 140,
              height: 160,
            }}
            accessibilityIgnoresInvertColors
          />
        </>
      )}
      <Image
        source={LAB_PICTURES.thermometer}
        contentFit="contain"
        style={{
          position: 'absolute',
          left: 98,
          bottom: 70,
          width: 22,
          height: 220,
          transform: [{ rotate: '8deg' }],
        }}
        accessibilityIgnoresInvertColors
      />
      <View
        style={{
          position: 'absolute',
          right: 14,
          top: 14,
          bottom: 66,
          width: 96,
          borderRadius: 16,
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          paddingTop: 8,
          boxShadow: '0 6px 14px rgba(0,0,0,0.18)',
        }}
      >
        <T k="tag" w="800" color="#444656" style={{ fontSize: 10 }}>
          CLOSE-UP
        </T>
        <Svg width={92} height={210} viewBox="0 0 92 210">
          <Rect x={36} y={4} width={20} height={186} rx={10} fill="#F2F4F8" stroke="#B9C0CC" strokeWidth={1.5} />
          <Circle cx={46} cy={196} r={13} fill="#D92546" />
          <Rect x={42} y={Y(temp)} width={8} height={Math.max(0, 196 - Y(temp))} fill="#D92546" />
          {ticks.map((v) => (
            <Line key={v} x1={v % 10 === 0 ? 30 : 34} x2={56} y1={Y(v)} y2={Y(v)} stroke="#1D2230" strokeWidth={1} />
          ))}
          {ticks
            .filter((v) => v % 10 === 0)
            .map((v) => (
              <SvgText key={`l${v}`} x={62} y={Y(v) + 3} fontSize={10} fontWeight="800" fill="#1D2230">
                {String(v)}
              </SvgText>
            ))}
          <Path d={`M18 ${Y(temp) - 5} L27 ${Y(temp)} L18 ${Y(temp) + 5} Z`} fill={K.blue} />
        </Svg>
      </View>
    </Wall>
  );
}

/* ------------------------------------------------------------------ circuit bench */

function Meter({ letter, value, max, unit, name }: { letter: string; value: number; max: number; unit: string; name: string }) {
  const p = kp();
  const a = Math.PI - (Math.min(value, max) / max) * Math.PI;
  const ticks = Array.from({ length: 11 }, (_, k) => {
    const ang = Math.PI - (k / 10) * Math.PI;
    const r1 = k % 5 === 0 ? 46 : 51;
    return {
      x1: 75 + r1 * Math.cos(ang),
      y1: 84 - r1 * Math.sin(ang),
      x2: 75 + 57 * Math.cos(ang),
      y2: 84 - 57 * Math.sin(ang),
    };
  });
  const labels = [0, max / 2, max].map((v, j) => {
    const ang = Math.PI - (j / 2) * Math.PI;
    return {
      x: 75 + 38 * Math.cos(ang),
      y: 84 - 38 * Math.sin(ang) + 3,
      t: String(Number(v.toPrecision(2))),
    };
  });
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        gap: 2,
        padding: 8,
        borderRadius: 18,
        backgroundColor: p.card,
        boxShadow: `0 4px 0 0 ${p.line}`,
      }}
      accessible
      accessibilityLabel={`${name} reads ${value.toFixed(2)} ${unit}`}
    >
      <Svg width="100%" height={86} viewBox="0 0 150 96">
        <Rect x={2} y={2} width={146} height={92} rx={12} fill="#1D2230" />
        <Path d="M18 80 A60 60 0 0 1 132 80 L132 88 L18 88 Z" fill="#FBF8EC" />
        {ticks.map((tk, i) => (
          <Line key={i} x1={tk.x1} y1={tk.y1} x2={tk.x2} y2={tk.y2} stroke="#1D2230" strokeWidth={1.2} />
        ))}
        {labels.map((l) => (
          <SvgText key={l.t + l.x} x={l.x} y={l.y} fontSize={9} fontWeight="800" fill="#1D2230" textAnchor="middle">
            {l.t}
          </SvgText>
        ))}
        <SvgText x={75} y={72} fontSize={16} fontWeight="900" fill="#1D2230" textAnchor="middle" fontFamily="Georgia">
          {letter}
        </SvgText>
        <Line x1={75} y1={84} x2={75 + 54 * Math.cos(a)} y2={84 - 54 * Math.sin(a)} stroke="#D92546" strokeWidth={2.2} strokeLinecap="round" />
        <Circle cx={75} cy={84} r={4} fill="#1D2230" />
      </Svg>
      <T k="tag" w="800" color={p.sub} style={{ fontSize: 10 }}>
        {name}
      </T>
      <T k="b" w="900" size={17} color={p.primary}>
        {`${value.toFixed(2)} ${unit}`}
      </T>
    </View>
  );
}

const niceMax = (v: number) => {
  const e = 10 ** Math.floor(Math.log10(v));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 3 ? 3 : f <= 5 ? 5 : 10) * e;
};

function CircuitRig({ id, row, rows, practical }: { id: string; row: PlotRow; rows: PlotRow[]; practical: PlotPractical }) {
  const p = kp();
  const wire = id === 'a-resistivity';
  const cap = id === 'a-capacitor';
  // What each meter shows: current and p.d. for Ohm's law and internal resistance; for the wire, the current at 1.50 V across it;
  // the capacitor needs only the voltmeter.
  const amps = id === 'o-ohm' || id === 'a-internal' ? row.x : wire ? 1.5 / row.r : null;
  const volts = id === 'o-ohm' || id === 'a-internal' || cap ? row.r : wire ? 1.5 : null;
  const maxA = niceMax(Math.max(...rows.map((r) => (id === 'o-ohm' || id === 'a-internal' ? r.x : wire ? 1.5 / r.r : 0)), 0.1));
  const maxV = niceMax(Math.max(...rows.map((r) => (wire ? 1.5 : r.r)), 1));
  const clip = wire ? 40 + (row.x / 1) * 260 : 0;
  return (
    <View style={{ gap: 10 }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Circuit diagram: ${wire ? `a resistance wire with the clip at ${row.x} m` : cap ? 'a charged capacitor discharging through a resistor' : 'cells, an ammeter, the resistor and a rheostat, with a voltmeter across the resistor'}`}
        style={{
          borderRadius: 16,
          backgroundColor: p.card,
          padding: 12,
          boxShadow: `0 4px 0 0 ${p.line}`,
        }}
      >
        <Svg width="100%" height={180} viewBox="0 0 358 180">
          <G fill="none" stroke="#1D2230" strokeWidth={2.2} strokeLinejoin="round">
            <Path d="M40 30 L150 30 M210 30 L320 30 L320 150 L40 150 L40 30" />
          </G>
          {cap ? (
            // Discharging: the switch has moved off the supply, so the capacitor drives the current round the resistor alone.
            <G>
              <Line x1={150} y1={30} x2={205} y2={12} stroke="#1D2230" strokeWidth={2.6} strokeLinecap="round" />
              <Circle cx={150} cy={30} r={3.5} fill="#1D2230" />
              <Circle cx={210} cy={30} r={3.5} fill="#FFFFFF" stroke="#1D2230" strokeWidth={2} />
            </G>
          ) : (
            <G>
              <Line x1={150} y1={18} x2={150} y2={42} stroke="#1D2230" strokeWidth={3} />
              <Line x1={160} y1={23} x2={160} y2={37} stroke="#1D2230" strokeWidth={5} />
              <Line x1={190} y1={18} x2={190} y2={42} stroke="#1D2230" strokeWidth={3} />
              <Line x1={200} y1={23} x2={200} y2={37} stroke="#1D2230" strokeWidth={5} />
              <Line x1={160} y1={30} x2={190} y2={30} stroke="#1D2230" strokeWidth={2.2} strokeDasharray="3 3" />
              <Line x1={200} y1={30} x2={210} y2={30} stroke="#1D2230" strokeWidth={2.2} />
            </G>
          )}
          {amps !== null ? (
            <G>
              <Circle cx={40} cy={90} r={15} fill="#FFFFFF" stroke="#1D2230" strokeWidth={2.2} />
              <SvgText x={40} y={96} textAnchor="middle" fontSize={15} fontWeight="900" fill="#1D2230">
                A
              </SvgText>
            </G>
          ) : null}
          {wire ? (
            <G>
              <Line x1={40} y1={150} x2={320} y2={150} stroke="#B87333" strokeWidth={3} />
              <Rect x={clip - 6} y={140} width={12} height={20} rx={3} fill={K.rose} />
              <SvgText x={clip} y={175} textAnchor="middle" fontSize={11} fontWeight="800" fill="#444656">{`${row.x.toFixed(2)} m`}</SvgText>
            </G>
          ) : cap ? (
            <G>
              <Line x1={170} y1={138} x2={170} y2={162} stroke="#1D2230" strokeWidth={3} />
              <Line x1={180} y1={138} x2={180} y2={162} stroke="#1D2230" strokeWidth={3} />
              <Rect x={240} y={140} width={50} height={20} fill="#FFFFFF" stroke="#1D2230" strokeWidth={2.2} />
            </G>
          ) : (
            <G>
              <Rect x={130} y={140} width={60} height={20} rx={2} fill="#FFFFFF" stroke="#1D2230" strokeWidth={2.2} />
              <Rect x={232} y={140} width={62} height={20} rx={2} fill="#FFFFFF" stroke="#1D2230" strokeWidth={2.2} />
              <Path d={`M${236 + (rows.indexOf(row) / Math.max(1, rows.length - 1)) * 54} 128 l0 12`} stroke={K.blue} strokeWidth={2.6} />
            </G>
          )}
          {volts !== null ? (
            <G>
              <Path d={cap ? 'M150 150 L150 102 L160 102 M190 102 L200 102 L200 150' : wire ? `M70 150 L70 102 L145 102 M175 102 L${clip} 102 L${clip} 140` : 'M118 150 L118 102 L145 102 M175 102 L202 102 L202 150'} fill="none" stroke={K.violet} strokeWidth={2.2} />
              <Circle cx={cap ? 175 : 160} cy={102} r={15} fill="#FFFFFF" stroke={K.violet} strokeWidth={2.2} />
              <SvgText x={cap ? 175 : 160} y={108} textAnchor="middle" fontSize={15} fontWeight="900" fill="#5B2EE0">
                V
              </SvgText>
            </G>
          ) : null}
        </Svg>
      </View>
      <Row gap={10}>
        {amps !== null ? <Meter letter="A" name="AMMETER" value={amps} max={maxA} unit="A" /> : null}
        {volts !== null ? <Meter letter="V" name="VOLTMETER" value={volts} max={maxV} unit="V" /> : null}
      </Row>
      {practical.id === 'a-resistivity' ? (
        <T k="sm" color={p.sub}>
          R = V ÷ I for each length, at 1.50 V across the wire.
        </T>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ optical bench */

function LensRig({ u, v, trueV }: { u: number; v: number; trueV: number }) {
  const err = Math.abs(v - trueV);
  const sharp = err <= 0.6;
  const px = (cm: number) => 27 + cm * 3.1;
  const lensX = px(u);
  const screenX = Math.min(345, px(u + v));
  const w = Math.min(14, 2.6 + err * 1.6);
  return (
    <Wall height={250} dark label={`Optical bench: lamp, lens at ${u} cm and the screen ${v.toFixed(1)} cm beyond it; the image is ${sharp ? 'sharp' : 'blurry'}`}>
      <Svg width="100%" height="100%" viewBox="0 0 358 250" style={{ position: 'absolute' }}>
        <Rect x={8} y={178} width={342} height={22} rx={3} fill="#E8C88E" />
        {Array.from({ length: 21 }, (_, i) => i * 5).map((c) => (
          <Line key={c} x1={px(c)} x2={px(c)} y1={178} y2={c % 10 === 0 ? 188 : 184} stroke="#2A1D0C" strokeWidth={1} />
        ))}
        {[0, 25, 50, 75, 100].map((c) => (
          <SvgText key={c} x={px(c)} y={197} fontSize={8} fontWeight="800" fill="#2A1D0C" textAnchor="middle">
            {String(c)}
          </SvgText>
        ))}
        <Rect x={10} y={84} width={34} height={56} rx={6} fill="#3A3E46" />
        <Circle cx={27} cy={112} r={14} fill="#FFD678" />
        <Path d="M27 126 L27 100 M21 106 L27 98 L33 106" stroke="#2A1D0C" strokeWidth={2.6} fill="none" />
        <Path d={`M41 104 L${lensX} 70 L${lensX} 154 L41 120 Z M${lensX} 70 L${screenX} ${112 + (sharp ? 6 : 26)} L${screenX} ${142 - (sharp ? 6 : 26)} L${lensX} 154 Z`} fill="rgba(255,214,120,0.16)" />
        <Ellipse cx={lensX} cy={112} rx={7} ry={46} fill="rgba(190,220,255,0.55)" stroke="#BCD6FF" strokeWidth={1.5} />
        <Rect x={screenX} y={60} width={8} height={104} fill="#F2F2F2" />
        <Path d={`M${screenX - 2} 96 L${screenX - 2} 132`} stroke="#FFB020" strokeWidth={w} strokeLinecap="round" opacity={sharp ? 1 : Math.max(0.25, 1 - err / 12)} />
        <SvgText x={27} y={232} fontSize={10} fontWeight="800" fill="#C9CEFF" textAnchor="middle">
          OBJECT
        </SvgText>
        <SvgText x={lensX} y={232} fontSize={10} fontWeight="800" fill="#C9CEFF" textAnchor="middle">
          LENS
        </SvgText>
        <SvgText x={Math.min(330, screenX + 4)} y={232} fontSize={10} fontWeight="800" fill="#C9CEFF" textAnchor="middle">
          SCREEN
        </SvgText>
      </Svg>
      <View
        style={{
          position: 'absolute',
          right: 12,
          top: 12,
          width: 84,
          height: 84,
          borderRadius: 12,
          backgroundColor: '#F2F2F2',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Svg width={76} height={76} viewBox="0 0 88 88">
          <Path d="M44 20 L44 66 M34 56 L44 68 L54 56" stroke="#E08A00" strokeWidth={sharp ? 5 : Math.min(22, 5 + err * 3)} fill="none" strokeLinecap="round" opacity={sharp ? 1 : Math.max(0.25, 1 - err / 12)} />
        </Svg>
      </View>
    </Wall>
  );
}

/* ------------------------------------------------------------------ timing oscillations */

function OscillateRig({ mass, seconds, count }: { mass: number; seconds: number; count: number }) {
  const p = kp();
  const bob = Math.sin(seconds * 2 * Math.PI * 0.9) * 12;
  return (
    <Wall height={300} label={`A ${mass} kg mass bobbing on a spring; ${count} oscillations counted, stopwatch at ${seconds.toFixed(1)} seconds`}>
      <Image
        source={LAB_PICTURES.retortStand}
        contentFit="contain"
        style={{
          position: 'absolute',
          left: -40,
          top: -6,
          width: 200,
          height: 300,
        }}
        accessibilityIgnoresInvertColors
      />
      <Image
        source={LAB_PICTURES.spring}
        contentFit="fill"
        style={{
          position: 'absolute',
          left: 122,
          top: 48,
          width: 30,
          height: 120 + bob,
        }}
        accessibilityIgnoresInvertColors
      />
      <Image
        source={LAB_PICTURES.slottedMasses}
        contentFit="contain"
        style={{
          position: 'absolute',
          left: 116,
          top: 164 + bob,
          width: 42,
          height: 64,
        }}
        accessibilityIgnoresInvertColors
      />
      <View
        style={{
          position: 'absolute',
          left: 96,
          top: 206,
          width: 90,
          borderTopWidth: 2,
          borderStyle: 'dashed',
          borderColor: K.roseEdge,
        }}
      />
      <Stopwatch seconds={seconds} size={120} style={{ position: 'absolute', right: 20, top: 16 }} />
      <View
        style={{
          position: 'absolute',
          right: 20,
          top: 150,
          width: 120,
          alignItems: 'center',
          padding: 8,
          borderRadius: 16,
          backgroundColor: p.card,
        }}
      >
        <T k="tag" w="800" color={p.sub} style={{ fontSize: 10 }}>
          OSCILLATIONS
        </T>
        <T k="h2" color={p.primary}>{`${count} / 20`}</T>
      </View>
    </Wall>
  );
}

/* ------------------------------------------------------------------ weighing bench */

function BalanceRig({ id, rows, index, mass, level }: { id: string; rows: PlotRow[]; index: number; mass: number; level: number }) {
  const p = kp();
  const density = id === 'o-density';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={density ? `The rock weighs ${mass} grams; the water level reads ${level} cubic centimetres` : `Six tubes of sucrose solution; the cylinder from tube ${index + 1} weighs ${mass} grams`}
      style={{
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#EEF0F4',
        boxShadow: `0 4px 0 0 ${p.line}`,
      }}
    >
      {density ? null : (
        <View
          style={{
            flexDirection: 'row',
            gap: 6,
            paddingHorizontal: 12,
            paddingTop: 12,
            alignItems: 'flex-end',
          }}
        >
          {rows.map((r, i) => {
            const len = 30 * (r.r / 2.5);
            const on = i === index;
            return (
              <View
                key={r.x}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  gap: 2,
                  paddingVertical: 4,
                  borderRadius: 12,
                  borderWidth: 2,
                  borderColor: on ? K.blue : 'transparent',
                  backgroundColor: on ? p.tint : 'transparent',
                  opacity: i <= index ? 1 : 0.55,
                }}
              >
                <Svg width={36} height={100} viewBox="0 0 40 120">
                  <Path d="M8 4 L8 104 Q8 116 20 116 Q32 116 32 104 L32 4" fill="rgba(235,242,250,0.8)" stroke="#A9B4C6" strokeWidth={2} />
                  <Path d="M9 34 L9 104 Q9 115 20 115 Q31 115 31 104 L31 34 Z" fill={`rgba(${Math.round(220 - r.x * 30)},${Math.round(232 - r.x * 18)},${Math.round(250 - r.x * 60)},0.75)`} />
                  <Rect x={15} y={62 - len / 2} width={10} height={len} rx={3} fill="#F0DC9A" stroke="#C9A24F" strokeWidth={1.2} />
                </Svg>
                <T k="tag" w="900" style={{ fontSize: 11 }}>
                  {r.x.toFixed(1)}
                </T>
              </View>
            );
          })}
        </View>
      )}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          paddingVertical: 14,
          paddingHorizontal: 16,
          marginTop: density ? 0 : 10,
          backgroundColor: '#3A3E46',
        }}
      >
        {density ? (
          <View style={{ width: 52, height: 150 }}>
            {/* Water up to the level read: the cylinder picture is graduated to 100 cm³ over most of its height. */}
            <View style={{ position: 'absolute', left: 15, width: 22, bottom: 16, height: Math.min(118, (level / 100) * 118), borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: 'rgba(110,175,245,0.8)' }} />
            <Image source={LAB_PICTURES.measuringCylinder} contentFit="contain" style={{ position: 'absolute', left: 0, top: 0, width: 52, height: 150 }} accessibilityIgnoresInvertColors />
          </View>
        ) : null}
        <View style={{ width: 170, alignItems: 'center' }}>
          <View
            style={{
              width: 120,
              height: 10,
              borderRadius: 999,
              backgroundColor: '#C9CED6',
            }}
          />
          <View
            style={{
              width: 170,
              height: 64,
              borderRadius: 12,
              backgroundColor: '#ECEEF2',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: 128,
                height: 38,
                borderRadius: 6,
                backgroundColor: '#1D2A22',
                alignItems: 'flex-end',
                justifyContent: 'center',
                paddingHorizontal: 10,
              }}
            >
              <T k="b" w="900" size={24} lh={28} color="#8DFF9E" style={{ fontFamily: 'Menlo', fontVariant: ['tabular-nums'] }}>
                {density ? `${mass.toFixed(1)} g` : `${mass.toFixed(2)} g`}
              </T>
            </View>
          </View>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T k="tag" color="#C9CEFF">
            {density ? 'WATER LEVEL' : 'BEFORE'}
          </T>
          <T k="b" w="900" color="#FFFFFF">
            {density ? `${level.toFixed(1)} cm³` : '2.50 g'}
          </T>
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ counting bubbles */

function GasRig({ id, x, count, running }: { id: string; x: number; count: number; running: boolean }) {
  const photo = id === 'a-photosynthesis';
  // The beaker stays put on the right; the lamp slides along the bench, 5 px for each centimetre.
  const lampLeft = photo ? 160 - (x - 10) * 5 : 20;
  return (
    <Wall height={300} dark label={`${photo ? `Pondweed with a lamp ${x} cm away` : `Catalase in a buffer at pH ${x}`}; ${count} ${photo ? 'bubbles' : 'cubic centimetres of oxygen'}${running ? ' so far' : ''}`}>
      {photo ? (
        <>
          <View
            style={{
              position: 'absolute',
              left: lampLeft + 10,
              top: 50,
              width: 160,
              height: 180,
              borderRadius: 90,
              backgroundColor: 'rgba(255,236,160,0.12)',
            }}
          />
          <Svg
            width={60}
            height={120}
            viewBox="0 0 60 120"
            style={{
              position: 'absolute',
              left: Math.max(4, lampLeft),
              bottom: 52,
            }}
          >
            <Rect x={18} y={40} width={6} height={66} fill="#8A909C" />
            <Rect x={4} y={104} width={34} height={8} rx={3} fill="#8A909C" />
            <Path d="M8 22 L44 8 L44 56 L8 42 Z" fill="#AEB4BF" />
            <Ellipse cx={46} cy={32} rx={7} ry={20} fill="#FFF3B0" />
          </Svg>
        </>
      ) : (
        <>
          {/* Catalase: hydrogen peroxide and the enzyme react in a flask; the oxygen goes along a delivery tube into the upturned cylinder. */}
          <Svg width="100%" height="100%" viewBox="0 0 358 300" style={{ position: 'absolute' }}>
            <Path d="M85 120 L85 96 L240 96 L240 184 L280 184 L280 118" fill="none" stroke="#C9D6EA" strokeWidth={4} strokeLinejoin="round" />
          </Svg>
          <Image source={LAB_PICTURES.conicalFlask} contentFit="contain" style={{ position: 'absolute', left: 40, bottom: 52, width: 90, height: 133 }} accessibilityIgnoresInvertColors />
        </>
      )}
      <View
        style={{
          position: 'absolute',
          left: 220,
          bottom: 52,
          width: 120,
          height: 200,
        }}
      >
        <Svg width={120} height={200} viewBox="0 0 120 200" style={{ position: 'absolute' }}>
          <Rect x={8} y={74} width={104} height={120} rx={10} fill="rgba(160,205,240,0.35)" />
          {photo ? (
            <>
              <Path d="M40 140 Q50 120 46 96 M60 142 Q56 118 64 92 M78 140 Q72 120 80 100" stroke="#3F8F3A" strokeWidth={5} fill="none" strokeLinecap="round" />
              <Path d="M32 92 L60 66 L88 92" fill="rgba(235,242,250,0.35)" stroke="#C9D6EA" strokeWidth={2} />
            </>
          ) : null}
          <Rect x={54} y={6} width={12} height={62} rx={5} fill="rgba(235,242,250,0.3)" stroke="#C9D6EA" strokeWidth={2} />
          <Rect x={56} y={8} width={8} height={Math.min(56, 4 + count * 0.6)} fill="rgba(255,255,255,0.6)" />
          {running ? [0, 1, 2].map((i) => <Circle key={i} cx={58 + (i % 2) * 6} cy={70 - ((count * 7 + i * 20) % 50)} r={3.5} fill="#FFFFFF" opacity={0.9} />) : null}
        </Svg>
      </View>
      <View
        style={{
          position: 'absolute',
          left: 12,
          top: 12,
          paddingVertical: 4,
          paddingHorizontal: 10,
          borderRadius: 999,
          backgroundColor: 'rgba(255,255,255,0.12)',
        }}
      >
        <T k="sm" w="800" color="#FFFFFF">
          {photo ? `Lamp ${x} cm away` : `Buffer at pH ${x}`}
        </T>
      </View>
      <View
        style={{
          position: 'absolute',
          right: 12,
          top: 12,
          paddingVertical: 4,
          paddingHorizontal: 10,
          borderRadius: 999,
          backgroundColor: 'rgba(255,255,255,0.12)',
        }}
      >
        <T k="sm" w="800" color="#FFFFFF">
          {photo ? `${count} bubbles` : `${count.toFixed(1)} cm³ of O₂`}
        </T>
      </View>
    </Wall>
  );
}

/* ------------------------------------------------------------------ balancing */

function MomentsRig({ w, d, target }: { w: number; d: number; target: number }) {
  const diff = d - target;
  const level = Math.abs(diff) < 0.26;
  const angle = Math.max(-9, Math.min(9, diff * 0.6));
  const X = (cm: number) => 14 + cm * 3.3;
  return (
    <Wall height={260} label={`Metre rule on a knife edge with ${w} newtons 10 centimetres left of the pivot and 1.0 newton ${d.toFixed(1)} centimetres right of it; ${level ? 'level' : diff > 0 ? 'tips right' : 'tips left'}`}>
      <Svg width="100%" height="100%" viewBox="0 0 358 260" style={{ position: 'absolute' }}>
        <Path d="M179 140 L163 206 L195 206 Z" fill="#6B717B" />
        <G rotation={angle} origin="179, 136">
          <Rect x={14} y={130} width={330} height={12} rx={2} fill="#E8C88E" stroke="#C9A24F" strokeWidth={1} />
          {Array.from({ length: 21 }, (_, i) => i * 5).map((c) => (
            <Line key={c} x1={X(c)} x2={X(c)} y1={130} y2={c % 10 === 0 ? 138 : 135} stroke="#2A1D0C" strokeWidth={1} />
          ))}
          <Line x1={X(40)} y1={142} x2={X(40)} y2={168} stroke="#3A3E46" strokeWidth={1.5} />
          <Rect x={X(40) - 17} y={168} width={34} height={30} rx={4} fill="#C9993A" stroke="#8F6A1E" strokeWidth={1.5} />
          <SvgText x={X(40)} y={188} textAnchor="middle" fontSize={11} fontWeight="900" fill="#14142B">{`${w.toFixed(1)} N`}</SvgText>
          <Line x1={X(50 + d)} y1={142} x2={X(50 + d)} y2={168} stroke="#3A3E46" strokeWidth={1.5} />
          <Rect x={X(50 + d) - 15} y={168} width={30} height={26} rx={4} fill={K.blue} stroke={K.blueEdge} strokeWidth={1.5} />
          <SvgText x={X(50 + d)} y={185} textAnchor="middle" fontSize={11} fontWeight="900" fill="#FFFFFF">
            1.0 N
          </SvgText>
        </G>
      </Svg>
      <View
        style={{
          position: 'absolute',
          alignSelf: 'center',
          top: 12,
          paddingVertical: 6,
          paddingHorizontal: 12,
          borderRadius: 999,
          backgroundColor: level ? '#D7F5E6' : '#FFFFFF',
        }}
      >
        <T k="tag" w="900" color={level ? '#04694B' : '#444656'}>
          {level ? 'LEVEL' : diff > 0 ? 'TIPS RIGHT' : 'TIPS LEFT'}
        </T>
      </View>
    </Wall>
  );
}

/* ------------------------------------------------------------------ the rig and how a reading is taken */

/**
 * The picture of the practical's bench for the reading on show, and the controls that take the next reading. `onTake` is called
 * once the next reading is really taken (the clock stopped at the right moment, the image sharp, the rule level). Give it
 * `key={n}` so each reading starts with a fresh clock and a fresh slider.
 */
export function PlotRig({ practical, rows, n, onTake, onBack, done, fallback }: { practical: PlotPractical; rows: PlotRow[]; n: number; onTake: () => void; onBack: () => void; done: boolean; fallback: React.ReactNode }) {
  const p = kp();
  const info = rigFor(practical.id);
  const pending = !done ? rows[n + 1] : undefined;
  const [running, setRunning] = useState(false);
  const length = pending ? timedLength(practical.id, pending.r) : 0;
  const t = useFastClock(running, length);
  // Adjusting: the lens screen or the sliding weight starts off a little out and is moved until it is right.
  const startAdjust = (row: PlotRow | undefined) => (row ? (practical.id === 'o-lens' ? Math.round((row.r + 7) * 2) / 2 : Math.round((row.r + 3) * 2) / 2) : 0);
  const [adjust, setAdjust] = useState(() => startAdjust(pending));

  const shown = pending && (running || info.mode === 'adjust') ? pending : rows[n];
  const ready = info.mode === 'timed' ? t >= length : info.mode === 'adjust' ? !!pending && Math.abs(adjust - pending.r) <= (practical.id === 'o-lens' ? 0.6 : 0.26) : true;

  const take = () => {
    haptic.tap();
    setRunning(false);
    onTake();
  };

  let picture: React.ReactNode;
  if (info.kind === 'spring') picture = <SpringRig reading={shown.r} masses={Math.round(shown.x)} accessibilityLabel={`Steel spring beside a metre rule with ${Math.round(shown.x)} slotted masses; pointer at ${shown.r.toFixed(1)} cm`} />;
  else if (info.kind === 'cross') picture = <CrossRig id={practical.id} fade={running && pending ? Math.min(1, t / pending.r) : 0} seconds={running ? t : 0} />;
  else if (info.kind === 'thermo') picture = <ThermoRig id={practical.id} temp={practical.id === 'o-enzymes' ? shown.x : shown.r} lo={Math.min(...rows.map((r) => (practical.id === 'o-enzymes' ? r.x : r.r)))} hi={Math.max(...rows.map((r) => (practical.id === 'o-enzymes' ? r.x : r.r)))} />;
  else if (info.kind === 'circuit') picture = <CircuitRig id={practical.id} row={shown} rows={rows} practical={practical} />;
  else if (info.kind === 'lens') picture = <LensRig u={shown.x} v={pending && info.mode === 'adjust' ? adjust : shown.r} trueV={shown.r} />;
  else if (info.kind === 'glass')
    picture = (
      <View
        style={{
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: `0 4px 0 0 ${p.line}`,
        }}
      >
        <GlassBlock i={Math.round(shown.x)} r={Math.round(shown.r)} accessibilityLabel={`A ray enters the glass block at ${shown.x} degrees and bends to ${shown.r} degrees`} />
      </View>
    );
  else if (info.kind === 'oscillate') picture = <OscillateRig mass={shown.x} seconds={running ? t : 0} count={running && pending ? Math.min(20, Math.floor((t / pending.r) * 20)) : 0} />;
  else if (info.kind === 'balance') picture = <BalanceRig id={practical.id} rows={rows} index={rows.indexOf(shown)} mass={practical.id === 'o-density' ? shown.x : shown.r} level={shown.r} />;
  else if (info.kind === 'gas') picture = <GasRig id={practical.id} x={shown.x} running={running} count={running && pending ? Math.min(pending.r, practical.id === 'a-photosynthesis' ? Math.floor((t / length) * pending.r) : Math.floor((t / length) * pending.r * 10) / 10) : shown.r} />;
  else if (info.kind === 'moments') picture = <MomentsRig w={shown.x} d={pending && info.mode === 'adjust' ? adjust : shown.r} target={shown.r} />;
  else picture = fallback;

  const backBtn = <Btn label={practical.back} tone="soft" flex disabled={n === 0 || running} onPress={onBack} />;
  let controls: React.ReactNode;
  if (done) controls = <Row gap={10}>{backBtn}</Row>;
  else if (info.mode === 'timed')
    controls = (
      <Row gap={10}>
        {running ? null : backBtn}
        {running ? <Btn label={info.stopLabel ?? 'Stop'} tone={ready ? 'mint' : 'off'} flex disabled={!ready} onPress={take} /> : <Btn label={info.startLabel ?? practical.next} flex onPress={() => setRunning(true)} />}
      </Row>
    );
  else if (info.mode === 'adjust') {
    const lens = practical.id === 'o-lens';
    controls = (
      <Col gap={8}>
        <T k="b" w="800" center>
          {lens ? `Screen ${adjust.toFixed(1)} cm from the lens` : `1.0 N weight ${adjust.toFixed(1)} cm from the pivot`}
        </T>
        <Row gap={8}>
          <Btn label={lens ? 'Closer' : 'In'} tone="soft" flex onPress={() => setAdjust((v) => Math.round((v - 0.5) * 10) / 10)} />
          <Btn label={lens ? 'Away' : 'Out'} tone="soft" flex onPress={() => setAdjust((v) => Math.round((v + 0.5) * 10) / 10)} />
        </Row>
        <Btn label={lens ? 'Sharp: record' : 'Level: record'} tone={ready ? 'mint' : 'off'} disabled={!ready} onPress={take} />
      </Col>
    );
  }
  else
    controls = (
      <Row gap={10}>
        {backBtn}
        <Btn label={practical.next} flex onPress={take} />
      </Row>
    );

  return (
    <View style={{ gap: 10 }}>
      {picture}
      {info.mode === 'timed' && running ? (
        <T k="sm" color={p.sub} center>
          {ready ? 'Now! Take the reading.' : 'The clock runs fast here, so you do not wait the real time.'}
        </T>
      ) : null}
      {controls}
    </View>
  );
}

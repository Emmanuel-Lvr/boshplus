import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { K, kp, Ms, Row, T } from '@/components/kit';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { DIAGRAMS, type DiagramName, type TutorBlock } from '@/lib/tutor-blocks';

import { quiet } from '../quiet';
import { BlockCard, DrawPath, PopLater, blockText } from './shared';

type Diagram = Extract<TutorBlock, { kind: 'diagram' }>;
type Palette = ReturnType<typeof kp>;

const W = 320;
const H = 200;

/** Where each numbered label sits (`b`) and what it points at (`t`), in drawing units. */
type Spots = Record<string, { b: [number, number]; t: [number, number] }>;

const WAVE = (() => {
  let d = '';
  for (let x = 20; x <= 300; x += 4) d += `${x === 20 ? 'M' : 'L'}${x} ${(100 - 50 * Math.sin((2 * Math.PI * (x - 20)) / 140)).toFixed(1)} `;
  return d;
})();

function coil(x0: number, x1: number, y0: number, y1: number, loops: number) {
  let d = '';
  const step = (x1 - x0) / (loops - 1);
  for (let i = 0; i < loops; i++) {
    const x = x0 + i * step;
    d += `M${x} ${y0} C${x + 11} ${y0} ${x + 11} ${y1} ${x} ${y1} C${x - 11} ${y1} ${x - 11} ${y0} ${x} ${y0} `;
  }
  return d;
}

function turns(x0: number, x1: number, y0: number, y1: number, n: number) {
  let d = '';
  const step = (y1 - y0) / (n - 1);
  for (let i = 0; i < n; i++) d += `M${x0} ${(y0 + i * step).toFixed(1)} L${x1} ${(y0 + i * step + 5).toFixed(1)} `;
  return d;
}

/** Each drawing: its shapes and where its labels go. Strokes draw themselves; fills are there from the start. */
/** The induction loop's moment: how far the magnet has moved into the coil, and where the meter's needle points. */
type Motion = { dx: number; needle: number };

/**
 * The induction teaching loop (4 s): the magnet slides into the coil, rests, slides out, rests. The needle follows the
 * speed of the magnet, not its place: right going in, zero while still, left coming out. Runs only while `playing`.
 */
function useInductionLoop(playing: boolean): Motion {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    let last = 0;
    const start = Date.now() - t * 1000;
    const tick = (now: number) => {
      if (now - last > 33) {
        last = now;
        setT(((Date.now() - start) / 1000) % 4);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Restart from where it was paused.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  return inductionAt(t);
}

/** Where the magnet is and where the needle points `t` seconds into the 4 s loop. */
export function inductionAt(t: number): Motion {
  const ease = (u: number) => (1 - Math.cos(Math.PI * u)) / 2;
  const speed = (u: number) => Math.sin(Math.PI * u);
  if (t < 1) return { dx: 60 * ease(t), needle: 40 * speed(t) };
  if (t < 2) return { dx: 60, needle: 0 };
  if (t < 3) return { dx: 60 * (1 - ease(t - 2)), needle: -40 * speed(t - 2) };
  return { dx: 0, needle: 0 };
}

const DRAW: Record<DiagramName, { spots: Spots; art: (p: Palette, m?: Motion) => ReactNode }> = {
  induction: {
    spots: {
      magnet: { b: [30, 160], t: [60, 112] },
      coil: { b: [188, 26], t: [188, 70] },
      current: { b: [110, 190], t: [195, 180] },
      meter: { b: [303, 108], t: [285, 135] },
    },
    art: (p, m) => (
      <>
        <G transform={`translate(${(m?.dx ?? 0).toFixed(1)} 0)`}>
          <Rect x={30} y={85} width={40} height={30} rx={4} fill={K.rose} />
          <Rect x={70} y={85} width={40} height={30} rx={4} fill={K.blue} />
          <SvgText x={50} y={105} fontSize={14} fontWeight="900" fill="#ffffff" textAnchor="middle">
            N
          </SvgText>
          <SvgText x={90} y={105} fontSize={14} fontWeight="900" fill="#ffffff" textAnchor="middle">
            S
          </SvgText>
        </G>
        <DrawPath d="M45 72 H112 M104 66 L112 72 L104 78" length={120} delay={200} stroke={p.sub} strokeWidth={2} fill="none" strokeLinecap="round" />
        <DrawPath d={coil(150, 226, 72, 128, 7)} length={1200} delay={300} duration={1300} stroke={K.orange} strokeWidth={3} fill="none" />
        <DrawPath d="M150 128 V180 H275 V170 M226 128 V140 H255" length={400} delay={900} stroke={p.sub} strokeWidth={2} fill="none" />
        <Path d="M200 175 L210 180 L200 185 Z" fill={K.mint} />
        <Circle cx={275} cy={150} r={20} fill={p.card} stroke={p.sub} strokeWidth={2} />
        {m ? (
          <Line x1={275} y1={160} x2={275 + 22 * Math.sin((m.needle * Math.PI) / 180)} y2={160 - 22 * Math.cos((m.needle * Math.PI) / 180)} stroke={K.rose} strokeWidth={2.5} strokeLinecap="round" />
        ) : (
          <Line x1={275} y1={152} x2={285} y2={136} stroke={K.rose} strokeWidth={2.5} strokeLinecap="round" />
        )}
      </>
    ),
  },
  transformer: {
    spots: {
      primary: { b: [55, 186], t: [96, 140] },
      core: { b: [160, 12], t: [160, 30] },
      secondary: { b: [265, 186], t: [222, 148] },
      output: { b: [306, 72], t: [296, 90] },
    },
    art: (p) => (
      <>
        <Path d="M80 30 H240 V170 H80 Z M120 70 V130 H200 V70 Z" fill={p.field} fillRule="evenodd" />
        <DrawPath d={turns(72, 128, 56, 138, 9)} length={600} delay={200} stroke={K.orange} strokeWidth={3.5} strokeLinecap="round" fill="none" />
        <DrawPath d={turns(192, 248, 48, 146, 17)} length={1100} delay={500} stroke={K.blue} strokeWidth={3} strokeLinecap="round" fill="none" />
        <DrawPath d="M72 56 H30 V86 M30 114 V143 H72" length={200} delay={900} stroke={p.sub} strokeWidth={2} fill="none" />
        <Circle cx={30} cy={100} r={14} fill={p.card} stroke={p.sub} strokeWidth={2} />
        <SvgText x={30} y={106} fontSize={16} fontWeight="900" fill={p.text} textAnchor="middle">
          ~
        </SvgText>
        <DrawPath d="M248 48 H290 V86 M290 114 V151 H248" length={200} delay={1000} stroke={p.sub} strokeWidth={2} fill="none" />
        <Circle cx={290} cy={100} r={14} fill={K.gold} stroke={K.goldEdge} strokeWidth={2} />
      </>
    ),
  },
  circuit: {
    spots: {
      cell: { b: [155, 14], t: [155, 38] },
      switch: { b: [16, 70], t: [40, 95] },
      resistor: { b: [90, 190], t: [135, 172] },
      ammeter: { b: [306, 70], t: [288, 95] },
      voltmeter: { b: [245, 118], t: [173, 135] },
    },
    art: (p) => (
      <>
        <DrawPath d="M150 40 H40 V88 M40 112 V170 H130 M190 170 H280 V119 M280 91 V40 H162" length={1000} duration={1300} stroke={p.sub} strokeWidth={2.5} fill="none" />
        <Line x1={150} y1={26} x2={150} y2={54} stroke={p.text} strokeWidth={3} />
        <Line x1={162} y1={33} x2={162} y2={47} stroke={p.text} strokeWidth={5} />
        <Line x1={40} y1={112} x2={56} y2={90} stroke={p.text} strokeWidth={2.5} strokeLinecap="round" />
        <Circle cx={40} cy={112} r={3} fill={p.text} />
        <Rect x={130} y={162} width={60} height={16} rx={3} fill={p.card} stroke={K.orange} strokeWidth={2.5} />
        <Circle cx={280} cy={105} r={14} fill={p.card} stroke={K.blue} strokeWidth={2.5} />
        <SvgText x={280} y={110} fontSize={13} fontWeight="900" fill={K.blue} textAnchor="middle">
          A
        </SvgText>
        <DrawPath d="M120 170 V135 H147 M173 135 H200 V170" length={300} delay={1000} stroke={p.sub} strokeWidth={2} fill="none" />
        <Circle cx={160} cy={135} r={13} fill={p.card} stroke={K.violet} strokeWidth={2.5} />
        <SvgText x={160} y={140} fontSize={13} fontWeight="900" fill={K.violet} textAnchor="middle">
          V
        </SvgText>
      </>
    ),
  },
  wave: {
    spots: {
      wavelength: { b: [125, 14], t: [125, 30] },
      amplitude: { b: [304, 125], t: [268, 125] },
      crest: { b: [22, 40], t: [55, 50] },
      trough: { b: [90, 186], t: [125, 150] },
    },
    art: (p) => (
      <>
        <Line x1={20} y1={100} x2={300} y2={100} stroke={p.line} strokeWidth={1.5} strokeDasharray={[5, 5]} />
        <DrawPath d={WAVE} length={700} duration={1400} stroke={K.blue} strokeWidth={3.5} fill="none" strokeLinecap="round" />
        <DrawPath d="M55 30 H195 M62 25 L55 30 L62 35 M188 25 L195 30 L188 35" length={200} delay={1100} stroke={K.violet} strokeWidth={2} fill="none" />
        <DrawPath d="M265 100 V150 M260 107 L265 100 L270 107 M260 143 L265 150 L270 143" length={120} delay={1300} stroke={K.orange} strokeWidth={2} fill="none" />
      </>
    ),
  },
  atom: {
    spots: {
      nucleus: { b: [285, 150], t: [168, 104] },
      proton: { b: [40, 35], t: [152, 94] },
      neutron: { b: [26, 110], t: [149, 106] },
      electron: { b: [288, 38], t: [217, 43] },
      shell: { b: [60, 182], t: [128, 132] },
    },
    art: (p) => (
      <>
        <DrawPath d="M205 100 A45 45 0 1 1 115 100 A45 45 0 1 1 205 100" length={300} stroke={p.field} strokeWidth={2} fill="none" />
        <DrawPath d="M240 100 A80 80 0 1 1 80 100 A80 80 0 1 1 240 100" length={520} delay={200} stroke={p.field} strokeWidth={2} fill="none" />
        {[
          [152, 94, K.rose],
          [166, 104, K.rose],
          [158, 110, K.rose],
          [166, 91, p.mute],
          [149, 106, p.mute],
          [172, 99, p.mute],
        ].map(([x, y, c], i) => (
          <Circle key={i} cx={x as number} cy={y as number} r={7} fill={c as string} stroke={p.card} strokeWidth={1.5} />
        ))}
        {[
          [160, 55],
          [160, 145],
          [217, 43],
          [240, 100],
          [217, 157],
          [103, 157],
          [80, 100],
          [103, 43],
        ].map(([x, y], i) => (
          <Circle key={`e${i}`} cx={x} cy={y} r={5} fill={K.blue} />
        ))}
      </>
    ),
  },
  'animal-cell': {
    spots: {
      membrane: { b: [60, 18], t: [120, 26] },
      nucleus: { b: [20, 100], t: [122, 95] },
      cytoplasm: { b: [32, 175], t: [100, 140] },
      mitochondrion: { b: [302, 36], t: [240, 68] },
      ribosome: { b: [302, 160], t: [222, 136] },
    },
    art: (p) => (
      <>
        <Ellipse cx={160} cy={100} rx={120} ry={80} fill={p.mintBg} />
        <DrawPath d="M280 100 A120 80 0 1 1 40 100 A120 80 0 1 1 280 100" length={680} duration={1300} stroke={K.mint} strokeWidth={3} fill="none" />
        <Circle cx={150} cy={95} r={28} fill={p.violetBg} stroke={K.violet} strokeWidth={2.5} />
        <Circle cx={155} cy={92} r={9} fill={K.violet} opacity={0.6} />
        <Ellipse cx={228} cy={70} rx={22} ry={10} fill={p.orangeBg} stroke={K.orange} strokeWidth={2} transform="rotate(-20 228 70)" />
        <Path d="M212 74 q5 -10 9 0 t9 0 t9 0" stroke={K.orange} strokeWidth={1.5} fill="none" transform="rotate(-20 228 70)" />
        {[
          [222, 136],
          [210, 145],
          [232, 128],
          [95, 70],
          [105, 130],
          [190, 150],
          [200, 52],
        ].map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r={3} fill={K.blue} />
        ))}
      </>
    ),
  },
  titration: {
    spots: {
      burette: { b: [250, 40], t: [171, 55] },
      tap: { b: [250, 112], t: [172, 125] },
      flask: { b: [276, 166], t: [200, 172] },
      indicator: { b: [52, 150], t: [140, 178] },
      tile: { b: [40, 188], t: [100, 195] },
    },
    art: (p) => (
      <>
        <Rect x={150} y={10} width={20} height={110} rx={3} fill={p.card} />
        <Rect x={152} y={40} width={16} height={78} fill={K.blue} opacity={0.35} />
        <DrawPath d="M150 10 V120 H170 V10" length={250} stroke={p.sub} strokeWidth={2} fill="none" />
        {[25, 40, 55, 70, 85, 100].map((y) => (
          <Line key={y} x1={150} y1={y} x2={158} y2={y} stroke={p.sub} strokeWidth={1} />
        ))}
        <Rect x={146} y={121} width={28} height={8} rx={2} fill={p.text} />
        <Line x1={160} y1={129} x2={160} y2={142} stroke={p.sub} strokeWidth={2} />
        <Path d="M150 146 H170 V158 L210 190 H110 L150 158 Z" fill={p.card} />
        <Path d="M130 174 H190 L210 190 H110 Z" fill={K.rose} opacity={0.45} />
        <DrawPath d="M150 146 V158 L110 190 H210 L170 158 V146" length={260} delay={400} stroke={p.sub} strokeWidth={2} fill="none" />
        <Rect x={90} y={190} width={140} height={8} rx={2} fill="#ffffff" stroke={p.line} strokeWidth={1.5} />
      </>
    ),
  },
};

/** A labelled diagram from the app's own set: Ollie picks which, and may add a short note for each part. */
export function DiagramBlock({ block }: { block: Diagram }) {
  const p = kp();
  const t = useT();
  const draw = DRAW[block.name];
  const parts = DIAGRAMS[block.name] as readonly string[];
  const [open, setOpen] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const calm = useReducedMotion();
  const looping = block.name === 'induction' && !calm;
  const [playing, setPlaying] = useState(true);
  const motion = useInductionLoop(looping && playing);
  const title = block.title ?? t(`tc.dg.${block.name}`);
  const label = (part: string) => t(`tc.pt.${part}` as StringKey);
  const pick = (part: string) => {
    haptic.select();
    setOpen((o) => (o === part ? null : part));
  };
  return (
    <BlockCard
      label={title}
      art="explore-science"
      right={
        <Row gap={4}>
          <ZoomButton icon="remove" label={t('tc.dg.out')} disabled={zoom <= 1} onPress={() => setZoom((z) => Math.max(1, z - 0.25))} />
          <T k="tag" color={p.sub} style={{ minWidth: 40, textAlign: 'center' }}>{`${Math.round(zoom * 100)}%`}</T>
          <ZoomButton icon="add" label={t('tc.dg.in')} disabled={zoom >= 2} onPress={() => setZoom((z) => Math.min(2, z + 0.25))} />
        </Row>
      }
    >
      <View style={{ overflow: 'hidden', borderRadius: 12 }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('tc.dg.a11y', { title, parts: parts.map(label).join(', ') })}
        style={{
          aspectRatio: W / H,
          transform: [{ scale: zoom }],
          transformOrigin: open ? `${(draw.spots[open].t[0] / W) * 100}% ${(draw.spots[open].t[1] / H) * 100}%` : '50% 50%',
          transitionProperty: 'transform',
          transitionDuration: 250,
        }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          {draw.art(p, looping ? motion : undefined)}
          {parts.map((part) => {
            const s = draw.spots[part];
            return <Line key={part} x1={s.b[0]} y1={s.b[1]} x2={s.t[0]} y2={s.t[1]} stroke={open === part ? K.blue : p.mute} strokeWidth={open === part ? 2 : 1.2} strokeDasharray={[3, 3]} />;
          })}
        </Svg>
        {parts.map((part, i) => {
          const s = draw.spots[part];
          const on = open === part;
          return (
            <PopLater
              key={part}
              delay={1200 + i * 140}
              style={{
                position: 'absolute',
                left: `${(s.b[0] / W) * 100}%`,
                top: `${(s.b[1] / H) * 100}%`,
                marginLeft: -13,
                marginTop: -13,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${i + 1}: ${label(part)}`}
                hitSlop={8}
                onPress={() => pick(part)}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: on ? K.gold : K.blue,
                  borderWidth: 2,
                  borderColor: '#ffffff',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T k="tag" w="900" color={on ? '#5c4500' : '#ffffff'} maxFontSizeMultiplier={1}>
                  {i + 1}
                </T>
              </Pressable>
            </PopLater>
          );
        })}
      </View>
      </View>
      {looping ? (
        <Row gap={8} style={{ marginTop: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? t('tc.dg.pause') : t('tc.dg.play')}
            onPress={() => {
              haptic.tap();
              setPlaying((v) => !v);
            }}
            style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: quiet().field }}
          >
            <Ms name={playing ? 'pause' : 'play_arrow'} size={18} color={quiet().text} fill />
          </Pressable>
          <T k="sm" color={p.sub} style={{ flex: 1 }}>
            {t('tc.dg.needle')}
          </T>
        </Row>
      ) : null}
      <View style={{ gap: 4, marginTop: 8 }}>
        {parts.map((part, i) => {
          const note = block.notes?.[part];
          const on = open === part;
          return (
            <Pressable
              key={part}
              onPress={() => pick(part)}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              style={{
                borderRadius: 12,
                paddingVertical: 6,
                paddingHorizontal: 8,
                backgroundColor: on ? quiet().field : 'transparent',
              }}
            >
              <Row gap={8} top>
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    backgroundColor: on ? K.gold : K.blue,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 1,
                  }}
                >
                  <T k="tag" w="900" color={on ? '#5c4500' : '#ffffff'} maxFontSizeMultiplier={1}>
                    {i + 1}
                  </T>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T k="sm" w="900">
                    {label(part)}
                  </T>
                  {note && (on || !open) ? (
                    <T k="sm" color={p.sub} numberOfLines={on ? undefined : 1}>
                      {blockText(note)}
                    </T>
                  ) : null}
                </View>
              </Row>
            </Pressable>
          );
        })}
      </View>
    </BlockCard>
  );
}

function ZoomButton({ icon, label, disabled, onPress }: { icon: string; label: string; disabled: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: quiet().field }}
    >
      <Ms name={icon} size={18} color={disabled ? p.mute : p.text} />
    </Pressable>
  );
}

import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { Specimen } from '@/lab/scope';

/* What the student sees down the microscope (canvas board Microscope), and the drawing they make of it. Each specimen is
   drawn in "world" units where one cell is 80 units long; the view scales it so the field of view holds the right number
   of cells for the objective. Out of focus, the picture is drawn three times, a little apart and faint, like a blur. */

const S = 320;
const C = S / 2;
const FONT = 'Nunito Sans';

/* ---------------- the specimens, in world units */

function OnionCells({ ink = '#8A6A2E', fill = '#F3E2B8', nuclei = true }: { ink?: string; fill?: string; nuclei?: boolean }) {
  const cells: ReactNode[] = [];
  // Enough cells to fill the whole field at ×40 (about 18 cells across).
  for (let r = -23; r <= 23; r += 1) {
    for (let c = -11; c <= 11; c += 1) {
      const x = c * 80 + (r % 2 ? 40 : 0);
      const y = r * 36;
      cells.push(
        <G key={`${r},${c}`}>
          <Rect x={x - 40} y={y - 18} width={80} height={36} fill={fill} stroke={ink} strokeWidth={2.2} />
          {nuclei && (r + c) % 2 === 0 ? (
            <>
              <Ellipse cx={x + ((c * 7) % 20) - 8} cy={y + 2} rx={9} ry={7} fill="#C9A35A" stroke={ink} strokeWidth={1.2} />
              <Circle cx={x + ((c * 7) % 20) - 6} cy={y + 1} r={2.2} fill="#7A5420" />
            </>
          ) : null}
        </G>,
      );
    }
  }
  return <G>{cells}</G>;
}

function CheekCells() {
  const spots = [
    [-60, -40, 0.0],
    [50, -70, 0.6],
    [10, 40, 1.2],
    [-110, 60, 1.9],
    [120, 30, 2.5],
    [-20, -140, 3.1],
    [140, -140, 3.7],
    [-150, -120, 4.3],
    [70, 140, 4.9],
    [-80, 160, 5.5],
    [190, 120, 0.9],
    [-210, 10, 2.2],
  ];
  return (
    <G>
      {spots.map(([x, y, a], i) => {
        const pts = Array.from({ length: 7 }, (_, k) => {
          const t = (k / 7) * Math.PI * 2 + a;
          const r = 36 + ((k * 13 + i * 7) % 11);
          return `${(x + Math.cos(t) * r).toFixed(1)} ${(y + Math.sin(t) * r * 0.85).toFixed(1)}`;
        });
        return (
          <G key={i}>
            <Path d={`M${pts.join(' L')} Z`} fill="#DCE9F7" stroke="#6E8CC8" strokeWidth={1.6} />
            <Circle cx={x + 4} cy={y - 2} r={8} fill="#2F4FA0" />
          </G>
        );
      })}
    </G>
  );
}

function RootTip() {
  // A block of square meristem cells; a few are dividing, one in each stage.
  const stage: Record<string, 'pro' | 'meta' | 'ana' | 'telo'> = { '0,0': 'meta', '1,-1': 'pro', '-1,1': 'ana', '-2,-1': 'telo', '2,1': 'pro', '-1,-2': 'meta' };
  const cells: ReactNode[] = [];
  for (let r = -4; r <= 4; r += 1) {
    for (let c = -4; c <= 4; c += 1) {
      const x = c * 80;
      const y = r * 80;
      const s = stage[`${c},${r}`];
      cells.push(
        <G key={`${r},${c}`}>
          <Rect x={x - 40} y={y - 40} width={80} height={80} fill="#F4E6F0" stroke="#8C5A86" strokeWidth={2} />
          {!s ? (
            <>
              <Circle cx={x} cy={y} r={17} fill="#D9A9CF" stroke="#8C5A86" strokeWidth={1.2} />
              <Circle cx={x + 4} cy={y - 3} r={4} fill="#6E2E66" />
            </>
          ) : null}
          {s === 'pro' ? <Path d={`M${x - 14} ${y - 8} q6 -10 10 0 t10 0 M${x - 12} ${y + 6} q5 8 10 0 t10 2 M${x - 4} ${y - 16} q4 8 0 14`} stroke="#5A1F55" strokeWidth={3} fill="none" strokeLinecap="round" /> : null}
          {s === 'meta' ? <Path d={`M${x - 3} ${y - 24} l0 48 M${x + 3} ${y - 20} l0 40`} stroke="#5A1F55" strokeWidth={4} strokeLinecap="round" /> : null}
          {s === 'ana' ? <Path d={`M${x - 24} ${y - 12} l10 6 l-10 6 M${x - 24} ${y + 2} l10 6 M${x + 24} ${y - 12} l-10 6 l10 6 M${x + 24} ${y + 2} l-10 6`} stroke="#5A1F55" strokeWidth={3.5} fill="none" strokeLinecap="round" /> : null}
          {s === 'telo' ? (
            <>
              <Circle cx={x - 20} cy={y} r={11} fill="#B467A9" />
              <Circle cx={x + 20} cy={y} r={11} fill="#B467A9" />
              <Line x1={x} y1={y - 36} x2={x} y2={y + 36} stroke="#8C5A86" strokeWidth={1.4} strokeDasharray="4 3" />
            </>
          ) : null}
        </G>,
      );
    }
  }
  return <G>{cells}</G>;
}

function HalfFlower() {
  return (
    <G>
      <Path d="M-6 200 L-6 70 L6 70 L6 200 Z" fill="#6FAE3C" />
      <Path d="M-46 70 Q0 40 46 70 Q20 86 0 86 Q-20 86 -46 70 Z" fill="#8ACB4F" stroke="#4E8A26" strokeWidth={2} />
      <Path d="M-30 60 Q-110 30 -120 -40 Q-70 -20 -26 40 Z" fill="#79B84A" stroke="#4E8A26" strokeWidth={2} />
      <Path d="M30 60 Q110 30 120 -40 Q70 -20 26 40 Z" fill="#79B84A" stroke="#4E8A26" strokeWidth={2} />
      <Path d="M-26 40 Q-150 -40 -120 -170 Q-60 -110 -14 10 Z" fill="#F2A7C3" stroke="#C25A86" strokeWidth={2} />
      <Path d="M26 40 Q150 -40 120 -170 Q60 -110 14 10 Z" fill="#F2A7C3" stroke="#C25A86" strokeWidth={2} />
      <Path d="M-20 30 Q0 -20 20 30 Q10 46 0 46 Q-10 46 -20 30 Z" fill="#B5D98C" stroke="#4E8A26" strokeWidth={2} />
      <Line x1={0} y1={-10} x2={0} y2={-110} stroke="#8AB85A" strokeWidth={5} />
      <Ellipse cx={0} cy={-116} rx={10} ry={7} fill="#D9E66B" stroke="#8A9A2E" strokeWidth={2} />
      {[-1, 1].map((side) => (
        <G key={side}>
          <Line x1={side * 14} y1={30} x2={side * 46} y2={-80} stroke="#E8D9A8" strokeWidth={3} />
          <Ellipse cx={side * 48} cy={-90} rx={7} ry={13} fill="#F2C94C" stroke="#B88A1E" strokeWidth={1.5} />
          <Line x1={side * 18} y1={30} x2={side * 66} y2={-60} stroke="#E8D9A8" strokeWidth={3} />
          <Ellipse cx={side * 68} cy={-70} rx={7} ry={13} fill="#F2C94C" stroke="#B88A1E" strokeWidth={1.5} />
        </G>
      ))}
      <Ellipse cx={0} cy={22} rx={4} ry={3} fill="#FFFFFF" />
    </G>
  );
}

function StemSection() {
  return (
    <G>
      <Circle cx={0} cy={0} r={150} fill="#EAF3D8" stroke="#4E7A2E" strokeWidth={4} />
      <Circle cx={0} cy={0} r={138} fill="#DCEBC2" stroke="#7AA45A" strokeWidth={1.5} />
      <Circle cx={0} cy={0} r={78} fill="#F6F8EC" stroke="#A8C08A" strokeWidth={1.2} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 100;
        const y = Math.sin(a) * 100;
        const deg = (a * 180) / Math.PI + 90;
        return (
          <G key={i} transform={`translate(${x} ${y}) rotate(${deg})`}>
            <Path d="M0 -24 Q18 -6 12 18 Q0 26 -12 18 Q-18 -6 0 -24 Z" fill="#A9C7E8" stroke="#3F6FA8" strokeWidth={2} />
            <Path d="M-10 6 Q0 -2 10 6" stroke="#B0408C" strokeWidth={3} fill="none" />
          </G>
        );
      })}
    </G>
  );
}

function SpecimenArt({ specimen }: { specimen: Specimen }) {
  if (specimen === 'cheek') return <CheekCells />;
  if (specimen === 'roottip') return <RootTip />;
  if (specimen === 'flower') return <HalfFlower />;
  if (specimen === 'stem') return <StemSection />;
  return <OnionCells />;
}

/** The circular field of view down the eyepiece. */
export function MicroscopeField({ specimen, scale, focused, blur, bubble, graticule, accessibilityLabel }: { specimen: Specimen; scale: number; focused: boolean; /** How far out of focus, 0 to 1: the further, the wider the double image. */ blur?: number; bubble?: { x: number; y: number; r: number }; graticule?: boolean; accessibilityLabel: string }) {
  const k = 1.5 + (blur ?? 0.25) * 8;
  const copies = focused ? [[0, 0, 1]] : [[-k, -k * 0.7, 0.4], [k, k * 0.7, 0.4], [0, 0, 0.45]];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ width: '100%', aspectRatio: 1 }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${S} ${S}`}>
        <Defs>
          <ClipPath id="field">
            <Circle cx={C} cy={C} r={C - 8} />
          </ClipPath>
        </Defs>
        <Circle cx={C} cy={C} r={C} fill="#0B0B14" />
        <G clipPath="url(#field)">
          <Rect x={0} y={0} width={S} height={S} fill="#FBF6E8" />
          {copies.map(([dx, dy, o], i) => (
            <G key={i} opacity={o} transform={`translate(${C + dx} ${C + dy}) scale(${scale})`}>
              <SpecimenArt specimen={specimen} />
            </G>
          ))}
          {bubble ? <Circle cx={bubble.x} cy={bubble.y} r={bubble.r} fill="none" stroke="#2A2A33" strokeWidth={focused ? 3 : 5} opacity={focused ? 0.8 : 0.4} /> : null}
          {graticule ? (
            <G>
              <Line x1={40} x2={280} y1={C + 40} y2={C + 40} stroke="#111111" strokeWidth={1.4} />
              {Array.from({ length: 41 }, (_, i) => (
                <Line key={i} x1={40 + i * 6} x2={40 + i * 6} y1={C + 40} y2={C + 40 - (i % 10 === 0 ? 16 : i % 5 === 0 ? 11 : 7)} stroke="#111111" strokeWidth={1.1} />
              ))}
              {[0, 10, 20, 30, 40].map((n) => (
                <SvgText key={n} x={40 + n * 6} y={C + 58} fontSize={11} fontWeight="800" fill="#111111" textAnchor="middle" fontFamily={FONT}>
                  {String(n)}
                </SvgText>
              ))}
            </G>
          ) : null}
          <Circle cx={C} cy={C} r={C - 8} fill="none" stroke="#000000" strokeOpacity={0.35} strokeWidth={14} />
        </G>
      </Svg>
    </View>
  );
}

/** The student's pencil drawing: only outlines, ruled label lines to the right, and the title with the magnification. */
export function SpecimenDrawing({ specimen, labels, title }: { specimen: Specimen; labels: string[]; title: string }) {
  const H = 230;
  const scale = specimen === 'flower' ? 0.5 : specimen === 'stem' ? 0.62 : 0.9;
  const ys = labels.map((_, i) => 40 + (i * (H - 90)) / Math.max(1, labels.length - 1));
  const targets: Record<Specimen, [number, number][]> = {
    onion: [[150, 80], [120, 110], [118, 118]],
    cheek: [[110, 70], [120, 104], [117, 100]],
    flower: [[128, 50], [120, 140], [150, 90], [116, 55], [116, 122]],
    roottip: [[120, 70], [118, 110], [110, 150], [100, 120]],
    graticule: [[150, 80], [118, 118]],
    stem: [[200, 120], [190, 90], [170, 105], [116, 118]],
  };
  const pts = targets[specimen];
  return (
    <View style={{ width: '100%', aspectRatio: 320 / H, backgroundColor: '#FFFFFF', borderRadius: 4 }}>
      <Svg width="100%" height="100%" viewBox={`0 0 320 ${H}`}>
        <G transform={`translate(116 ${H / 2 - 6}) scale(${scale})`} opacity={0.95}>
          <G fill="none">
            <SpecimenOutline specimen={specimen} />
          </G>
        </G>
        {labels.map((l, i) => (
          <G key={l}>
            <Line x1={pts[i]?.[0] ?? 150} y1={pts[i]?.[1] ?? ys[i]} x2={236} y2={ys[i]} stroke="#3C3C40" strokeWidth={1} />
            <SvgText x={240} y={ys[i] + 4} fontSize={12} fontWeight="700" fill="#3C3C40" fontFamily={FONT}>
              {l}
            </SvgText>
          </G>
        ))}
        <SvgText x={160} y={H - 10} fontSize={13} fontWeight="800" fill="#3C3C40" fontFamily={FONT} textAnchor="middle">
          {title}
        </SvgText>
      </Svg>
    </View>
  );
}

/** Pencil outlines of a few cells (or the whole flower or stem), for the drawing. */
function SpecimenOutline({ specimen }: { specimen: Specimen }) {
  const pencil = { stroke: '#3C3C40', strokeWidth: 1.6, fill: 'none' as const };
  if (specimen === 'flower') {
    return (
      <G {...pencil}>
        <Path d="M-6 200 L-6 70 M6 70 L6 200" />
        <Path d="M-46 70 Q0 40 46 70 Q20 86 0 86 Q-20 86 -46 70 Z" />
        <Path d="M-30 60 Q-110 30 -120 -40 Q-70 -20 -26 40 Z" />
        <Path d="M30 60 Q110 30 120 -40 Q70 -20 26 40 Z" />
        <Path d="M-26 40 Q-150 -40 -120 -170 Q-60 -110 -14 10 Z" />
        <Path d="M26 40 Q150 -40 120 -170 Q60 -110 14 10 Z" />
        <Path d="M-20 30 Q0 -20 20 30 Q10 46 0 46 Q-10 46 -20 30 Z" />
        <Path d="M0 -10 L0 -110" />
        <Ellipse cx={0} cy={-116} rx={10} ry={7} />
        <Path d="M14 30 L46 -80 M-14 30 L-46 -80" />
        <Ellipse cx={48} cy={-90} rx={7} ry={13} />
        <Ellipse cx={-48} cy={-90} rx={7} ry={13} />
      </G>
    );
  }
  if (specimen === 'stem') {
    return (
      <G {...pencil}>
        <Circle cx={0} cy={0} r={150} />
        <Circle cx={0} cy={0} r={138} />
        <Circle cx={0} cy={0} r={78} />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return <Path key={i} transform={`translate(${Math.cos(a) * 100} ${Math.sin(a) * 100}) rotate(${(a * 180) / Math.PI + 90})`} d="M0 -24 Q18 -6 12 18 Q0 26 -12 18 Q-18 -6 0 -24 Z" />;
        })}
      </G>
    );
  }
  if (specimen === 'cheek') {
    return (
      <G {...pencil}>
        <Path d="M-80 -40 L-30 -78 L20 -60 L30 -10 L-10 22 L-62 14 Z" />
        <Circle cx={-24} cy={-30} r={9} />
        <Path d="M30 -10 L84 -30 L118 10 L100 60 L48 64 L20 30 Z" />
        <Circle cx={68} cy={18} r={9} />
      </G>
    );
  }
  if (specimen === 'roottip') {
    return (
      <G {...pencil}>
        {[-1, 0, 1].map((c) => [-1, 0].map((r) => <Rect key={`${c}${r}`} x={c * 80 - 40} y={r * 80 - 40} width={80} height={80} />))}
        <Path d="M-83 -48 l0 32 M-77 -46 l0 28" />
        <Path d="M-24 -52 l10 6 l-10 6 M24 -52 l-10 6 l10 6" />
        <Circle cx={60} cy={-40} r={11} />
        <Circle cx={100} cy={-40} r={11} />
        <Path d="M-14 28 q6 -10 10 0 t10 0" />
      </G>
    );
  }
  return (
    <G {...pencil}>
      {[-1, 0, 1].map((r) => [-1, 0, 1].map((c) => <Rect key={`${r}${c}`} x={c * 80 - 40 + (r % 2 ? 40 : 0)} y={r * 36 - 18} width={80} height={36} />))}
      <Ellipse cx={-6} cy={2} rx={9} ry={7} />
      <Ellipse cx={74} cy={38} rx={9} ry={7} />
    </G>
  );
}

import { View } from 'react-native';
import Svg, { Defs, G, Line, Path, Pattern, Rect, Text as SvgText } from 'react-native-svg';

import type { FitKind, GraphResult } from '@/lab/plot';

/* The design's "Your Graph": pencil on green graph paper, crosses for points, a thin line of best fit and the gradient
   triangle once every reading is in. Axes are chosen the way a student is taught: from zero when the line goes through
   the origin (or the readings start near it), otherwise from a round number just below the smallest reading. */

const W = 358;
const H = 320;
const X0 = 54;
const X1 = 340;
const Y0 = 270;
const Y1 = 16;
const PENCIL = '#3C3C40';
const FONT = 'Nunito Sans';

function niceStep(span: number): number {
  const raw = span / 5;
  const e = Math.floor(Math.log10(raw));
  const f = raw / 10 ** e;
  const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return n * 10 ** e;
}

/** A round axis range that holds every value; from zero when asked, or when the values start close to it. */
export function axisRange(values: number[], fromZero: boolean): { lo: number; hi: number; step: number } {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (fromZero || (lo >= 0 && lo < 0.35 * hi)) lo = Math.min(0, lo);
  if (hi <= 0 && fromZero) hi = 0;
  if (hi === lo) hi = lo + 1;
  const step = niceStep(hi - lo);
  return { lo: Math.floor(lo / step + 1e-9) * step, hi: Math.ceil(hi / step - 1e-9) * step, step };
}

const decimals = (step: number) => Math.max(0, -Math.floor(Math.log10(step) + 1e-9) + (String(step).includes('2.5') || String(step).includes('.25') ? 1 : 0));

/** "extension e / cm" → "Δe = 12.0 cm" */
function deltaLabel(label: string, value: number, dp: number): string {
  const [name, unit = ''] = label.split(' / ');
  const sym = name.trim().split(' ').pop() ?? '';
  const d = sym.length <= 2 ? `Δ${sym}` : `Δ(${sym})`;
  return `${d} = ${value.toFixed(dp).replace('-', '−')}${unit ? ` ${unit}` : ''}`;
}

function smooth(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += ` C${p1.x + (p2.x - p0.x) / 6} ${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6} ${p2.y - (p3.y - p1.y) / 6} ${p2.x} ${p2.y}`;
  }
  return d;
}

export function PencilGraph({
  result,
  all,
  fit,
  xLabel,
  yLabel,
  complete,
  accessibilityLabel,
}: {
  /** The analysis of the points plotted so far. */
  result: GraphResult;
  /** Every point the practical will give, so the axes do not jump about as points are added. */
  all: { x: number; y: number }[];
  fit: FitKind;
  xLabel: string;
  yLabel: string;
  complete: boolean;
  accessibilityLabel: string;
}) {
  const through = fit === 'origin';
  const xr = axisRange(all.map((q) => q.x), through);
  const yr = axisRange(all.map((q) => q.y), through);
  const X = (v: number) => X0 + ((v - xr.lo) / (xr.hi - xr.lo)) * (X1 - X0);
  const Y = (v: number) => Y0 - ((v - yr.lo) / (yr.hi - yr.lo)) * (Y0 - Y1);
  const xTicks = Array.from({ length: Math.round((xr.hi - xr.lo) / xr.step) + 1 }, (_, i) => xr.lo + i * xr.step);
  const yTicks = Array.from({ length: Math.round((yr.hi - yr.lo) / yr.step) + 1 }, (_, i) => yr.lo + i * yr.step);
  const xdp = decimals(xr.step);
  const ydp = decimals(yr.step);
  const clipY = (v: number) => Math.max(yr.lo, Math.min(yr.hi, v));

  const line = (m: number, c: number, from: number, to: number) => {
    // Keep the line inside the grid: shorten it where it would leave the top or bottom.
    const ends = [from, to].map((x) => {
      const y = m * x + c;
      if (y === clipY(y) || m === 0) return { x, y: clipY(y) };
      const yc = clipY(y);
      return { x: (yc - c) / m, y: yc };
    });
    return `M${X(ends[0].x)} ${Y(ends[0].y)} L${X(ends[1].x)} ${Y(ends[1].y)}`;
  };

  const tri = complete && result.tri;
  const triDp = (step: number) => Math.min(4, decimals(step) + 1);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ borderRadius: 4, backgroundColor: '#FBFDF8', paddingVertical: 6, boxShadow: '0 2px 8px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.08)' }}>
      <View style={{ width: '100%', aspectRatio: W / H }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <Pattern id="gMinor" x={X0} y={Y1} width={5} height={5} patternUnits="userSpaceOnUse">
            <Path d="M5 0 L0 0 L0 5" fill="none" stroke="#CFE3D4" strokeWidth={0.5} />
          </Pattern>
          <Pattern id="gMajor" x={X0} y={Y1} width={25} height={25} patternUnits="userSpaceOnUse">
            <Path d="M25 0 L0 0 L0 25" fill="none" stroke="#8FBF9C" strokeWidth={0.9} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill="url(#gMinor)" />
        <Rect x={0} y={0} width={W} height={H} fill="url(#gMajor)" />
        <G stroke={PENCIL} fill="none" strokeLinecap="round">
          <Line x1={X0} y1={Y0 + 2} x2={X0} y2={Y1 - 2} strokeWidth={1.4} />
          <Line x1={X0 - 2} y1={Y0} x2={X1 + 2} y2={Y0} strokeWidth={1.4} />
          {xr.lo < 0 && xr.hi > 0 ? <Line x1={X(0)} y1={Y0} x2={X(0)} y2={Y1} strokeWidth={0.9} /> : null}
          {yr.lo < 0 && yr.hi > 0 ? <Line x1={X0} y1={Y(0)} x2={X1} y2={Y(0)} strokeWidth={0.9} /> : null}
          {xTicks.map((v) => (
            <Line key={`xt${v}`} x1={X(v)} y1={Y0} x2={X(v)} y2={Y0 + 4} strokeWidth={1} />
          ))}
          {yTicks.map((v) => (
            <Line key={`yt${v}`} x1={X0} y1={Y(v)} x2={X0 - 4} y2={Y(v)} strokeWidth={1} />
          ))}

          {complete && (fit === 'origin' || fit === 'line') ? <Path d={line(result.m, result.c, xr.lo, xr.hi)} strokeWidth={1.1} /> : null}
          {tri ? <Path d={`M${X(tri.x1)} ${Y(tri.y1)} L${X(tri.x2)} ${Y(tri.y1)} L${X(tri.x2)} ${Y(tri.y2)}`} strokeWidth={1} strokeDasharray="4 3" /> : null}
          {complete && fit === 'curve' ? <Path d={smooth(result.pts.map((q) => ({ x: X(q.x), y: Y(q.y) })))} strokeWidth={1.1} /> : null}
          {complete && fit === 'peak' && result.meet ? (
            <>
              <Path d={`M${X(result.pts[0].x)} ${Y(result.pts[0].y)} L${X(result.meet.x)} ${Y(result.meet.y)} L${X(result.pts[result.pts.length - 1].x)} ${Y(result.pts[result.pts.length - 1].y)}`} strokeWidth={1.1} />
              <Path d={`M${X(result.meet.x)} ${Y(result.meet.y)} L${X(result.meet.x)} ${Y0}`} strokeWidth={0.9} strokeDasharray="4 3" />
            </>
          ) : null}
          {complete && fit === 'extrapolate' && result.at ? (
            <>
              <Path d={line(result.m, result.c, result.at.x, Math.max(...result.pts.map((q) => q.x)))} strokeWidth={1.1} />
              <Path d={`M${X(result.at.x)} ${Y(result.at.before)} L${X(result.at.x)} ${Y(result.at.y)}`} strokeWidth={1.2} strokeDasharray="4 3" />
              <Path d={`M${X0} ${Y(result.at.before)} L${X(result.at.x)} ${Y(result.at.before)}`} strokeWidth={1.1} />
            </>
          ) : null}

          {result.pts.map((q, i) => (
            <Path key={i} d={`M${X(q.x) - 4} ${Y(q.y) - 4} L${X(q.x) + 4} ${Y(q.y) + 4} M${X(q.x) + 4} ${Y(q.y) - 4} L${X(q.x) - 4} ${Y(q.y) + 4}`} strokeWidth={1.3} />
          ))}
        </G>
        <G fill={PENCIL} fontFamily={FONT} fontWeight="700">
          {xTicks.map((v, i) =>
            i % (xTicks.length > 7 ? 2 : 1) === 0 ? (
              <SvgText key={`xl${v}`} x={X(v)} y={Y0 + 17} fontSize={12} textAnchor="middle">
                {v.toFixed(xdp).replace('-', '−')}
              </SvgText>
            ) : null,
          )}
          {yTicks.map((v, i) =>
            i % (yTicks.length > 7 ? 2 : 1) === 0 ? (
              <SvgText key={`yl${v}`} x={X0 - 7} y={Y(v) + 4} fontSize={12} textAnchor="end">
                {v.toFixed(ydp).replace('-', '−')}
              </SvgText>
            ) : null,
          )}
          <SvgText x={(X0 + X1) / 2} y={H - 8} fontSize={14} textAnchor="middle">
            {xLabel}
          </SvgText>
          <SvgText x={12} y={(Y0 + Y1) / 2} fontSize={14} textAnchor="middle" transform={`rotate(-90 12 ${(Y0 + Y1) / 2})`}>
            {yLabel}
          </SvgText>
          {tri ? (
            <>
              <SvgText x={(X(tri.x1) + X(tri.x2)) / 2} y={Y(tri.y1) + (tri.y2 >= tri.y1 ? 16 : -8)} fontSize={13} textAnchor="middle">
                {deltaLabel(xLabel, tri.x2 - tri.x1, triDp(xr.step))}
              </SvgText>
              <SvgText x={X(tri.x2) + 6} y={(Y(tri.y1) + Y(tri.y2)) / 2} fontSize={13} textAnchor={X(tri.x2) > X1 - 70 ? 'end' : 'start'} dx={X(tri.x2) > X1 - 70 ? -12 : 0}>
                {deltaLabel(yLabel, tri.y2 - tri.y1, triDp(yr.step))}
              </SvgText>
            </>
          ) : null}
        </G>
      </Svg>
      </View>
    </View>
  );
}

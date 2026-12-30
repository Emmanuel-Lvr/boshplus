import { memo, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { T } from '@/components/kit';
import { fullDate, dayNumber, monthName, shortDay } from '@/lib/plain-date';
import type { Language } from '@/store/settings';

/** The drawings of Mock Exam Day (canvas "BoshPlus Invite a friend + Mock Exam Day", rows 3 to 5). */

export const STAR = 'M0-10l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L0 4.8-5.8 7.9l1.1-6.5-4.7-4.6 6.5-.9z';

/** The day on a white tear-off calendar. */
export function CalTile({ day, language, size = 86 }: { day: string; language: Language; size?: number }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={fullDate(day, language)} style={{ width: size, borderRadius: 18, backgroundColor: '#ffffff', overflow: 'hidden', marginBottom: 4 }}>
      <View style={{ height: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC93C' }}>
        <T size={13} lh={18} w="900" color="#4a3700" maxFontSizeMultiplier={1}>
          {shortDay(day, language).toUpperCase()}
        </T>
      </View>
      <T size={34} lh={40} w="900" color="#191930" center maxFontSizeMultiplier={1}>
        {dayNumber(day)}
      </T>
      <T size={14} lh={18} w="800" color="#191930" center numberOfLines={1} maxFontSizeMultiplier={1} style={{ paddingBottom: 6 }}>
        {monthName(day, language)}
      </T>
    </View>
  );
}

export const Moon = memo(function Moon({ size = 92 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 92 92">
      <Circle cx={46} cy={46} r={44} fill="#2d3a8c" />
      <Path d="M58 18a30 30 0 1 0 16 40A24 24 0 0 1 58 18z" fill="#FFC93C" />
      <Circle cx={66} cy={28} r={2.5} fill="#ffffff" />
      <Circle cx={76} cy={44} r={2} fill="#ffffff" />
      <Circle cx={24} cy={20} r={2} fill="#ffffff" />
    </Svg>
  );
});

export const OpenDoor = memo(function OpenDoor({ size = 92 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 92 92">
      <Path d="M12 90V34a34 34 0 0 1 68 0v56z" fill="#0a5c2a" />
      <Path d="M18 90V34a28 28 0 0 1 56 0v56z" fill="#ffe9a8" />
      <Path d="M18 90V34a28 28 0 0 1 28-28L32 16v68z" fill="#c98b2b" />
      <Path d="M74 90V34A28 28 0 0 0 46 6l14 10v68z" fill="#c98b2b" />
      <Circle cx={28} cy={54} r={3} fill="#5c4300" />
      <Circle cx={64} cy={54} r={3} fill="#5c4300" />
    </Svg>
  );
});

/** The same hall, shut, with the sign on it. */
export const ShutDoor = memo(function ShutDoor({ size = 82 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 88) / 82} viewBox="0 0 82 88">
      <Path d="M5 86V38a36 36 0 0 1 72 0v48z" fill="#7d4a17" />
      <Path d="M10 86V38A31 31 0 0 1 41 7v79z" fill="#a5682a" />
      <Path d="M72 86V38A31 31 0 0 0 41 7v79z" fill="#b87632" />
      <Path d="M41 30L24 46M41 30l17 16" stroke="#4b4b66" strokeWidth={2.5} />
      <Rect x={15} y={45} width={52} height={21} rx={6} fill="#ffffff" />
      <Path d="M23 55.5h36" stroke="#e11d48" strokeWidth={5} strokeLinecap="round" />
    </Svg>
  );
});

export const Envelope = memo(function Envelope({ size = 96, open }: { size?: number; open?: boolean }) {
  return (
    <Svg width={size} height={(size * 80) / 96} viewBox="0 0 96 80">
      <Rect x={3} y={8} width={90} height={66} rx={9} fill="#ffffff" />
      <Path d={open ? 'M5 72l43-32 43 32' : 'M5 14l43 34 43-34'} fill="none" stroke="#cfc6f5" strokeWidth={5} strokeLinejoin="round" />
      {open ? null : <Circle cx={48} cy={46} r={15} fill="#e11d48" />}
      {open ? null : <Path d={STAR} transform="translate(48 47) scale(0.95)" fill="#FFC93C" />}
    </Svg>
  );
});

/** A paper plane: the answers on their way. */
export const Plane = memo(function Plane({ size = 120 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 80) / 96} viewBox="0 0 96 80">
      <Path d="M4 40L92 6 62 74 44 50z" fill="#ffffff" />
      <Path d="M92 6L44 50v22l12-14z" fill="#b9c3da" />
      <Path d="M4 40L92 6 44 50z" fill="#e6ebf6" />
    </Svg>
  );
});

export const Medal = memo(function Medal({ size = 92 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 118) / 92} viewBox="0 0 92 118">
      <Path d="M26 60L14 112l18-9 11 14 8-50z" fill="#7c4dff" />
      <Path d="M66 60l12 52-18-9-11 14-8-50z" fill="#5a2fd6" />
      <Circle cx={46} cy={44} r={40} fill="#FFC93C" />
      <Circle cx={46} cy={44} r={31} fill="#ffd968" stroke="#d9a313" strokeWidth={3} />
      <Path d={STAR} transform="translate(46 45) scale(2.1)" fill="#d9a313" />
    </Svg>
  );
});

/** The lock's body, and its bow, apart: the bow swings open. */
export const LockBody = memo(function LockBody({ size = 58 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 48) / 42} viewBox="0 0 42 48">
      <Rect x={3} y={20} width={36} height={26} rx={8} fill="#FFC93C" />
      <Circle cx={21} cy={31} r={4} fill="#5c4300" />
      <Path d="M21 32v7" stroke="#5c4300" strokeWidth={3.5} strokeLinecap="round" />
    </Svg>
  );
});
export const LockBow = memo(function LockBow({ size = 58, color = '#e2dfff' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={(size * 48) / 42} viewBox="0 0 42 48">
      <Path d="M10 24V14a11 11 0 0 1 22 0v10" fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" />
    </Svg>
  );
});

/** A stopwatch turned back: a paper that can be sat again. */
export const AgainClock = memo(function AgainClock({ size = 82 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 88 88">
      <Rect x={37} y={2} width={14} height={9} rx={3} fill="#5a2fd6" />
      <Circle cx={44} cy={46} r={36} fill="#7c4dff" />
      <Circle cx={44} cy={46} r={28} fill="#ffffff" />
      <Path d="M44 46V31" stroke="#4a2bd1" strokeWidth={6} strokeLinecap="round" />
      <Path d="M44 46l14 10" stroke="#e11d48" strokeWidth={4} strokeLinecap="round" />
      <Circle cx={44} cy={46} r={4} fill="#191930" />
    </Svg>
  );
});

/** A green round tick. */
export const TickDot = memo(function TickDot({ size = 26, color = '#11803c', ink = '#ffffff' }: { size?: number; color?: string; ink?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 26 26">
      <Circle cx={13} cy={13} r={13} fill={color} />
      <Path d="M7.5 13.4l3.7 3.7 7.3-8" fill="none" stroke={ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
});

/** Drawings say nothing to a screen reader: the words beside them do. */
export const Quiet = ({ children }: { children: ReactNode }) => (
  <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none">
    {children}
  </View>
);

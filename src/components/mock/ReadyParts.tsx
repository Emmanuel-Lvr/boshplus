import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { useRun } from '@/components/invite/run';
import { SubjectPic } from '@/components/exam-centre/ExamParts';
import { Ms, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useCountUp } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { ReadyDay, ReadyTask } from '@/mock/ready-plan';
import { isDark } from '@/theme';

const APath = Animated.createAnimatedComponent(Path);
/** Half a circle of radius 72. */
const ARC = Math.PI * 72;

/** How ready the student is, on a dial whose needle swings up and settles. */
export function ReadyDial({ percent, note }: { percent: number | null; note: string }) {
  const t = useT();
  const calm = useReducedMotion();
  const value = percent ?? 0;
  const v = useSharedValue(calm ? value : 0);
  useEffect(() => {
    v.set(calm ? value : withDelay(250, withTiming(value, { duration: 1100, easing: Easing.out(Easing.back(1.5)) })));
  }, [calm, v, value]);
  const n = useCountUp(value, 1100);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: ARC * (1 - Math.min(100, Math.max(0, v.value)) / 100) }));
  const needle = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.min(101, Math.max(-1, v.value)) * 1.8}deg` }] }));
  return (
    <View accessible accessibilityLabel={percent === null ? note : `${t('mock.readyA11y', { n: percent })}. ${note}`} style={{ minHeight: 152, borderRadius: 24, backgroundColor: '#7c4dff', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6', flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: 14 }}>
      <View style={{ width: 196, height: 132 }}>
        <Svg width={196} height={132} viewBox="0 0 200 134">
          <Path d="M28 100a72 72 0 0 1 144 0" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={15} strokeLinecap="round" />
          {value > 0 ? <APath animatedProps={arc} d="M28 100a72 72 0 0 1 144 0" fill="none" stroke="#FFC93C" strokeWidth={15} strokeLinecap="round" strokeDasharray={`${ARC} ${ARC}`} /> : null}
          {Array.from({ length: 13 }, (_, i) => (
            <G key={i} rotation={i * 15 - 90} originX={100} originY={100}>
              <Path d={i % 2 ? 'M100 43v5' : 'M100 43v9'} stroke="rgba(255,255,255,0.55)" strokeWidth={3} strokeLinecap="round" />
            </G>
          ))}
        </Svg>
        {/* The needle turns about the hub: a square centred on it. */}
        <Animated.View style={[{ position: 'absolute', left: 98 - 60, top: 98 - 60, width: 120, height: 120 }, needle]}>
          <Svg width={120} height={120} viewBox="0 0 120 120">
            <Path d="M10 60l50-7v14z" fill="#ffffff" />
          </Svg>
        </Animated.View>
        <Svg width={24} height={24} style={{ position: 'absolute', left: 86, top: 86 }}>
          <Circle cx={12} cy={12} r={11} fill="#ffffff" />
        </Svg>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {percent === null ? null : (
          <>
            <T size={36} lh={42} w="900" color="#ffffff" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
              {n}%
            </T>
            <T size={16} lh={21} w="800" color="#ffffff">
              {t('mock.ready')}
            </T>
          </>
        )}
        <T size={14} lh={19} w="700" color="#ffffff" style={{ marginTop: percent === null ? 0 : 8 }}>
          {note}
        </T>
      </View>
    </View>
  );
}

export const TASK_ART: Record<ReadyTask, ArtName> = { warm: 'plan-paper', lesson: 'ui-hint', fix: 'ui-wrong', practice: 'exam-practice', paper: 'ui-clock', rest: 'ui-done', check: 'ui-lock', exam: 'ui-trophy' };

const ROW = 84;
const R = 26;

/** Where circle `i` stands: rows of four, there and back. */
function spotOf(i: number, width: number) {
  const row = Math.floor(i / 4);
  const col = row % 2 ? 3 - (i % 4) : i % 4;
  return { x: 38 + (col * (width - 76)) / 3, y: 58 + row * ROW };
}

/** The line through the circles up to number `to`, bending round at the end of each row. */
function trail(to: number, width: number): string {
  if (to < 1) return '';
  let d = '';
  for (let i = 0; i <= to; i++) {
    const { x, y } = spotOf(i, width);
    if (i === 0) d = `M${x} ${y}`;
    else if (i % 4 === 0) {
      const out = Math.floor(i / 4) % 2 ? 36 : -36;
      d += `C${x + out} ${y - ROW} ${x + out} ${y} ${x} ${y}`;
    } else d += `L${x} ${y}`;
  }
  return d;
}
const lengthOf = (to: number, width: number) => Array.from({ length: Math.max(0, to) }, (_, i) => ((i + 1) % 4 === 0 ? ROW + 34 : (width - 76) / 3)).reduce((a, b) => a + b, 0);

/** The days as circles on a winding path; the student stands on today's and hops there from the one before. */
export function ReadyPath({ days, subjectOf, sel, onSelect, avatar }: { days: ReadyDay[]; subjectOf: (d: ReadyDay) => { id: string; name: string } | null; sel: number; onSelect: (i: number) => void; avatar: string | null }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const [width, setWidth] = useState(0);
  const ahead = days.findIndex((d) => d.state === 'next');
  const at = ahead === -1 ? days.length - 1 : Math.max(0, ahead - 1);
  const run = useRun(1000, { auto: true, delay: 500 });
  const here = spotOf(at, width || 300);
  const before = spotOf(Math.max(0, at - 1), width || 300);
  const walk = useAnimatedStyle(() => {
    const v = run.t.value;
    return { transform: [{ translateX: kf(v, 1000, [[0, before.x], [100, here.x]], EASE.inOut) }, { translateY: kf(v, 1000, [[0, before.y], [100, here.y]], EASE.inOut) + kf(v, 1000, [[0, 0], [20, -16], [40, 0], [60, -16], [80, 0]], EASE.inOut) }] };
  });
  const len = lengthOf(at, width || 300);
  const draw = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - kf(run.t.value, 1000, [[0, at > 0 ? (at - 1) / at : 1], [100, 1]], EASE.inOut)) }));
  const height = 58 + (Math.ceil(days.length / 4) - 1) * ROW + 40;

  return (
    <SoftCard style={{ paddingHorizontal: 4, paddingVertical: 6 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
        {width ? (
          <>
            <Svg width={width} height={height} style={{ position: 'absolute' }}>
              <Path d={trail(days.length - 1, width)} fill="none" stroke={s.track} strokeWidth={13} strokeLinecap="round" />
              {at > 0 ? <APath animatedProps={draw} d={trail(at, width)} fill="none" stroke="#22c55e" strokeWidth={13} strokeLinecap="round" strokeDasharray={`${len} ${len + 60}`} /> : null}
            </Svg>
            {days.map((d, i) => {
              const { x, y } = spotOf(i, width);
              const on = i === sel;
              const subject = d.task === 'practice' || d.task === 'lesson' ? subjectOf(d) : null;
              const done = d.state === 'done';
              return (
                <Pressable
                  key={d.date}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('mock.dayOf', { n: d.n, total: days[days.length - 1].n })}${done ? `, ${t('mock.gearReady')}` : ''}`}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    haptic.select();
                    onSelect(i);
                  }}
                  style={{ position: 'absolute', left: x - R, top: y - R, width: R * 2, height: R * 2 }}
                >
                  <View style={{ flex: 1, borderRadius: R, borderWidth: 4, borderColor: on ? '#7c4dff' : done ? '#22c55e' : s.lip, backgroundColor: done ? (isDark() ? p.mintBg : '#dcf7e6') : d.task === 'exam' ? (isDark() ? p.goldBg : '#fff1c9') : p.card, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ opacity: d.state === 'missed' ? 0.4 : 1 }}>{subject ? <SubjectPic subjectId={subject.id} name={subject.name} size={32} /> : d.task === 'rest' ? <Ms name="bedtime" size={26} color="#5b6bd6" fill /> : <ArtIcon name={TASK_ART[d.task]} size={d.task === 'exam' ? 38 : 30} />}</View>
                    {done ? (
                      <View style={{ position: 'absolute', right: -9, bottom: -7, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: p.card, backgroundColor: '#11803c', alignItems: 'center', justifyContent: 'center' }}>
                        <Ms name="check" size={14} color="#ffffff" />
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -20, top: -R - 34 }, walk]}>
              <View style={{ borderRadius: 20, borderWidth: 3, borderColor: '#7c4dff' }}>
                <StudentAvatar id={avatar} size={34} />
              </View>
            </Animated.View>
          </>
        ) : null}
      </View>
    </SoftCard>
  );
}

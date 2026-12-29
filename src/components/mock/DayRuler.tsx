import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useRun } from '@/components/invite/run';
import { SubjectPic } from '@/components/exam-centre/ExamParts';
import { K, Ms, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { EASE, kf } from '@/components/moments/kit';
import { PopIn } from '@/components/ui/motion';
import { useT, type Translate } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { canBook, clash, endsAt, hour, startsAt, subjectName } from '@/mock/rules';
import type { MockPaper } from '@/mock/types';
import { useSettingsStore } from '@/store/settings';
import { isDark } from '@/theme';

const HOUR = 3_600_000;
const LEFT = 56;

function restWords(t: Translate, minutes: number): string {
  if (minutes < 60) return t('mock.restMinutes', { m: minutes });
  if (minutes === 60) return t('mock.restHour');
  return minutes % 60 === 0 ? t('mock.restHours', { n: minutes / 60 }) : t('mock.restHalf', { h: Math.floor(minutes / 60), m: String(minutes % 60).padStart(2, '0') });
}

/** The exam day on a ruler: papers are put on it and taken off, with the rest between them and the hour the day ends. */
export function DayRuler({ papers, chosen, locked, now, onToggle }: { papers: MockPaper[]; chosen: string[]; /** Papers already opened: they stay. */ locked: string[]; now: number; onToggle: (id: string) => void }) {
  const t = useT();
  const calm = useReducedMotion();
  const p = kp();
  const s = soft();
  const px = Math.min(80, Math.max(42, (62 * 60) / Math.min(...papers.map((x) => x.minutes))));
  const top = Math.floor(Math.min(...papers.map(startsAt)) / HOUR) * HOUR;
  const bottom = Math.ceil(Math.max(...papers.map(endsAt)) / HOUR) * HOUR;
  const y = (at: number) => ((at - top) / HOUR) * px;
  const hours = Array.from({ length: Math.round((bottom - top) / HOUR) + 1 }, (_, i) => top + i * HOUR);
  const mine = papers.filter((x) => chosen.includes(x.id)).sort((a, b) => startsAt(a) - startsAt(b));
  const last = mine.length ? Math.max(...mine.map(endsAt)) : null;
  const endY = last === null ? 0 : y(last);

  const line = useSharedValue(endY);
  const shown = useSharedValue(last === null ? 0 : 1);
  useEffect(() => {
    line.set(calm ? endY : withTiming(endY, { duration: 600, easing: Easing.out(Easing.back(1.4)) }));
    shown.set(calm ? (last === null ? 0 : 1) : withTiming(last === null ? 0 : 1, { duration: 300 }));
  }, [calm, endY, last, line, shown]);
  const lineStyle = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: line.value }] }));

  return (
    <SoftCard style={{ paddingTop: 22, paddingBottom: 26, paddingHorizontal: 14 }}>
      <View style={{ height: y(bottom) }}>
        {hours.map((h) => (
          <View key={h} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: y(h) - 9, height: 18, flexDirection: 'row', alignItems: 'center' }}>
            <T size={13} lh={18} w="800" color={p.sub} maxFontSizeMultiplier={1.1} style={{ width: 46, fontVariant: ['tabular-nums'] }}>
              {hour(h)}
            </T>
            <View style={{ flex: 1, height: 1, backgroundColor: s.line }} />
          </View>
        ))}
        {papers.map((x) => {
          // Papers at the same hour stand side by side.
          const group = papers.filter((o) => o.id === x.id || clash(o, x));
          const lane = group.findIndex((o) => o.id === x.id);
          const off = !canBook(x, now) && !chosen.includes(x.id);
          return <Block key={x.id} paper={x} on={chosen.includes(x.id)} fixed={locked.includes(x.id)} off={off} top={y(startsAt(x))} height={y(endsAt(x)) - y(startsAt(x))} lane={lane} lanes={group.length} onPress={() => onToggle(x.id)} />;
        })}
        {mine.slice(1).map((x, i) => {
          const before = mine[i];
          const minutes = Math.round((startsAt(x) - endsAt(before)) / 60_000);
          const space = y(startsAt(x)) - y(endsAt(before));
          if (minutes <= 0 || space < 26) return null;
          return (
            <PopIn key={`${before.id}-${x.id}`} delay={250} style={{ position: 'absolute', left: LEFT + 12, top: y(endsAt(before)) + (space - 24) / 2 }} pointerEvents="none">
              <View style={{ height: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: 'center', backgroundColor: isDark() ? p.mintBg : '#dcf7e6' }}>
                <T size={13} lh={18} w="800" color={isDark() ? p.mintInk : '#0a5c2a'}>
                  {restWords(t, minutes)}
                </T>
              </View>
            </PopIn>
          );
        })}
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 40, right: 0, top: 2, height: 3, borderRadius: 2, backgroundColor: '#c2183f' }, lineStyle]}>
          <View style={{ position: 'absolute', right: 10, top: -1, height: 25, paddingHorizontal: 10, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, justifyContent: 'center', backgroundColor: '#c2183f' }}>
            <T size={13} lh={18} w="900" color="#ffffff">
              {t('mock.doneForDay')}
            </T>
          </View>
        </Animated.View>
      </View>
    </SoftCard>
  );
}

function Block({ paper, on, fixed, off, top, height, lane, lanes, onPress }: { paper: MockPaper; on: boolean; fixed: boolean; off: boolean; top: number; height: number; lane: number; lanes: number; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const language = useSettingsStore((s) => s.language);
  const run = useRun(520);
  const narrow = lanes > 1;
  const name = subjectName(paper, language);
  const times = t('mock.fromTo', { a: hour(paper.startsAt), b: hour(endsAt(paper)) });
  const drop = useAnimatedStyle(() => {
    const v = run.t.value;
    // Dropped onto the day; lifted off it.
    return on
      ? { transform: [{ translateY: kf(v, 520, [[0, -34], [55, 5], [75, -3], [100, 0]], EASE.inOut) }, { scaleX: kf(v, 520, [[0, 1.04], [55, 1.02], [100, 1]]) }, { scaleY: kf(v, 520, [[0, 1.04], [55, 0.94], [100, 1]]) }] }
      : { transform: [{ translateY: 0 }, { scaleX: kf(v, 520, [[0, 1.04], [50, 1]]) }, { scaleY: kf(v, 520, [[0, 1.04], [50, 1]]) }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, paddingLeft: LEFT, top, height, flexDirection: 'row', gap: 6 }, drop]} pointerEvents="box-none">
      {Array.from({ length: lane }, (_, i) => (
        <View key={i} pointerEvents="none" style={{ flex: 1 }} />
      ))}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`${name}, ${times}`}
        accessibilityState={{ checked: on, disabled: off || fixed }}
        accessibilityHint={off ? t('mock.tooLate') : undefined}
        disabled={off || fixed}
        onPress={() => {
          haptic.tap();
          run.play();
          onPress();
        }}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1, paddingLeft: 8, paddingRight: narrow ? 6 : 11, borderRadius: 16, borderWidth: 3, borderStyle: on ? 'solid' : 'dashed', borderColor: on ? K.violetEdge : isDark() ? '#4a4080' : '#cfc6f5', backgroundColor: on ? K.violet : p.card, opacity: off ? 0.55 : 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {narrow ? null : <SubjectPic subjectId={paper.subjectId} name={paper.subject} size={40} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={narrow ? 15 : 16} lh={20} w="900" color={on ? '#ffffff' : p.text} numberOfLines={1} adjustsFontSizeToFit={narrow} minimumFontScale={0.8}>
              {name}
            </T>
            <T size={14} lh={18} w="700" color={on ? '#ffffff' : p.sub} numberOfLines={1}>
              {off ? t('mock.stClosed') : narrow ? hour(paper.startsAt) : times}
            </T>
          </View>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: on ? '#FFC93C' : isDark() ? '#4a4080' : '#cfc6f5', backgroundColor: on ? '#FFC93C' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Ms name="check" size={17} color="#4a3700" /> : null}</View>
        </View>
      </Pressable>
      {Array.from({ length: lanes - 1 - lane }, (_, i) => (
        <View key={i} pointerEvents="none" style={{ flex: 1 }} />
      ))}
    </Animated.View>
  );
}

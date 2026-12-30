import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useRun, type Run } from '@/components/invite/run';
import { T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { bandOf } from '@/mock/after-plan';
import { isDark } from '@/theme';

const MS = 1700;
const TALL = 124;
const GAP = 7;
const PAD = 14;
const FACE = 40;

/** How many students had which marks. The student's picture drops on their own column; a tap on a column says it in words. */
export function MarksChart({ spread, max, mine, picked, onPick, avatar, width }: { spread: number[]; max: number; mine: number | null; picked: number; onPick: (i: number) => void; avatar: string | null; width: number }) {
  const t = useT();
  const p = kp();
  const run = useRun(MS, { auto: true });
  const most = Math.max(1, ...spread);
  const tall = (n: number) => (n === 0 ? 3 : Math.max(8, Math.round((n / most) * TALL)));
  const col = (width - PAD * 2 - GAP * 4) / 5;
  const total = spread.reduce((a, b) => a + b, 0);
  const drop = useAnimatedStyle(() => ({ opacity: kf(run.t.value, MS, [[44, 0], [52, 1]]), transform: [{ translateY: kf(run.t.value, MS, [[44, -190], [74, 0], [84, -14], [94, 0]], EASE.inOut) }] }));
  return (
    <SoftCard style={{ paddingTop: 54, paddingBottom: 12, paddingHorizontal: PAD }}>
      <View style={{ flexDirection: 'row', gap: GAP, alignItems: 'flex-end', height: TALL + 24, borderBottomWidth: 3, borderBottomColor: soft().lip }}>
        {spread.map((n, i) => {
          const [a, b] = bandOf(i, max);
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={t('mock.bandLine', { n, total, a, b })}
              accessibilityState={{ selected: picked === i }}
              onPress={() => {
                haptic.select();
                onPick(i);
              }}
              style={{ flex: 1, height: TALL + 24, justifyContent: 'flex-end', alignItems: 'center' }}
            >
              <T size={15} lh={21} w="900" color={picked === i || mine === i ? soft().ink : p.sub} maxFontSizeMultiplier={1.1}>
                {n}
              </T>
              <Column i={i} run={run} height={tall(n)} colour={mine === i ? '#7c4dff' : picked === i ? '#a68bff' : isDark() ? '#5b5380' : '#cfc6f5'} />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: GAP, marginTop: 6 }}>
        {spread.map((_, i) => {
          const [a, b] = bandOf(i, max);
          return (
            <T key={i} size={13} lh={18} center w={picked === i || mine === i ? '900' : '700'} color={picked === i || mine === i ? soft().ink : p.sub} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ flex: 1 }}>
              {a === b ? a : `${a}–${b}`}
            </T>
          );
        })}
      </View>
      {mine === null ? null : (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: PAD + mine * (col + GAP) + col / 2 - FACE / 2, top: 54 + TALL + 24 - 3 - tall(spread[mine]) - 21 - FACE - 10, alignItems: 'center' }, drop]}>
          <View style={{ borderRadius: FACE / 2, borderWidth: 3, borderColor: '#FFC93C' }}>
            <StudentAvatar id={avatar} size={FACE - 6} />
          </View>
          <View style={{ marginTop: -2, width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#FFC93C' }} />
        </Animated.View>
      )}
    </SoftCard>
  );
}

function Column({ i, run, height, colour }: { i: number; run: Run; height: number; colour: string }) {
  const at = i * 5;
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: kf(run.t.value, MS, [[at, 0], [at + 40, 1]], EASE.soft) }] }));
  return <Animated.View style={[{ width: '100%', height, borderTopLeftRadius: 9, borderTopRightRadius: 9, backgroundColor: colour, transformOrigin: '50% 100%' }, style]} />;
}

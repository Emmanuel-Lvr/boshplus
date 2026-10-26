import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { streakPoses } from '@/assets';
import { IntroHeader, IntroShell, IntroTitle } from '@/components/onboarding/IntroShell';
import { Icon } from '@/components/ui/Icon';
import { Float, PopIn, Pulse } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, game } from '@/theme';

/** The sample week: the first four days done, today (Friday) waiting for a tap, the weekend still to come. */
const TODAY = 4;

/** Intro 4 of 4: the daily streak, as a sample week the student can complete by tapping today. */
export default function IntroStreakScreen() {
  const router = useRouter();
  const t = useT();
  const [done, setDone] = useState(false);
  const letters = t('intro.streakWeek').split('');
  const flame = streakPoses[2];

  const markToday = () => {
    haptic.success();
    setDone(true);
  };

  const art = (
    <View className="w-full items-center gap-1">
      <View className="items-center justify-end" style={{ width: 200, height: 180 }}>
        <View className="absolute rounded-full bg-surface-container" style={{ left: 20, right: 20, bottom: 6, height: 120 }} />
        <Float duration={3400} tilt={0}>
          <Image source={flame.source} contentFit="contain" style={{ width: 176, height: 176 }} accessibilityLabel={t('intro.streakArt')} />
        </Float>
      </View>

      <View className="w-full gap-4 rounded-3xl bg-surface-container-lowest px-space-md py-[18px]" style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2.5">
            <View className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: '#FFF4EC' }}>
              <Icon name="local_fire_department" size={30} color={game.orange} />
            </View>
            <View accessible accessibilityLabel={`${done ? 5 : 4} ${t('intro.streakDays')}`}>
              <Text variant="display-hero" weight="900" style={{ fontSize: 32, lineHeight: 34, letterSpacing: -0.5 }}>
                {done ? 5 : 4}
              </Text>
              <Text variant="label-sm" className="text-on-surface-variant">
                {t('intro.streakDays')}
              </Text>
            </View>
          </View>
          {done ? (
            <PopIn>
              <View className="flex-row items-center gap-1 rounded-full px-3 py-1.5" style={{ backgroundColor: game.yellow, boxShadow: `0 3px 0 0 ${game['yellow-edge']}` }}>
                <Icon name="bolt" size={14} color={game.ink} />
                <Text variant="label-md" weight="900" style={{ color: game.ink }}>
                  +10 XP
                </Text>
              </View>
            </PopIn>
          ) : (
            // Shrinks and wraps on a narrow phone (the French is long) rather than running into the streak count.
            <View className="ml-2 shrink rounded-[14px] bg-surface-container px-3 py-1.5">
              <Text variant="label-sm" className="text-center text-on-surface-variant">
                {t('intro.streakNotYet')}
              </Text>
            </View>
          )}
        </View>

        <View className="flex-row justify-between">
          {letters.map((label, i) => {
            const isDone = i < TODAY || (i === TODAY && done);
            return (
              <View key={`${label}-${i}`} className="items-center gap-1.5">
                <Text variant="label-sm" weight={i === TODAY ? '900' : '800'} style={{ color: i === TODAY ? colors['on-surface'] : colors['on-surface-variant'], letterSpacing: 0 }}>
                  {label}
                </Text>
                {isDone ? (
                  i === TODAY ? (
                    <PopIn>
                      <DoneDay />
                    </PopIn>
                  ) : (
                    <DoneDay />
                  )
                ) : i === TODAY ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('intro.streakMark')} onPress={markToday} hitSlop={4}>
                    <Pulse>
                      <View className="h-[38px] w-[38px] items-center justify-center rounded-full" style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: game.orange, backgroundColor: '#FFF4EC' }}>
                        <Icon name="local_fire_department" size={18} color={game['orange-edge']} />
                      </View>
                    </Pulse>
                  </Pressable>
                ) : (
                  <View className="h-[38px] w-[38px] rounded-full bg-surface-container-low" style={{ borderWidth: 2, borderColor: colors['surface-container'] }} />
                )}
              </View>
            );
          })}
        </View>

        <View className="gap-2">
          <View className="flex-row items-baseline justify-between">
            <Text variant="label-md" weight="800">
              {t('intro.streakGoal')}
            </Text>
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              {done ? '20 / 20 XP' : '10 / 20 XP'}
            </Text>
          </View>
          <ProgressBar value={done ? 100 : 50} height={12} />
        </View>

        <View className="flex-row items-center gap-2.5 rounded-[14px] bg-surface-container-low px-3 py-2.5">
          <Icon name="ac_unit" size={20} color={colors.primary} />
          <Text variant="body-sm" className="flex-1 text-on-surface-variant">
            {t('intro.streakFreeze')}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <IntroShell
      header={<IntroHeader step={4} onBack={() => router.back()} />}
      art={art}
      title={<IntroTitle title={t('intro.streakTitle')} accent={t('intro.streakAccent')} accentColor={game['orange-edge']} />}
      body={t('intro.streakBody')}
      cta={t('intro.meetOllie')}
      onCta={() => router.push('/(auth)/journey')}
    />
  );
}

/** A finished day: an orange flame chip with a tick. */
function DoneDay() {
  return (
    <View className="h-[38px] w-[38px] items-center justify-center rounded-full" style={{ backgroundColor: game.orange, boxShadow: `0 3px 0 0 ${game['orange-edge']}` }}>
      <Icon name="check" size={20} color={game.ink} />
    </View>
  );
}

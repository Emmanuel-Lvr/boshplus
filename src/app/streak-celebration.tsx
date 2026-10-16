import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { Icon } from '@/components/ui/Icon';
import { Float, Glow, PopIn, Rise } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { STREAK_CELEBRATION_DAYS } from '@/lib/progress';
import { playSound } from '@/lib/sounds';
import { useUserStore } from '@/store/user';
import { colors } from '@/theme';

const WEEK = 7;
const FLAME = '#FFC93C';

/**
 * The full-screen moment for reaching a 5-day streak. Opened once, over the reward screen, by `FeedbackScreen`
 * (see `shouldCelebrateStreak`). Always a deep night-sky backdrop with light text, in light and dark mode alike.
 */
export default function StreakCelebrationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const name = useUserStore((s) => s.name);
  const days = STREAK_CELEBRATION_DAYS;
  // Opened from a link there may be nothing behind it to go back to: then it closes to the home tab.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    haptic.success();
    playSound('streak');
  }, []);

  return (
    <View accessibilityViewIsModal style={{ flex: 1 }}>
      <LinearGradient colors={['#1B1150', '#3A1C8F', '#7A2E8E', '#E0663A']} locations={[0, 0.45, 0.78, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <StatusBar style="light" />
      <ConfettiRain />

      <View style={{ flex: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 }} className="px-margin">
        <View className="flex-row justify-end">
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={close} className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.14)' }}>
            <Icon name="close" size={24} color="#FFFFFF" />
          </Pressable>
        </View>

        <View className="flex-1 items-center justify-center">
          {/* The number itself, on a glowing flame badge. */}
          <PopIn>
            <View className="items-center justify-center" style={{ width: 200, height: 200 }}>
              <Glow color="rgba(255,201,60,0.45)" size={170} style={{ position: 'absolute' }} />
              <View className="items-center justify-center rounded-full" style={{ width: 150, height: 150, backgroundColor: FLAME, borderWidth: 6, borderColor: 'rgba(255,255,255,0.85)' }}>
                <Icon name="local_fire_department" size={44} color={colors['on-secondary-fixed']} />
                <Text variant="display-hero" weight="900" style={{ color: '#251A00', lineHeight: 64, marginTop: -6 }}>
                  {days}
                </Text>
              </View>
            </View>
          </PopIn>

          <Rise delay={250}>
            <Text accessibilityRole="header" variant="headline-lg-mobile" weight="900" className="mt-2 text-center uppercase tracking-tight" style={{ color: '#FFFFFF' }}>
              {days}-Day Streak!
            </Text>
          </Rise>
          <Rise delay={380}>
            <Text variant="body-lg" className="mt-2 max-w-xs text-center" style={{ color: 'rgba(255,255,255,0.86)' }}>
              {`${days} days of studying in a row, ${name}. That's a real habit now - Ollie is proud of you!`}
            </Text>
          </Rise>

          {/* The week so far: five flames lit one after another, the rest still to come. */}
          <View accessibilityLabel={`${days} of ${WEEK} days this week`} className="mt-space-lg flex-row items-end gap-2">
            {Array.from({ length: WEEK }, (_, i) => {
              const lit = i < days;
              return (
                <PopIn key={i} delay={550 + i * 130}>
                  <View className="items-center gap-1">
                    <View
                      className="items-center justify-center rounded-full"
                      style={{
                        width: 38,
                        height: 38,
                        backgroundColor: lit ? FLAME : 'rgba(255,255,255,0.12)',
                        borderWidth: 2,
                        borderColor: lit ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.28)',
                        borderStyle: lit ? 'solid' : 'dashed',
                      }}
                    >
                      <Icon name={lit ? 'local_fire_department' : 'lock'} size={lit ? 22 : 16} color={lit ? '#251A00' : 'rgba(255,255,255,0.6)'} />
                    </View>
                    <Text variant="label-sm" weight="800" style={{ color: lit ? '#FFFFFF' : 'rgba(255,255,255,0.55)' }}>
                      {`D${i + 1}`}
                    </Text>
                  </View>
                </PopIn>
              );
            })}
          </View>
          <Rise delay={1500}>
            <Text variant="label-md" weight="800" className="mt-4 text-center" style={{ color: FLAME }}>
              {`${WEEK - days} more days to a full week`}
            </Text>
          </Rise>
        </View>

        <Float amplitude={5} tilt={3} style={{ alignSelf: 'center', marginBottom: -8 }}>
          <Image source={images.streak} contentFit="contain" accessibilityLabel="Ollie holding a streak flame" style={{ width: 120, height: 128 }} />
        </Float>
        <TactileButton
          label="Keep the fire burning"
          size="md"
          radius={14}
          labelWeight="900"
          onPress={close}
          bgColor={FLAME}
          fgColor="#251A00"
          edgeColor="#B07C00"
          trailingIcon="local_fire_department"
        />
      </View>
    </View>
  );
}

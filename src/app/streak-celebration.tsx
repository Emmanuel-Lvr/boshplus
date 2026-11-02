import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, BackHandler, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfettiRain } from '@/components/game/ConfettiRain';
import { StreakShareCard } from '@/components/share/ShareCard';
import { ShareCardButton } from '@/components/share/ShareCardButton';
import { MilestoneAnimation } from '@/components/game/MilestoneAnimation';
import { Rise } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { milestoneCopy, milestonePose, milestoneTheme, milestoneTier } from '@/data/streak-milestones';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { isStreakMilestone, STREAK_MILESTONE_STEP } from '@/lib/streak-milestones';

/** Keep Going (and Android back) wait this long, so a tap meant for the screen underneath does not close the moment unseen. */
const DISMISS_LOCK_MS = 900;

/**
 * The full-screen moment for a streak milestone (5, 10, 15 … days), after the milestone designs: each milestone in its own
 * colours with one of Ollie's twelve poses. Opened once per milestone, over the reward screen, by `FeedbackScreen` after the
 * milestone was claimed (see src/lib/streak-milestones.ts). The look comes from src/data/streak-milestones.ts.
 */
export default function StreakCelebrationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useT();
  const { days: daysParam } = useLocalSearchParams<{ days?: string }>();
  const days = Number(daysParam);
  const valid = isStreakMilestone(days);
  const [unlocked, setUnlocked] = useState(false);

  // Back to the screen it opened over (the reward); opened from a link with nothing behind it, to the home tab.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const shownDays = valid ? days : STREAK_MILESTONE_STEP;
  const theme = milestoneTheme(shownDays);
  const tier = milestoneTier(shownDays);
  const copy = milestoneCopy(shownDays);
  const pose = milestonePose(shownDays);

  useEffect(() => {
    if (!valid) return;
    haptic.success();
    playSound(tier.fanfare ? 'levelUp' : 'streak');
    AccessibilityInfo.announceForAccessibility(`${days} day streak! ${copy.headline} ${copy.title}`);
    const timers = [setTimeout(() => setUnlocked(true), DISMISS_LOCK_MS)];
    // The big ones land twice.
    if (tier.fanfare) timers.push(setTimeout(() => haptic.success(), 450));
    return () => timers.forEach(clearTimeout);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Android back: ignored while the moment is arriving, then the same as Keep Going.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (unlocked) close();
      return true;
    });
    return () => sub.remove();
  });

  // A stale or hand-made link with no real milestone: nothing to celebrate.
  useEffect(() => {
    if (!valid) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid]);
  if (!valid) return null;

  return (
    <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: theme.background[1] }}>
      <StatusBar style="light" />
      <LinearGradient colors={theme.background} locations={[0, 0.5, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <ConfettiRain count={tier.confetti} bursts={tier.bursts} />

      {/* Centred when it fits; on a short phone it scrolls instead of running into the button. Edge to edge, so the glow
          and the rays are never cut off by the scroll area's own bounds. */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16 }}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <MilestoneAnimation days={days} theme={theme} tier={tier} pose={pose} />

        <Rise delay={620}>
          <Text accessibilityRole="header" variant="headline-lg-mobile" weight="900" className="mt-3 text-center" style={{ color: '#FFFFFF', fontSize: 32, lineHeight: 38, textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6 }}>
            {copy.headline}
          </Text>
        </Rise>
        <Rise delay={720}>
          <Text variant="body-lg" weight="700" className="mt-1 max-w-xs text-center" style={{ color: 'rgba(255,255,255,0.92)', fontSize: 19, lineHeight: 26 }}>
            {copy.title}
          </Text>
        </Rise>
      </ScrollView>

      <View className="gap-space-sm px-margin" style={{ paddingBottom: insets.bottom + 20 }}>
        {/* Quieter than Keep Going, which stays the one main button. */}
        <ShareCardButton
          label={t('share.streak')}
          size="md"
          height={44}
          edgeSize={3}
          radius={16}
          labelWeight="800"
          bgColor="rgba(255,255,255,0.14)"
          fgColor="#FFFFFF"
          edgeColor="rgba(0,0,0,0.25)"
          card={<StreakShareCard days={days} />}
          cardLabel={t('share.streak.a11y', { n: days })}
        />
        <TactileButton
          label="Keep Going"
          size="md"
          radius={16}
          labelWeight="900"
          // Early taps are ignored rather than greying the button out, so it never flickers.
          onPress={() => unlocked && close()}
          bgColor={theme.ribbonBottom}
          fgColor={theme.buttonInk}
          edgeColor={theme.ribbonFold}
          trailingIcon="local_fire_department"
        />
      </View>
    </View>
  );
}

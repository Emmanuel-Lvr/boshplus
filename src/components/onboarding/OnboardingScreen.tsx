import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { Bar, Bob, Btn, Foot, IconBtn, KPill, LinkBtn, Row, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { useCountUp } from '@/components/ui/motion';
import { JOURNEY_ROUTE, journeyPercent, type JourneyScreen } from '@/data/onboarding';
import { useDraftPath, useOnboardingStore, useSetupXp } from '@/store/onboarding';

export interface OnboardingScreenProps {
  step: JourneyScreen;
  children: ReactNode;
  onContinue: () => void;
  canContinue?: boolean;
  continueLabel?: string;
  /** What Skip does on this step (default: jump to the subjects step). */
  onSkip?: () => void;
  /** A line shown just above the Continue button (the subjects step counts what is picked). */
  footerNote?: ReactNode;
}

/**
 * The journey header's row (boards "Setup"): back, Ollie with the running setup XP, and Skip. Used by every journey screen,
 * account creation included, so the whole flow reads as one. Having it on screen also records the step to resume at.
 */
export function OnboardingHeader({ step, onSkip }: { step: JourneyScreen; onSkip?: () => void }) {
  const router = useRouter();
  const xp = useCountUp(useSetupXp(), 500);
  const draftPath = useDraftPath();
  const setAt = useOnboardingStore((s) => s.setAt);
  // Braces matter: the saved store's setter returns a promise, which must not be taken for a clean-up function.
  useFocusEffect(
    useCallback(() => {
      setAt(step);
    }, [setAt, step]),
  );
  // Skipping is only possible once the academic path is decided: everything after it is optional. Account creation is not.
  const canSkip = draftPath && step !== 'path' && step !== 'level' && step !== 'account';

  return (
    <>
      <IconBtn icon="arrow_back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/journey'))} />
      <Row gap={8}>
        <View accessible accessibilityLabel="Professor Ollie" style={{ width: 32, height: 32, borderRadius: 16, overflow: 'hidden' }}>
          <Image source={images.mascotAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} />
        </View>
        <KPill xp icon="bolt" label={`${xp} XP`} accessibilityLabel={`${xp} setup XP earned`} />
      </Row>
      {canSkip ? (
        <LinkBtn label="Skip" color={kp().sub} accessibilityLabel="Skip the rest of personalisation" onPress={onSkip ?? (() => router.push(JOURNEY_ROUTE.subjects as never))} />
      ) : (
        <View style={{ minHeight: 44, minWidth: 44 }} />
      )}
    </>
  );
}

/** The strip under the journey header: a percent-based progress bar ("steps differ per path, so no fixed dots"). */
export function OnboardingProgress({ step }: { step: JourneyScreen }) {
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const percent = journeyPercent(step, { family, level, status });
  return (
    <Row gap={10} style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
      <View style={{ flex: 1 }}>
        <Bar value={percent} accessibilityLabel={`Setup ${percent}% done`} />
      </View>
      <T k="tag" color={kp().mute}>
        {`${percent}%`}
      </T>
    </Row>
  );
}

/** Shell shared by the personalisation screens: the journey header and progress, the content, and a sticky Continue bar. */
export function OnboardingScreen({ step, children, onContinue, canContinue = true, continueLabel = 'Continue', onSkip, footerNote }: OnboardingScreenProps) {
  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<OnboardingHeader step={step} onSkip={onSkip} />}
      belowHeader={<OnboardingProgress step={step} />}
      footer={
        <Foot>
          <View style={{ width: '100%', maxWidth: 448, alignSelf: 'center' }}>
            {footerNote}
            <Btn tone={canContinue ? 'primary' : 'off'} label={continueLabel} trailingIcon="arrow_forward" disabled={!canContinue} onPress={onContinue} />
          </View>
        </Foot>
      }
      bottomPad={24}
    >
      <View style={{ width: '100%', maxWidth: 448, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 12 }}>{children}</View>
    </Screen>
  );
}

/** Ollie in a small violet pill at the top of a setup step, with a title and one line. */
export function OllieStrip({ title, body }: { title: string; body: string }) {
  const p = kp();
  return (
    <View accessible accessibilityLabel={`Professor Ollie: ${title}. ${body}`} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 999, backgroundColor: p.violetBg, maxWidth: '100%' }}>
      <Bob>
        <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 32, height: 32, borderRadius: 16 }} />
      </Bob>
      <View style={{ flexShrink: 1 }}>
        <T k="sm" w="900">
          {title}
        </T>
        <T k="sm" color={p.sub}>
          {body}
        </T>
      </View>
    </View>
  );
}

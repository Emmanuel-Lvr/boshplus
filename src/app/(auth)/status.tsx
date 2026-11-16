import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Col, Note, T, kp, type Tone } from '@/components/kit';
import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { OllieStrip, OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { levelStatuses, nextJourneyRoute } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import type { ArtName } from '@/components/ui/ArtIcon';

const STATUS_TONES: Tone[] = ['blue', 'orange', 'mint', 'gold'];

export default function LevelStatusScreen() {
  const router = useRouter();
  const status = useOnboardingStore((s) => s.status);
  const setStatus = useOnboardingStore((s) => s.setStatus);
  const earn = useOnboardingStore((s) => s.earn);

  return (
    <OnboardingScreen
      step="status"
      canContinue={status !== null}
      onContinue={() => router.push(nextJourneyRoute('status', { family: 'gce', level: 'a', status }) as never)}
    >
      <Col gap={14}>
        <OllieStrip title="Hey there!" body="Let’s dial in your personalized track" />
        <Col gap={6}>
          <T k="h1" accessibilityRole="header">
            Where are you right now?
          </T>
          <T k="b" color={kp().sub}>
            We adapt your study plan whether you have months or weeks left.
          </T>
        </Col>

        <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
          {levelStatuses.map((st, n) => (
            <ChoiceCard
              key={st.id}
              index={n}
              selected={status === st.id}
              onPress={() => {
                setStatus(st.id);
                earn('status');
              }}
              icon={st.icon}
              art={`stage-${st.id}` as ArtName}
              tone={STATUS_TONES[n % STATUS_TONES.length]}
              title={st.title}
              description={st.blurb}
              xp="inline"
            />
          ))}
        </View>

        <Note icon="favorite" iconColor={kp().violetInk}>
          No pressure: Ollie customizes your revision velocity and daily targets accordingly.
        </Note>
      </Col>
    </OnboardingScreen>
  );
}

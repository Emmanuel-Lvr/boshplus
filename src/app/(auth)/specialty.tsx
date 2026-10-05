import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { getSpecializations, pathInfo } from '@/academic';
import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { Text } from '@/components/ui/Text';
import { nextJourneyRoute } from '@/data/onboarding';
import { useDraftPath, useOnboardingStore } from '@/store/onboarding';

/** HND / BTS only: which programme the student is on. The subject list that follows is filtered by it. */
export default function SpecialtyScreen() {
  const router = useRouter();
  const path = useDraftPath();
  const family = useOnboardingStore((s) => s.family);
  const specialization = useOnboardingStore((s) => s.specialization);
  const setSpecialization = useOnboardingStore((s) => s.setSpecialization);
  const earn = useOnboardingStore((s) => s.earn);

  const options = path ? getSpecializations(path) : [];

  return (
    <OnboardingScreen
      step="specialty"
      canContinue={specialization !== null}
      onContinue={() => router.push(nextJourneyRoute('specialty', { family, level: null, status: null }) as never)}
    >
      <View className="mb-space-md gap-1.5">
        <Text variant="headline-md" className="tracking-tight">
          What&apos;s your {path ? pathInfo(path).short : ''} programme?
        </Text>
        <Text variant="body-md" className="text-on-surface-variant">
          Ollie will match your subjects, questions and explanations to your programme.
        </Text>
      </View>

      <View accessibilityRole="radiogroup" className="gap-3">
        {options.map((o) => (
          <ChoiceCard
            key={o.id}
            selected={specialization === o.id}
            onPress={() => {
              setSpecialization(o.id);
              earn('specialty');
            }}
            icon={o.icon}
            title={o.title}
            description={o.blurb}
            xp="inline"
          />
        ))}
      </View>
    </OnboardingScreen>
  );
}

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { pathInfo } from '@/academic';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { SpecialtyPicker } from '@/components/onboarding/SpecialtyPicker';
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
          Search the official list. Ollie will match your questions and explanations to your programme.
        </Text>
      </View>

      {path ? (
        <SpecialtyPicker
          path={path}
          selected={specialization}
          onSelect={(id) => {
            setSpecialization(id);
            earn('specialty');
          }}
        />
      ) : null}
    </OnboardingScreen>
  );
}

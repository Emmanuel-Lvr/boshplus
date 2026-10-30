import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { pathInfo, sanitizeSubjects } from '@/academic';
import { SubjectCard } from '@/components/onboarding/SubjectCard';
import { describeSubjectContent } from '@/content/availability';
import { AVATAR_ROUTE, subjectsForDraft } from '@/data/onboarding';
import { getOnboardingDraft, useDraftPath, useOnboardingStore } from '@/store/onboarding';
import { colors } from '@/theme';

/** The last personalisation step: the subjects of the path chosen earlier. Choosing a picture, then account creation, follow. */
export default function SubjectsScreen() {
  const router = useRouter();
  const specialization = useOnboardingStore((s) => s.specialization);
  const path = useDraftPath();
  // Only the subjects of the academic path chosen earlier are offered. Nothing is preselected.
  const available = subjectsForDraft(getOnboardingDraft());
  const [selected, setSelected] = useState<string[]>(() => sanitizeSubjects(path ?? 'GCE_OL', getOnboardingDraft().subjects, specialization ?? undefined));

  const toggle = (id: string) => {
    Haptics.selectionAsync();
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  const finish = () => {
    useOnboardingStore.getState().setSubjects(path ? sanitizeSubjects(path, selected, specialization ?? undefined) : []);
    router.push(AVATAR_ROUTE as never);
  };

  return (
    <OnboardingScreen
      step="subjects"
      canContinue={selected.length > 0}
      onContinue={finish}
      onSkip={finish}
      footerNote={
        <View className="mb-space-sm flex-row items-center gap-1.5 px-1">
          <Pulse>
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.primary }} />
          </Pulse>
          <Text variant="label-md" weight="800">
            {selected.length} {selected.length === 1 ? 'subject' : 'subjects'} selected
          </Text>
        </View>
      }
    >
      <View className="mb-space-md gap-1">
        <Text variant="headline-md" className="tracking-tight">
          Choose your subjects
        </Text>
        <Text variant="body-md" className="text-on-surface-variant">
          Select at least 1 subject to personalize your daily quests and mock tests. Only your own exam&apos;s subjects are listed.
        </Text>
      </View>
      <View className="gap-3">
        {available.map((s, n) => (
          <SubjectCard key={s.id} index={n} subject={s} blurb={describeSubjectContent(s)} tag={path ? pathInfo(path).short : undefined} selected={selected.includes(s.id)} onToggle={() => toggle(s.id)} />
        ))}
      </View>
    </OnboardingScreen>
  );
}

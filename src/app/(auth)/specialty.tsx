import { useRouter } from 'expo-router';

import { getSpecialization, pathInfo } from '@/academic';
import { programmeArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { SpecialtyPicker } from '@/components/onboarding/SpecialtyPicker';
import { useSetupFx } from '@/components/setup/fx';
import { SetupFrame } from '@/components/setup/SetupFrame';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { nextJourneyRoute } from '@/data/onboarding';
import { useT } from '@/i18n';
import { useDraftPath, useOnboardingStore } from '@/store/onboarding';

function Picker() {
  const fx = useSetupFx();
  const path = useDraftPath();
  const specialization = useOnboardingStore((s) => s.specialization);
  if (!path) return null;
  return (
    <SpecialtyPicker
      path={path}
      selected={specialization}
      xpBadge={false}
      onSelect={(id, from) => {
        const s = useOnboardingStore.getState();
        const first = !s.earnedSteps.includes('specialty');
        s.setSpecialization(id);
        s.earn('specialty');
        const art = getSpecialization(path, id) ? programmeArt(id) : undefined;
        fx?.fly({ from, to: 'level', look: { source: art ?? ICON_ART['icon-syllabus'], size: 38 }, earned: first, emote: ['icon-syllabus', '#0f766e'] });
      }}
    />
  );
}

/** Setup (HND, BTS): which programme. Its picture flies onto the card; the subject list that follows is filtered by it. */
export default function SpecialtyScreen() {
  const router = useRouter();
  const t = useT();
  const path = useDraftPath();
  const family = useOnboardingStore((s) => s.family);
  const specialization = useOnboardingStore((s) => s.specialization);
  const paid = useOnboardingStore((s) => s.earnedSteps.includes('specialty'));

  return (
    <SetupFrame
      step="specialty"
      pose={images.books}
      eyebrow={t('setup.spec.eyebrow')}
      xp={!paid}
      title={[t('setup.spec.t1', { exam: path ? pathInfo(path).short : '' }), t('setup.spec.t2', { exam: path ? pathInfo(path).short : '' })]}
      active="level"
      cta={{ label: t('setup.continue'), offLabel: t('setup.spec.off'), on: specialization !== null, onPress: () => router.push(nextJourneyRoute('specialty', { family, level: null, status: null }) as never) }}
    >
      <Picker />
    </SetupFrame>
  );
}

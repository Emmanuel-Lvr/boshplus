import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ACADEMIC_PATHS, getSpecializations, getSubjectsForAcademicPath, pathInfo, sanitizeSubjects, type AcademicPath } from '@/academic';
import { changeAcademicPath } from '@/academic/switch';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { SubjectCard } from '@/components/onboarding/SubjectCard';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { describeSubjectContent } from '@/content/availability';
import { useAcademicProfile, useAcademicStore } from '@/store/academic';
import { colors } from '@/theme';

type Step = 'path' | 'specialty' | 'subjects' | 'confirm';

const PATH_BLURB: Record<AcademicPath, string> = {
  GCE_OL: 'Forms 1 to 5 syllabus and O Level past papers',
  GCE_AL: 'Lower & Upper Sixth syllabus and A Level past papers',
  HND: 'Higher National Diploma programmes and past papers',
  BTS: 'Brevet de Technicien Supérieur programmes and past papers',
};

/**
 * Two flows in one screen. `?mode=subjects` only edits the subjects of the current path. Otherwise the
 * student picks a new path, a programme (HND / BTS), subjects for that path, and confirms: the switch
 * is then a single `changeAcademicPath` call that rebuilds everything for the new path.
 */
export default function ChangePathScreen() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const current = useAcademicProfile();
  const subjectsOnly = mode === 'subjects';

  const [step, setStep] = useState<Step>(subjectsOnly ? 'subjects' : 'path');
  const [path, setPath] = useState<AcademicPath>(current.path);
  const [specialization, setSpecialization] = useState<string | undefined>(current.specialization);
  const [subjects, setSubjects] = useState<string[]>(current.subjects);

  const info = pathInfo(path);
  const changed = path !== current.path;
  const available = getSubjectsForAcademicPath(path, specialization);

  const pickPath = (next: AcademicPath) => {
    if (next === path) return;
    setPath(next);
    // Programme and subjects of the old path make no sense on the new one.
    setSpecialization(next === current.path ? current.specialization : undefined);
    setSubjects(next === current.path ? current.subjects : []);
  };
  const pickSpecialization = (id: string) => {
    setSpecialization(id);
    setSubjects((s) => sanitizeSubjects(path, s, id));
  };
  const toggleSubject = (id: string) => setSubjects((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const next = () => {
    if (step === 'path') setStep(info.hasSpecialization ? 'specialty' : 'subjects');
    else if (step === 'specialty') setStep('subjects');
    else if (step === 'subjects') {
      if (subjectsOnly) {
        useAcademicStore.getState().setSubjects(subjects);
        router.back();
      } else setStep('confirm');
    }
  };
  const back = () => {
    if (step === 'confirm') setStep('subjects');
    else if (step === 'subjects') {
      if (subjectsOnly) router.back();
      else setStep(info.hasSpecialization ? 'specialty' : 'path');
    }
    else if (step === 'specialty') setStep('path');
    else router.back();
  };

  const confirm = () => {
    changeAcademicPath({
      path,
      specialization: info.hasSpecialization ? specialization : undefined,
      subjects,
      // Only what still makes sense on the new path carries over: an exam date for another exam does not.
      year: changed ? undefined : current.year,
      status: changed ? undefined : current.status,
      examDate: changed ? undefined : current.examDate,
      studyGoal: changed ? undefined : current.studyGoal,
    });
    // Back to a fresh Home: the tab navigator was re-keyed by the change, so every tab shows the new path.
    router.dismissAll();
    router.replace('/(tabs)');
  };

  const canNext =
    step === 'path' ? true : step === 'specialty' ? !!specialization : step === 'subjects' ? subjects.length > 0 || subjectsOnly : true;
  const title = subjectsOnly ? 'Edit subjects' : 'Change Academic Path';

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title={title} />}
      bottomPad={24}
      footer={
        <View className="w-full max-w-[640px] gap-2 self-center px-gutter py-space-md">
          {step === 'confirm' ? (
            <TactileButton label={`Switch to ${info.short}`} labelWeight="800" radius={12} trailingIcon="check" onPress={confirm} />
          ) : (
            <TactileButton label={step === 'subjects' && subjectsOnly ? 'Save subjects' : 'Continue'} labelWeight="800" radius={12} trailingIcon="arrow_forward" disabled={!canNext} onPress={next} />
          )}
          {step !== 'path' && !subjectsOnly ? (
            <TactileButton label="Back" tone="soft" size="md" labelWeight="700" onPress={back} />
          ) : null}
        </View>
      }
    >
      <View className="gap-space-md px-gutter pt-space-md">
        {step === 'path' ? (
          <>
            <View className="gap-1">
              <Text variant="headline-md">What are you preparing for?</Text>
              <Text variant="body-md" className="text-on-surface-variant">
                BoshPlus shows one academic path at a time. Switching replaces everything in the app with the new path.
              </Text>
            </View>
            <View accessibilityRole="radiogroup" className="gap-3">
              {ACADEMIC_PATHS.map((p) => (
                <ChoiceCard key={p} selected={path === p} onPress={() => pickPath(p)} icon={pathInfo(p).icon} title={pathInfo(p).label} tag={p === current.path ? 'Current' : undefined} description={PATH_BLURB[p]} />
              ))}
            </View>
          </>
        ) : null}

        {step === 'specialty' ? (
          <>
            <View className="gap-1">
              <Text variant="headline-md">What&apos;s your {info.short} programme?</Text>
              <Text variant="body-md" className="text-on-surface-variant">
                Your subjects are matched to your programme.
              </Text>
            </View>
            <View accessibilityRole="radiogroup" className="gap-3">
              {getSpecializations(path).map((o) => (
                <ChoiceCard key={o.id} selected={specialization === o.id} onPress={() => pickSpecialization(o.id)} icon={o.icon} title={o.title} description={o.blurb} />
              ))}
            </View>
          </>
        ) : null}

        {step === 'subjects' ? (
          <>
            <View className="gap-1">
              <Text variant="headline-md">{subjectsOnly ? 'Your subjects' : `Choose your ${info.short} subjects`}</Text>
              <Text variant="body-md" className="text-on-surface-variant">
                {changed ? 'Your old subjects are cleared. Pick the ones you study on your new path.' : 'Only subjects of your current path are listed.'}
              </Text>
            </View>
            <View className="gap-3">
              {available.map((s) => (
                <SubjectCard key={s.id} subject={s} blurb={describeSubjectContent(s)} tag={info.short} selected={subjects.includes(s.id)} onToggle={() => toggleSubject(s.id)} />
              ))}
            </View>
          </>
        ) : null}

        {step === 'confirm' ? (
          <>
            <View className="gap-1">
              <Text variant="headline-md">Switch to {info.label}?</Text>
              <Text variant="body-md" className="text-on-surface-variant">
                {changed ? `From ${pathInfo(current.path).label}.` : 'Your path stays the same.'}
              </Text>
            </View>
            <View className="gap-2.5 rounded-xl bg-surface-container-low p-space-md">
              {[
                `Home, Learn, Practice, Past Papers, Community and the AI tutor switch to ${info.short} only.`,
                `${pathInfo(current.path).short} bookmarks, unfinished papers and downloaded PDFs are removed from this device.`,
                'Your XP, level and streak stay. Your scores for the old path are kept in case you come back.',
                'Your study plan is rebuilt for the new path. Set your exam date again in Academic Profile.',
              ].map((line) => (
                <View key={line} className="flex-row items-start gap-2.5">
                  <Icon name="check_circle" size={18} color={colors.primary} />
                  <Text variant="body-sm" className="flex-1 text-on-surface-variant">
                    {line}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

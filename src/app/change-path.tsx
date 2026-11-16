import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { images } from '@/assets';
import { Bob, Btn, Col, Foot, KCard, Ms, Note, Row, T, kp, type Tone } from '@/components/kit';

import { ACADEMIC_PATHS, getSubjectsForAcademicPath, pathInfo, sanitizeSubjects, type AcademicPath } from '@/academic';
import { changeAcademicPath } from '@/academic/switch';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { PATH_LOGO } from '@/components/onboarding/boardLogos';
import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { SpecialtyPicker } from '@/components/onboarding/SpecialtyPicker';
import { SubjectCard } from '@/components/onboarding/SubjectCard';

import { describeSubjectContent } from '@/content/availability';
import { useAcademicProfile, useAcademicStore } from '@/store/academic';

type Step = 'path' | 'specialty' | 'subjects' | 'confirm';
const PATH_TONE: Record<AcademicPath, Tone> = { GCE_OL: 'blue', GCE_AL: 'violet', HND: 'orange', BTS: 'teal' };

const PATH_BLURB: Record<AcademicPath, string> = {
  GCE_OL: 'Forms 1 to 5 syllabus and O Level practice papers',
  GCE_AL: 'Lower & Upper Sixth syllabus and A Level practice papers',
  HND: 'Higher National Diploma programmes and practice papers',
  BTS: 'Brevet de Technicien Supérieur programmes and practice papers',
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
        <Foot>
          <Row gap={10} style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
            {step !== 'path' && !subjectsOnly ? <Btn tone="ghost" label="Back" onPress={back} style={{ width: 104 }} /> : null}
            {step === 'confirm' ? (
              <Btn flex label={`Switch to ${info.short}`} trailingIcon="check" onPress={confirm} />
            ) : (
              <Btn flex tone={canNext ? 'primary' : 'off'} label={step === 'path' && changed ? `Switch to ${info.short}` : step === 'subjects' && subjectsOnly ? 'Save subjects' : 'Continue'} trailingIcon="arrow_forward" disabled={!canNext} onPress={next} />
            )}
          </Row>
        </Foot>
      }
    >
      <View style={{ gap: 16, paddingHorizontal: 16, paddingTop: 12 }}>
        {step === 'path' ? (
          <>
            <Row gap={12} top>
              <Bob>
                <Image source={images.thinking} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors />
              </Bob>
              <Col gap={4} f1>
                <T k="h2" accessibilityRole="header">
                  What are you preparing for?
                </T>
                <T k="sm" color={kp().sub}>
                  Pick your exam. BoshPlus will show only the lessons, papers and practice for it.
                </T>
              </Col>
            </Row>
            <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
              {ACADEMIC_PATHS.map((p) => (
                <ChoiceCard key={p} selected={path === p} onPress={() => pickPath(p)} icon={pathInfo(p).icon} tone={PATH_TONE[p]} logo={PATH_LOGO[p]} title={pathInfo(p).label} tag={p === current.path ? 'Current' : undefined} description={PATH_BLURB[p]} />
              ))}
            </View>
            <Note icon="info">Next I will ask for your subjects. Switching replaces everything in the app with the new path, and you can change it again later from your profile.</Note>
          </>
        ) : null}

        {step === 'specialty' ? (
          <>
            <Col gap={4}>
              <T k="h2" accessibilityRole="header">What&apos;s your {info.short} programme?</T>
              <T k="b" color={kp().sub}>
                Search the official list. Ollie sticks to your programme.
              </T>
            </Col>
            <SpecialtyPicker path={path} selected={specialization} onSelect={pickSpecialization} />
          </>
        ) : null}

        {step === 'subjects' ? (
          <>
            <Col gap={4}>
              <T k="h2" accessibilityRole="header">{subjectsOnly ? 'Your subjects' : `Choose your ${info.short} subjects`}</T>
              <T k="b" color={kp().sub}>
                {changed ? 'Your old subjects are cleared. Pick the ones you study on your new path.' : 'Only subjects of your current path are listed.'}
              </T>
            </Col>
            <View style={{ gap: 12 }}>
              {available.map((s) => (
                <SubjectCard key={s.id} subject={s} blurb={describeSubjectContent(s)} tag={info.short} selected={subjects.includes(s.id)} onToggle={() => toggleSubject(s.id)} />
              ))}
            </View>
          </>
        ) : null}

        {step === 'confirm' ? (
          <>
            <Col gap={4}>
              <T k="h2" accessibilityRole="header">Switch to {info.label}?</T>
              <T k="b" color={kp().sub}>
                {changed ? `From ${pathInfo(current.path).label}.` : 'Your path stays the same.'}
              </T>
            </Col>
            <KCard style={{ gap: 10 }}>
              {[
                `Home, Learn, Practice, Papers, Community and the AI tutor switch to ${info.short} only.`,
                `${pathInfo(current.path).short} bookmarks, unfinished papers and downloaded PDFs are removed from this device.`,
                'Your XP, level and streak stay. Your scores for the old path are kept in case you come back.',
                'Your study plan is rebuilt for the new path. Set your exam date again in Academic Profile.',
              ].map((line) => (
                <Row key={line} gap={10} top>
                  <Ms name="check_circle" fill size={20} color={kp().primary} />
                  <T k="sm" color={kp().sub} style={{ flex: 1 }}>
                    {line}
                  </T>
                </Row>
              ))}
            </KCard>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

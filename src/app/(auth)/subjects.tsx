import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { pathInfo, sanitizeSubjects, subjectTheme, type Subject } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { Col, Ico, K, KPill, Pop, Row, T, kp } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { describeSubjectContent } from '@/content/availability';
import { AVATAR_ROUTE, SETUP_STEP_XP, subjectsForDraft } from '@/data/onboarding';
import { getOnboardingDraft, useDraftPath, useOnboardingStore } from '@/store/onboarding';

/** One subject as a square tile in the grid (boards "Setup · Subjects"): its picture or icon, name and code, a tick once picked. */
function SubjectTile({ subject, selected, onToggle }: { subject: Subject; selected: boolean; onToggle: () => void }) {
  const p = kp();
  const theme = subjectTheme(subject.key);
  const art = subjectArt(subject.id);
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={subject.code ? `${subject.name}, code ${subject.code}` : subject.name} onPress={onToggle} style={{ flexBasis: '30%', flexGrow: 1, maxWidth: '33%' }}>
      {({ pressed }) => (
        <View
          style={{
            // Fills its row, so tiles with a one-line name are as tall as their neighbours.
            flexGrow: 1,
            minHeight: 132,
            alignItems: 'center',
            gap: 6,
            paddingTop: 14,
            paddingBottom: 10,
            paddingHorizontal: 6,
            borderRadius: 20,
            borderWidth: 2,
            borderColor: selected ? K.blue : p.line,
            backgroundColor: selected ? p.tint : p.card,
            marginBottom: pressed ? 0 : 4,
            transform: [{ translateY: pressed ? 4 : 0 }],
            boxShadow: pressed ? undefined : `0 4px 0 0 ${selected ? K.blueEdge : p.line}`,
          }}
        >
          {art ? (
            <Image source={art} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
          ) : (
            <Ico bg={theme.tint} fg={theme.color} icon={subject.icon} />
          )}
          <T k="sm" w="800" center numberOfLines={3}>
            {subject.name}
          </T>
          {subject.code ? (
            <T k="tag" color={p.mute}>
              {subject.code}
            </T>
          ) : null}
          {selected ? (
            <Pop style={{ position: 'absolute', top: 6, right: 6 }}>
              <GameIcon name="check_circle" size={20} />
            </Pop>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/** The last personalisation step: the subjects of the path chosen earlier. Choosing a picture, then account creation, follow. */
export default function SubjectsScreen() {
  const router = useRouter();
  const p = kp();
  const specialization = useOnboardingStore((s) => s.specialization);
  const path = useDraftPath();
  // Only the subjects of the academic path chosen earlier are offered. Nothing is preselected.
  const available = subjectsForDraft(getOnboardingDraft());
  const [selected, setSelected] = useState<string[]>(() => sanitizeSubjects(path ?? 'GCE_OL', getOnboardingDraft().subjects, specialization ?? undefined));
  const [last, setLast] = useState<string | null>(null);

  const toggle = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setLast(id);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  const finish = () => {
    useOnboardingStore.getState().setSubjects(path ? sanitizeSubjects(path, selected, specialization ?? undefined) : []);
    router.push(AVATAR_ROUTE as never);
  };
  const hint = available.find((s) => s.id === last) ?? available.find((s) => selected.includes(s.id)) ?? available[0];
  const n = selected.length;

  return (
    <OnboardingScreen step="subjects" canContinue={n > 0} continueLabel={n > 0 ? 'Continue' : 'Pick at least 1 subject'} onContinue={finish} onSkip={finish}>
      <Col gap={14}>
        <Col gap={6}>
          <T k="h1" accessibilityRole="header">
            Choose your subjects
          </T>
          <T k="b" color={p.sub}>
            Select at least 1 subject to personalise your daily quests and mock tests. Only your own exam’s subjects are listed.
          </T>
        </Col>

        <Row between accessibilityLiveRegion="polite">
          <Row gap={8}>
            {n > 0 ? <KPill lg tone="blue" icon="check_circle" label={n === 1 ? '1 subject picked' : `${n} subjects picked`} style={{ alignSelf: 'center' }} /> : <KPill lg tone="grey" label="No subjects picked yet" style={{ alignSelf: 'center' }} />}
            {path ? <KPill upper tone="grey" label={pathInfo(path).short} style={{ alignSelf: 'center' }} /> : null}
          </Row>
          {n > 0 ? (
            <Pop>
              <KPill xp icon="bolt" label={`+${SETUP_STEP_XP} XP`} />
            </Pop>
          ) : null}
        </Row>

        {hint ? (
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 18, backgroundColor: p.violetBg }}>
            <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 32, height: 32, borderRadius: 16 }} accessibilityIgnoresInvertColors />
            <T k="sm" style={{ flex: 1 }}>
              <T k="sm" w="900">
                {hint.name}
              </T>
              <T k="sm" color={p.sub}>
                {` · ${describeSubjectContent(hint)}`}
              </T>
            </T>
          </View>
        ) : null}

        <View accessibilityRole="list" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {available.map((s) => (
            <SubjectTile key={s.id} subject={s} selected={selected.includes(s.id)} onToggle={() => toggle(s.id)} />
          ))}
        </View>
      </Col>
    </OnboardingScreen>
  );
}

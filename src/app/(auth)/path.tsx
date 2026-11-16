import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Col, KCard, KPill, Row, T, kp, type Tone } from '@/components/kit';
import { FAMILY_LOGO } from '@/components/onboarding/boardLogos';
import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { learningPaths, nextJourneyRoute, SETUP_STEP_XP } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import { images } from '@/assets';

const PATH_TONE: Record<(typeof learningPaths)[number]['id'], Tone> = { gce: 'blue', hnd: 'orange', bts: 'teal' };

export default function LearningPathScreen() {
  const router = useRouter();
  const family = useOnboardingStore((s) => s.family);
  const setFamily = useOnboardingStore((s) => s.setFamily);
  const earn = useOnboardingStore((s) => s.earn);

  const choose = (id: (typeof learningPaths)[number]['id']) => {
    setFamily(id);
    earn('path');
  };

  return (
    <OnboardingScreen
      step="path"
      canContinue={family !== null}
      onContinue={() => router.push(nextJourneyRoute('path', { family, level: null, status: null }) as never)}
    >
      <Col gap={14}>
        <Col gap={6}>
          <T k="h1" accessibilityRole="header">
            What are you preparing for?
          </T>
          <T k="b" color={kp().sub}>
            Pick your exam. BoshPlus will show only the lessons, papers and practice for it. You can change this later in your profile.
          </T>
        </Col>

        <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
          {learningPaths.map((path, n) => (
            <ChoiceCard key={path.id} index={n} selected={family === path.id} onPress={() => choose(path.id)} icon={path.icon} logo={FAMILY_LOGO[path.id]} tone={PATH_TONE[path.id]} title={path.title} tag={path.tag} description={path.blurb} xp={path.chips ? undefined : 'inline'}>
              {path.chips ? (
                <Row gap={6} between>
                  <Row gap={6} wrap f1>
                    {path.chips.map((c) => (
                      <KPill key={c.label} tone="grey" icon={c.icon} label={c.label} />
                    ))}
                  </Row>
                  {family === path.id ? <KPill xp icon="bolt" label={`+${SETUP_STEP_XP} XP`} /> : null}
                </Row>
              ) : null}
            </ChoiceCard>
          ))}
        </View>

        <KCard tight flat bg={kp().violetBg} borderColor="transparent">
          <Row gap={12}>
            <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityIgnoresInvertColors />
            <Col f1>
              <T k="b" w="800">
                Personalized for you
              </T>
              <T k="sm" color={kp().sub}>
                We’ll optimize your daily practice goals to match national exam dates.
              </T>
            </Col>
          </Row>
        </KCard>
      </Col>
    </OnboardingScreen>
  );
}

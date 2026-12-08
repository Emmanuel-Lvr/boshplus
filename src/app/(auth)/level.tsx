import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { images } from '@/assets';
import { Bubble, Col, Ms, Row, T, kp } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';

import { ChoiceCard } from '@/components/onboarding/ChoiceCard';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { gceLevels, nextJourneyRoute } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';

export default function GceLevelScreen() {
  const router = useRouter();
  const level = useOnboardingStore((s) => s.level);
  const setLevel = useOnboardingStore((s) => s.setLevel);
  const earn = useOnboardingStore((s) => s.earn);
  const p = kp();
  const chosen = gceLevels.find((l) => l.id === level);

  return (
    <OnboardingScreen
      step="level"
      canContinue={level !== null}
      onContinue={() => router.push(nextJourneyRoute('level', { family: 'gce', level, status: null }) as never)}
    >
      <Col gap={14}>
        <Col gap={6}>
          <T k="h1" accessibilityRole="header">
            Which level are you on?
          </T>
          <T k="b" color={p.sub}>
            We will tailor questions, mock exams, and Ollie’s explanations to your syllabus.
          </T>
        </Col>

        <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
          {gceLevels.map((l, n) => {
            const selected = level === l.id;
            return (
              <ChoiceCard
                key={l.id}
                index={n}
                selected={selected}
                onPress={() => {
                  setLevel(l.id);
                  earn('level');
                }}
                icon={l.icon}
                tone={n === 0 ? 'blue' : 'violet'}
                title={l.title}
                subtitle={l.subtitle}
                xp="inline"
              >
                <Col gap={6} style={{ paddingTop: 10, borderTopWidth: 1.5, borderTopColor: selected ? p.tintEdge : p.line }}>
                  {l.points.map((point) => (
                    <Row key={point} gap={8} top>
                      {selected ? <GameIcon name="check_circle" size={18} /> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.mute, marginTop: 6, marginHorizontal: 6 }} />}
                      <T k="sm" w={selected ? '700' : '400'} color={selected ? p.text : p.sub} style={{ flex: 1 }}>
                        {point}
                      </T>
                    </Row>
                  ))}
                </Col>
              </ChoiceCard>
            );
          })}
        </View>

        {chosen?.note ? (
          <Row gap={10} top>
            <Image source={images.mascotAvatar} contentFit="cover" style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityLabel="Professor Ollie" />
            <Bubble style={{ flex: 1 }}>
              <T k="b">{chosen.note}</T>
            </Bubble>
          </Row>
        ) : null}

        <Row gap={6} center>
          <Ms name="tune" size={18} color={p.mute} />
          <T k="sm" color={p.sub}>
            You can switch level anytime from your Profile.
          </T>
        </Row>
      </Col>
    </OnboardingScreen>
  );
}

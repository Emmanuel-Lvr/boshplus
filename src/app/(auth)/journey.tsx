import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { Bob, Btn, Col, Foot, Grid, IconBtn, K, KCard, KPill, LinkBtn, Row, T, kp, tint, type Tone } from '@/components/kit';
import { JOURNEY_ROUTE, resumeRoutes } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';

const BENEFITS: { icon: string; art: ArtName | 'streak'; label: string; tone: Tone }[] = [
  { icon: 'target', art: 'icon-syllabus', label: 'Daily goals', tone: 'blue' },
  { icon: 'school', art: 'path-gce', label: 'Exam practice', tone: 'gold' },
  { icon: 'insights', art: 'streak', label: 'XP and streaks', tone: 'violet' },
];

/** Onboarding 01 "Let’s build your learning journey": the intro to the personalisation flow. */
export default function JourneyIntroScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // A short screen (or a large font setting, which needs the room) gets a smaller Ollie.
  const { height, fontScale } = useWindowDimensions();
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const at = useOnboardingStore((s) => s.at);
  // A student who left part-way through (or whose app restarted) picks up where they were, with their answers.
  const resume = resumeRoutes({ family, level, status }, at);
  // "Welcome back" has a two-line heading and an extra "Start over" link, so it needs the smaller Ollie on most phones
  // for the quest card to fit above the buttons.
  const compact = height < 760 || (height < 880 && fontScale > 1.15) || (resume.length > 0 && height < 920);
  const logInNext = useSessionStore((s) => s.logInNext);

  // Arrived here from "Sign in again": go straight on to Log In (back still returns to this intro).
  useEffect(() => {
    if (!logInNext) return;
    useSessionStore.setState({ logInNext: false });
    router.push('/(auth)/log-in');
  }, [logInNext, router]);

  const start = () => {
    // Starting the journey afresh always starts from a clean slate.
    useOnboardingStore.getState().reset();
    router.push(JOURNEY_ROUTE.path as never);
  };
  // Opens each earlier step in turn, so the back arrow still walks back through them.
  const pickUp = () => resume.forEach((route) => router.push(route as never));

  const p = kp();
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 }}>
        {router.canGoBack() ? <IconBtn icon="arrow_back" label="Go back" onPress={() => router.back()} /> : <View style={{ width: 10 }} />}
        <Image source={images.logo} contentFit="cover" style={{ height: 36, width: 36, borderRadius: 10 }} accessibilityLabel="BoshPlus logo" />
        <Col f1>
          <T k="b" w="900">
            BoshPlus
          </T>
          <T k="tag" color={p.primary}>
            Learn. Play. Level Up.
          </T>
        </Col>
      </View>

      {/* Scrolls rather than squashing on a short phone or with a large font setting. */}
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 14 }}>
        <Col gap={8} style={{ alignItems: 'center', width: '100%', maxWidth: 448, alignSelf: 'center' }}>
          <Bob>
            <Image source={images.celebrate} contentFit="contain" style={{ width: compact ? 124 : 156, height: compact ? 124 : 156 }} accessibilityLabel="Professor Ollie" />
          </Bob>
          <KPill lg tone="gold" icon="waving_hand" label="Hi, I’m Ollie" style={{ alignSelf: 'center' }} />
          <T k="h1" center accessibilityRole="header">
            {resume.length > 0 ? 'Welcome back! Let’s finish your plan.' : 'Let’s set up your study plan.'}
          </T>
          <T k="b" center color={p.sub} style={{ maxWidth: 320 }}>
            Tell us a little about yourself and we’ll personalise BoshPlus for your target exams.
          </T>
          <KPill upper tone="grey" icon="schedule" iconFill={false} label="About 60 seconds" style={{ alignSelf: 'center' }} />
        </Col>

        <Grid cols={3}>
          {BENEFITS.map((b) => {
            const c = tint(b.tone);
            return (
              <View key={b.label} style={{ alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, backgroundColor: c.bg }}>
                {b.art === 'streak' ? <GameIcon name="local_fire_department" size={40} /> : <ArtIcon name={b.art} size={40} />}
                <T k="lbl" center color={c.fg}>
                  {b.label}
                </T>
              </View>
            );
          })}
        </Grid>

        <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
          <Row gap={12}>
            <GameIcon name="bolt" size={36} />
            <Col f1>
              <T k="tag" color={p.goldInk}>
                Your first quest
              </T>
              <T k="b" w="800">
                Earn 10 XP for every step you finish
              </T>
            </Col>
          </Row>
        </KCard>
      </ScrollView>

      <Foot style={{ borderTopWidth: 0, paddingBottom: Math.max(insets.bottom, 12) + 4, gap: 6 }}>
        <View style={{ width: '100%', maxWidth: 448, alignSelf: 'center', gap: 4 }}>
          {resume.length > 0 ? (
            <>
              <Btn label="Pick up where you left off" trailingIcon="arrow_forward" onPress={pickUp} />
              <LinkBtn center label="Start over" onPress={start} accessibilityLabel="Start over and clear my answers" />
            </>
          ) : (
            <>
              <Btn label="Let’s build it" trailingIcon="arrow_forward" onPress={start} />
              <T k="sm" center color={p.sub}>
                Your answers shape your lessons, challenges and study plan.
              </T>
            </>
          )}
          <LinkBtn center label="Already have an account? Log in" onPress={() => router.push('/(auth)/log-in')} />
        </View>
      </Foot>
    </View>
  );
}

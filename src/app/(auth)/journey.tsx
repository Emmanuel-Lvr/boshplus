import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Btn, IconBtn, K, kp, LinkBtn, T } from '@/components/kit';
import { BOB, Moves, POP, RISE } from '@/components/onboarding/introMotion';
import { CARD_W, SetupCard } from '@/components/setup/SetupCard';
import { roomOf, Shine } from '@/components/setup/SetupFrame';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { JOURNEY_ROUTE, resumeRoutes, SETUP_STEP_XP } from '@/data/onboarding';
import { useT } from '@/i18n';
import { useOnboardingStore, useSetupXp } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { isDark } from '@/theme';

const BOARD_W = 390;
const BOARD_H = 340;
const CARD_H = 186;

/** The card's back: how the setup works, in three lines. */
function Back() {
  const t = useT();
  return (
    <View style={{ width: CARD_W, height: CARD_H, borderRadius: 22, backgroundColor: '#2b1f5c', padding: 16, gap: 8 }}>
      <T k="tag" size={12} lh={16} w="900" color="#c9b8ff" maxFontSizeMultiplier={1} style={{ letterSpacing: 1.4 }}>
        {t('setup.journey.howTitle')}
      </T>
      {[1, 2, 3].map((n) => (
        <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: K.violet, alignItems: 'center', justifyContent: 'center' }}>
            <T k="lbl" size={12} lh={15} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
              {String(n)}
            </T>
          </View>
          <T k="b" size={14} lh={18} w="800" color="#ffffff" maxFontSizeMultiplier={1} style={{ flex: 1 }}>
            {t(n === 1 ? 'setup.journey.how1' : n === 2 ? 'setup.journey.how2' : 'setup.journey.how3', { xp: SETUP_STEP_XP })}
          </T>
        </View>
      ))}
      <T k="sm" size={12} lh={15} w="800" color="#c9b8ff" maxFontSizeMultiplier={1} style={{ marginTop: 'auto' }}>
        {t('setup.journey.howFoot')}
      </T>
    </View>
  );
}

/** The player card coming out of the printer: it feeds out in steps under a scan line, then can be turned over. */
function PrintedCard({ resume }: { resume: boolean }) {
  const t = useT();
  const calm = useReducedMotion();
  const xp = useSetupXp();
  const [flips, setFlips] = useState(0);
  const deg = useSharedValue(0);
  useEffect(() => {
    deg.value = calm ? flips * 180 : withTiming(flips * 180, { duration: 800 });
  }, [calm, deg, flips]);
  // Flat (no transform at all) when a face is square-on, so its text rests on whole pixels and stays sharp.
  const turn = (d: number) => {
    'worklet';
    return d % 360 === 0 ? [] : [{ perspective: 900 }, { rotateY: `${d}deg` }];
  };
  const front = useAnimatedStyle(() => ({ transform: turn(deg.value) }));
  const back = useAnimatedStyle(() => ({ transform: turn(deg.value + 180) }));
  const p = kp();
  const foot = (
    <Moves frames={RISE} duration={500} delay={2400} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 10, paddingTop: 8, borderTopWidth: 1.5, borderStyle: 'dashed', borderTopColor: p.line }}>
      <GameIcon name="bolt" size={20} />
      <T k="sm" size={12} lh={15} w="800" color={p.sub} maxFontSizeMultiplier={1} style={{ flex: 1 }}>
        {resume ? t('setup.journey.footResume', { n: xp }) : t('setup.journey.footFresh')}
      </T>
    </Moves>
  );

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(flips % 2 ? 'setup.journey.flipBack' : 'setup.journey.flip')} onPress={() => setFlips((n) => n + 1)}>
      <Moves frames={{ y: [230, 176, 176, 116, 116, 56, 56, -12, 4, 0] }} at={[0, 0.15, 0.22, 0.37, 0.44, 0.59, 0.66, 0.82, 0.91, 1]} duration={1700} delay={350}>
        <Moves frames={BOB} duration={5000} delay={2300} loop ease="inOut">
          <Animated.View style={[{ backfaceVisibility: 'hidden' }, front]}>
            <SetupCard still footer={foot} />
            <Moves frames={{ y: [-30, CARD_H + 30] }} duration={500} delay={400} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 30, backgroundColor: 'rgba(124,77,255,0.16)' }} />
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0, backfaceVisibility: 'hidden' }, back]}>
            <Back />
          </Animated.View>
        </Moves>
      </Moves>
    </Pressable>
  );
}

/** Setup 0 "Let’s make your player card": a card prints out, empty (or half filled for a student coming back). */
export default function JourneyIntroScreen() {
  const router = useRouter();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const at = useOnboardingStore((s) => s.at);
  // A student who left part-way through (or whose app restarted) picks up where they were, with their answers.
  const resume = resumeRoutes({ family, level, status }, at);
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
  const room = roomOf('journey');
  const back = resume.length > 0;
  const heroH = Math.round(Math.max(220, Math.min(BOARD_H, (height - insets.top - 56) * 0.46)));
  // Exactly 1x unless the phone is really too small, so the card rests on whole pixels and its text stays sharp.
  const fit = Math.min(width / BOARD_W, heroH / BOARD_H);
  const scale = fit >= 0.88 ? 1 : fit;

  return (
    <View style={{ flex: 1, backgroundColor: room.stage }}>
      <View style={{ paddingTop: insets.top, zIndex: 8 }}>
        <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingTop: 6 }}>
          {router.canGoBack() ? <IconBtn icon="arrow_back" label={t('setup.back')} onPress={() => router.back()} /> : <View style={{ width: 10 }} />}
          <View style={{ flex: 1 }} />
          <Moves frames={POP} duration={500} delay={900} style={{ height: 32, paddingLeft: 6, paddingRight: 12, borderRadius: 16, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Moves frames={{ rotate: [0, -14, 12, -6, 0] }} duration={1200} delay={1200} ease="inOut">
              <GameIcon name="schedule" size={20} />
            </Moves>
            <T k="lbl" size={13} lh={17} w="900">
              {t('setup.journey.time')}
            </T>
          </Moves>
        </View>
      </View>

      <View style={{ height: heroH, zIndex: 7 }}>
        <View style={{ position: 'absolute', width: BOARD_W, height: BOARD_H, left: Math.round((width - BOARD_W * scale) / 2), top: Math.round(heroH - BOARD_H * scale), transform: scale === 1 ? [] : [{ scale }], transformOrigin: 'top left' }}>
          <Moves frames={{ scale: [1, 1.03, 0.98, 1] }} duration={11000} loop ease="inOut" pointerEvents="none" style={{ position: 'absolute', width: 330, height: 330, left: 30, top: -20, borderRadius: 999, backgroundColor: room.deep }} />
          <Moves frames={{ rotate: [0, 360] }} duration={60000} loop ease="linear" pointerEvents="none" style={{ position: 'absolute', width: 260, height: 260, left: 65, top: 15, borderRadius: 999, borderWidth: 2, borderStyle: 'dashed', borderColor: isDark() ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.9)' }} />

          {/* The printer's slot: the card feeds up out of it while it buzzes and its light blinks. */}
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 258, overflow: 'hidden', zIndex: 3 }}>
            <View style={{ position: 'absolute', left: 64, top: 48 }}>
              <PrintedCard resume={back} />
            </View>
          </View>
          <Moves frames={{ x: [0, -1.5, 1.5, -1.5, 1.5, -1.5, 1.5, -1.5, 1.5, 0] }} duration={1500} delay={350} ease="linear" style={{ position: 'absolute', left: 44, right: 24, top: 250, height: 26, borderRadius: 13, backgroundColor: '#3a2c78', zIndex: 2 }}>
            <View style={{ position: 'absolute', left: 12, right: 12, top: 6, height: 7, borderRadius: 4, backgroundColor: '#160f36' }} />
            <Moves frames={{ opacity: [0.2, 1, 0.2, 1, 0.2, 1, 0.2, 1, 0.2, 1, 1] }} duration={1600} delay={350} ease="linear" style={{ position: 'absolute', right: 14, top: 16, width: 6, height: 6, borderRadius: 3, backgroundColor: '#2ee67a', boxShadow: '0 0 8px #2ee67a' }} />
            <View style={{ position: 'absolute', left: 14, top: 17, width: 30, height: 3, borderRadius: 2, backgroundColor: '#5a4aa0' }} />
          </Moves>

          <Moves frames={POP} duration={500} delay={2100} origin="bottom" style={{ position: 'absolute', left: -8, top: 168, zIndex: 4 }}>
            <Moves frames={{ scaleX: [1, 1.02, 1], scaleY: [1, 0.985, 1] }} duration={3400} delay={2700} loop ease="inOut" origin="bottom">
              <Image source={images.wave} contentFit="contain" style={{ width: 88, height: 88 }} accessibilityLabel="Professor Ollie waving" />
            </Moves>
          </Moves>
          <Moves frames={{ y: [-140, 8, -4, 0], rotate: [-30, 10, 3, 5], opacity: [0, 1, 1, 1] }} at={[0, 0.55, 0.75, 1]} duration={800} delay={2300} style={{ position: 'absolute', right: 14, top: 8, zIndex: 5 }}>
            <Moves frames={BOB} duration={3400} delay={3200} loop ease="inOut" style={{ height: 34, paddingLeft: 5, paddingRight: 12, borderRadius: 999, backgroundColor: p.card, boxShadow: '0 6px 16px rgba(20,20,43,0.10)', flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <GameIcon name="bolt" size={24} />
              <T k="lbl" size={12} lh={16} w="900" maxFontSizeMultiplier={1.1}>
                {t('setup.journey.sticker', { xp: SETUP_STEP_XP })}
              </T>
            </Moves>
          </Moves>
          <Moves frames={RISE} duration={500} delay={2700} style={{ position: 'absolute', left: 0, right: 0, top: 284, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Image source={ICON_ART['icon-tap']} contentFit="contain" style={{ width: 22, height: 22 }} accessible={false} />
            <T k="sm" size={13} lh={17} w="800" color={isDark() ? '#c9b6ff' : '#4a3c8c'} maxFontSizeMultiplier={1.1}>
              {t('setup.journey.tap')}
            </T>
          </Moves>
        </View>
      </View>

      <Moves frames={{ y: [140, 0] }} duration={750} delay={150} style={{ flex: 1, marginTop: -28, zIndex: 6 }}>
        <View style={{ flex: 1, backgroundColor: p.card, borderTopLeftRadius: 32, borderTopRightRadius: 32, boxShadow: '0 -10px 30px rgba(20,20,43,0.07)' }}>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: Math.max(insets.bottom, 12) + 4, gap: 10, width: '100%', maxWidth: 448, alignSelf: 'center' }}>
            <Moves frames={RISE} duration={600} delay={500} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Image source={images.logo} contentFit="cover" style={{ width: 24, height: 24, borderRadius: 7 }} />
              <T k="tag" size={12} lh={16} w="900" color={isDark() ? '#c9b6ff' : '#5b2fd6'} style={{ letterSpacing: 1 }}>
                {t(back ? 'setup.journey.eyebrowBack' : 'setup.journey.eyebrow')}
              </T>
            </Moves>
            <View accessible accessibilityRole="header" accessibilityLabel={`${t(back ? 'setup.journey.backT1' : 'setup.journey.t1')} ${t(back ? 'setup.journey.backT2' : 'setup.journey.t2')}`}>
              <Moves frames={RISE} duration={600} delay={550}>
                <T k="h1" size={30} lh={35} style={{ letterSpacing: -0.4 }}>
                  {t(back ? 'setup.journey.backT1' : 'setup.journey.t1')}
                </T>
              </Moves>
              <Moves frames={RISE} duration={600} delay={600}>
                <T k="h1" size={30} lh={35} color={isDark() ? '#c9b6ff' : '#5b2fd6'} style={{ letterSpacing: -0.4 }}>
                  {t(back ? 'setup.journey.backT2' : 'setup.journey.t2')}
                </T>
              </Moves>
            </View>
            <Moves frames={RISE} duration={600} delay={680}>
              <T k="b" size={16} lh={23} color={p.sub}>
                {t(back ? 'setup.journey.backBody' : 'setup.journey.body')}
              </T>
            </Moves>
            <View style={{ flex: 1, minHeight: 8 }} />
            <Moves frames={RISE} duration={600} delay={850}>
              {back ? (
                <Btn label={t('setup.journey.resume')} tone="violet" trailingIcon="arrow_forward" onPress={pickUp} under={<Shine delay={2600} />} />
              ) : (
                <Btn label={t('setup.journey.start')} tone="violet" trailingIcon="arrow_forward" onPress={start} under={<Shine delay={2600} />} />
              )}
            </Moves>
            <Moves frames={RISE} duration={600} delay={950}>
              {back ? <LinkBtn center label={t('setup.journey.over')} color={p.sub} onPress={start} accessibilityLabel={t('setup.journey.overLabel')} /> : null}
              <LinkBtn center label={t('setup.journey.logIn')} color={p.sub} onPress={() => router.push('/(auth)/log-in')} />
            </Moves>
          </ScrollView>
        </View>
      </Moves>
    </View>
  );
}

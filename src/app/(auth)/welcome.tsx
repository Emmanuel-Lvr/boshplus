import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images, onboardingArt } from '@/assets';
import { K, kp, LinkBtn, Row, Seg, T } from '@/components/kit';
import { INTRO_ROUTE, IntroFrame, IntroHeading, introLook, Sticker } from '@/components/onboarding/IntroFrame';
import { Breathing, HOP, LAND, Moves, POP, useElapsed } from '@/components/onboarding/introMotion';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { resumeRoutes } from '@/data/onboarding';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { useOnboardingStore } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';

const OLLIE_H = 296;
const PUFFS = [
  { left: 128, x: -30, y: -8 },
  { left: 232, x: 30, y: -8 },
  { left: 182, x: 0, y: -22 },
];

/** "played like a game." pops in letter by letter, like game tiles landing. Changing language plays it again. */
function TileLine({ text, color }: { text: string; color: string }) {
  let n = 0;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {text.split(' ').map((word, w) => (
        <View key={`${word}-${w}`} style={{ flexDirection: 'row', marginRight: 7 }}>
          {Array.from(word).map((c, i) => {
            const delay = 620 + 40 * n++;
            return (
              <Moves key={`${c}-${i}`} frames={{ y: [22, -5, 0], rotate: [-14, 5, 0], scale: [0.5, 1.1, 1], opacity: [0, 1, 1] }} at={[0, 0.6, 1]} duration={550} delay={delay}>
                <T k="h1" size={30} lh={35} color={color} style={{ letterSpacing: -0.4 }}>
                  {c}
                </T>
              </Moves>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Intro 1 of 6: what BoshPlus is, Ollie dropping in to say hello, the language switch and a way in for students who have an account. */
export default function WelcomeScreen() {
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const at = useOnboardingStore((s) => s.at);
  const logInNext = useSessionStore((s) => s.logInNext);
  const [taps, setTaps] = useState(0);
  const hi = t('intro.welcomeHi');
  const elapsed = useElapsed(1900 + hi.length * 28 + 300, language);
  // A student who left the setup part-way through skips the intro: "Hi, I’m Ollie" offers to pick up where they were.
  const resuming = resumeRoutes({ family, level, status }, at).length > 0;

  // Arrived here from "Sign in again": go straight on to Log In (back still returns to this screen).
  useEffect(() => {
    if (!logInNext || resuming) return;
    useSessionStore.setState({ logInNext: false });
    router.push('/(auth)/log-in');
  }, [logInNext, resuming, router]);

  if (resuming) return <Redirect href="/(auth)/journey" />;

  const p = kp();
  const look = introLook('welcome');
  // Ollie's hello: three "typing" dots, then the words appear one letter at a time.
  const typed = Math.max(0, Math.min(hi.length, Math.floor((elapsed - 1900) / 28)));
  const tapOllie = () => {
    haptic.tap();
    playSound('pick');
    setTaps((n) => n + 1);
  };

  const board = (
    <>
      {PUFFS.map((d) => (
        <Moves
          key={d.left}
          frames={{ x: [0, d.x], y: [0, d.y], scale: [0.2, 1.5] }}
          duration={750}
          delay={720}
          pointerEvents="none"
          style={{ position: 'absolute', left: d.left, bottom: 34, width: 30, height: 30, zIndex: 1 }}
        >
          <Moves frames={{ opacity: [0, 0.95, 0] }} at={[0, 0.3, 1]} duration={750} delay={720} style={{ flex: 1, borderRadius: 15, backgroundColor: p.card }} />
        </Moves>
      ))}

      <Pressable accessibilityRole="button" accessibilityLabel={t('intro.tapOllie')} onPress={tapOllie} style={{ position: 'absolute', left: 45, width: 300, bottom: 34, height: 300, zIndex: 2, alignItems: 'center', justifyContent: 'flex-end' }}>
        <Moves frames={LAND.frames} at={LAND.at} duration={950} delay={200} origin="bottom">
          <Moves frames={HOP.frames} at={HOP.at} duration={650} trigger={taps} origin="bottom">
            <Breathing delay={1400}>
              <Image source={onboardingArt.welcome.source} contentFit="contain" style={{ width: OLLIE_H * onboardingArt.welcome.ratio, height: OLLIE_H }} accessibilityLabel={t('intro.welcomeArt')} />
            </Breathing>
          </Moves>
        </Moves>
      </Pressable>

      {taps > 0 ? (
        <Moves key={taps} frames={{ y: [10, -6, -64], scale: [0.6, 1.12, 1], opacity: [0, 1, 0] }} at={[0, 0.25, 1]} duration={1000} pointerEvents="none" style={{ position: 'absolute', left: 160, top: 94, zIndex: 4 }}>
          <View style={{ height: 34, paddingLeft: 5, paddingRight: 12, borderRadius: 999, backgroundColor: K.ink, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <GameIcon name="bolt" size={24} />
            <T k="lbl" size={14} color="#ffffff" maxFontSizeMultiplier={1}>
              +1 XP
            </T>
          </View>
        </Moves>
      ) : null}

      <Moves frames={POP} duration={450} delay={1150} origin="bottom left" style={{ position: 'absolute', left: 22, top: 18, maxWidth: 172, zIndex: 3 }}>
        <View accessible accessibilityLabel={hi} style={{ backgroundColor: p.card, borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10, minHeight: 40, boxShadow: '0 6px 16px rgba(20,20,43,0.10)' }}>
          {typed === 0 ? (
            <View style={{ flexDirection: 'row', gap: 5, height: 20, alignItems: 'center' }}>
              {[0, 150, 300].map((d) => (
                <Moves key={d} frames={{ y: [0, -5, 0, 0], opacity: [0.45, 1, 0.45, 0.45] }} at={[0, 0.3, 0.6, 1]} duration={1000} delay={d} loop style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: K.violet }} />
              ))}
            </View>
          ) : (
            <T k="b" size={15} lh={20} w="800" maxFontSizeMultiplier={1.2}>
              {hi.slice(0, typed)}
            </T>
          )}
          {typed >= hi.length ? (
            <Moves frames={{ opacity: [0, 1], y: [6, 0] }} duration={400} delay={300}>
              <T k="sm" size={12} lh={16} w="900" color={look.accent} style={{ marginTop: 4 }} maxFontSizeMultiplier={1.2}>
                {t('intro.welcomeTapMe')}
              </T>
            </Moves>
          ) : null}
        </View>
      </Moves>

      <Sticker art={ICON_ART['ui-xp']} label={`+${10 + taps} XP`} rotate={6} delay={1.3} bob={3.4} style={{ right: 14, top: 94 }} />
      <Sticker art={ICON_ART['ui-streak']} label={t('intro.welcomeDays')} rotate={-5} delay={1.45} bob={2.9} style={{ left: 12, top: 212 }} />
      <Sticker art={ICON_ART['ui-done']} label={t('intro.welcomeRight').toUpperCase()} color={p.mintInk} rotate={-3} delay={1.6} bob={3.7} style={{ right: 18, top: 274 }} />
    </>
  );

  return (
    <IntroFrame
      slide="welcome"
      left={<Image source={images.logo} contentFit="cover" style={{ width: 36, height: 36, borderRadius: 11, marginHorizontal: 4 }} accessibilityLabel={t('intro.logo')} />}
      right={
        <Seg
          items={[
            { key: 'en' as const, label: 'EN' },
            { key: 'fr' as const, label: 'FR' },
          ]}
          value={language}
          onChange={setLanguage}
          height={36}
          fontSize={13}
          style={{ width: 96 }}
          accessibilityLabel={t('intro.language', { lang: t('intro.langName') })}
        />
      }
      board={board}
      eyebrowArt={images.logo}
      eyebrow={t('intro.welcomeEyebrow')}
      title={<IntroHeading first={t('intro.welcomeTitle')} second={t('intro.welcomeAccent')} color={look.accent} secondNode={<TileLine key={language} text={t('intro.welcomeAccent')} color={look.accent} />} />}
      body={t('intro.welcomeBody')}
      extra={
        <Row gap={6}>
          <Image source={ICON_ART['path-gce']} contentFit="contain" style={{ width: 24, height: 24 }} accessible={false} />
          <T k="sm" w="700" color={p.sub} style={{ flexShrink: 1 }}>
            {t('intro.welcomeWho')}
          </T>
        </Row>
      }
      cta={t('intro.getStarted')}
      next={INTRO_ROUTE.path}
      nextColor={introLook('path').stage}
      below={<LinkBtn center label={`${t('intro.haveAccount')} · ${t('intro.logIn')}`} onPress={() => router.push('/(auth)/log-in')} accessibilityLabel={t('intro.logIn')} />}
    />
  );
}

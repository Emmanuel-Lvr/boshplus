import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { images } from '@/assets';
import { Bob, K, KPill, LinkBtn, Row, Seg, T, kp, type Tone } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { IntroShell, IntroTitle } from '@/components/onboarding/IntroShell';
import { Float } from '@/components/ui/motion';
import { resumeRoutes } from '@/data/onboarding';
import { useT } from '@/i18n';
import { useOnboardingStore } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';

const FLOATS = [
  { key: 'xp', icon: 'bolt', label: '+10 XP', bg: K.xp, fg: K.onXp, edge: '#E0A800', pos: { left: 6, top: 58 }, delay: 0 },
  { key: 'streak', icon: 'local_fire_department', label: '5', bg: K.orange, fg: '#2b1400', edge: '#d96f00', pos: { right: 4, top: 36 }, delay: 600 },
  { key: 'right', icon: 'check_circle', label: 'right', bg: K.mint, fg: '#052e16', edge: '#15803d', pos: { right: 14, top: 206 }, delay: 300 },
  { key: 'ollie', icon: 'auto_awesome', label: 'Ollie', bg: K.violet, fg: '#ffffff', edge: '#5a2fd6', pos: { left: 0, top: 214 }, delay: 900 },
] as const;
const EXAMS: { label: string; tone: Tone }[] = [
  { label: 'GCE O LEVEL', tone: 'blue' },
  { label: 'GCE A LEVEL', tone: 'violet' },
  { label: 'HND', tone: 'orange' },
  { label: 'BTS', tone: 'teal' },
];

/** Intro 1 of 4: what BoshPlus is, in one line, with the language switch and a way in for students who have an account. */
export default function WelcomeScreen() {
  const router = useRouter();
  const t = useT();
  const { width } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const family = useOnboardingStore((s) => s.family);
  const level = useOnboardingStore((s) => s.level);
  const status = useOnboardingStore((s) => s.status);
  const at = useOnboardingStore((s) => s.at);
  const logInNext = useSessionStore((s) => s.logInNext);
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
  const header = (
    <>
      <Row gap={8}>
        <Image source={images.logo} contentFit="cover" style={{ width: 40, height: 40, borderRadius: 12 }} accessibilityLabel={t('intro.logo')} />
        <T k="h3">BoshPlus</T>
      </Row>
      <Seg
        items={[
          { key: 'en' as const, label: 'EN' },
          { key: 'fr' as const, label: 'FR' },
        ]}
        value={language}
        onChange={setLanguage}
        style={{ width: 116 }}
        accessibilityLabel={t('intro.language', { lang: t('intro.langName') })}
      />
    </>
  );

  // The stage is 320 wide; shrink it on a phone narrower than that rather than cutting the tags off at the edge.
  const artScale = Math.min(1, (width - 32) / 340);
  const art = (
    <View accessible accessibilityLabel={t('intro.welcomeArt')} style={{ width: 320, height: 316, transform: [{ scale: artScale }], marginVertical: -(316 * (1 - artScale)) / 2, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ position: 'absolute', width: 312, height: 312, left: 4, top: 10, borderRadius: 999, borderWidth: 2, borderStyle: 'dashed', borderColor: p.tintEdge, opacity: 0.7 }} />
      <View style={{ position: 'absolute', width: 264, height: 264, left: 28, top: 34, borderRadius: 999, backgroundColor: p.tint }} />
      <Bob>
        <Image source={images.celebrate} contentFit="contain" style={{ width: 248, height: 248 }} />
      </Bob>
      {FLOATS.map((f) => (
        <Float key={f.key} style={{ position: 'absolute', ...f.pos }} delay={f.delay} duration={3000} amplitude={5} tilt={f.key === 'ollie' ? -3 : 3}>
          <View style={{ height: 38, paddingHorizontal: 12, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: f.bg, boxShadow: `0 3px 0 0 ${f.edge}` }}>
            <GameIcon name={f.icon} size={18} />
            <T k="lbl" size={14} lh={18} color={f.fg} maxFontSizeMultiplier={1}>
              {f.key === 'right' ? t('intro.welcomeRight') : f.label}
            </T>
          </View>
        </Float>
      ))}
    </View>
  );

  return (
    <IntroShell
      center
      header={header}
      art={art}
      title={<IntroTitle title={t('intro.welcomeTitle')} accent={t('intro.welcomeAccent')} size={32} />}
      body={t('intro.welcomeBody')}
      cta={t('intro.getStarted')}
      onCta={() => router.push('/(auth)/intro-path')}
      afterBody={
        <Row gap={6} wrap center style={{ marginTop: 8 }} accessibilityLabel="Exams">
          {EXAMS.map((e) => (
            <KPill key={e.label} tone={e.tone} label={e.label} />
          ))}
        </Row>
      }
      below={<LinkBtn center label={`${t('intro.haveAccount')} · ${t('intro.logIn')}`} onPress={() => router.push('/(auth)/log-in')} accessibilityLabel={t('intro.logIn')} />}
    />
  );
}

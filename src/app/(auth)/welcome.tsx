import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { images } from '@/assets';
import { IntroShell, IntroTitle, StepDots } from '@/components/onboarding/IntroShell';
import { Icon } from '@/components/ui/Icon';
import { Float, Ping } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { resumeRoutes } from '@/data/onboarding';
import { useT } from '@/i18n';
import { useOnboardingStore } from '@/store/onboarding';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import { colors, game } from '@/theme';

/** The exams BoshPlus covers, floating around Ollie: each in a soft tint with a tactile lip. */
const EXAMS = [
  { label: 'GCE O/L', bg: colors['secondary-fixed'], fg: colors['on-secondary-fixed'], edge: colors['secondary-fixed-dim'], pos: { top: 6, left: -14 }, tilt: -4, delay: 0 },
  { label: 'GCE A/L', bg: colors['primary-fixed'], fg: colors['on-primary-fixed'], edge: colors['primary-fixed-dim'], pos: { top: 28, right: -18 }, tilt: 3, delay: 400 },
  { label: 'HND', bg: colors['tertiary-fixed'], fg: colors['on-tertiary-fixed'], edge: colors['tertiary-fixed-dim'], pos: { bottom: 40, left: -22 }, tilt: -2, delay: 800 },
  { label: 'BTS', bg: colors['surface-container-lowest'], fg: colors['on-surface'], edge: colors['surface-container-highest'], pos: { bottom: 14, right: -6 }, tilt: 2, delay: 1200 },
] as const;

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
  // A student who left the setup part-way through skips the intro: "Hi, I'm Ollie" offers to pick up where they were.
  const resuming = resumeRoutes({ family, level, status }, at).length > 0;

  // Arrived here from "Sign in again": go straight on to Log In (back still returns to this screen).
  useEffect(() => {
    if (!logInNext || resuming) return;
    useSessionStore.setState({ logInNext: false });
    router.push('/(auth)/log-in');
  }, [logInNext, resuming, router]);

  if (resuming) return <Redirect href="/(auth)/journey" />;

  const header = (
    <>
      <View className="flex-row items-center gap-space-sm">
        <Image source={images.logo} contentFit="contain" style={{ width: 32, height: 32 }} accessibilityLabel={t('intro.logo')} />
        <Text variant="headline-sm" weight="900" className="text-primary" style={{ letterSpacing: -0.3 }}>
          BoshPlus
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('intro.language', { lang: t('intro.langName') })}
        onPress={() => setLanguage(language === 'en' ? 'fr' : 'en')}
        className="h-9 flex-row items-center gap-1.5 rounded-full bg-surface-container px-3"
      >
        <Icon name="language" size={18} color={colors.primary} />
        <Text variant="label-md" weight="800" style={{ color: language === 'en' ? colors.primary : colors['on-surface-variant'] }}>
          EN
        </Text>
        <Text variant="label-md" weight="800" className="text-on-surface-variant">
          ·
        </Text>
        <Text variant="label-md" weight="800" style={{ color: language === 'fr' ? colors.primary : colors['on-surface-variant'] }}>
          FR
        </Text>
      </Pressable>
    </>
  );

  // The circle is 300 wide and the floating tags reach about 34 beyond it on each side: shrink the whole picture on a phone
  // narrower than that (a 360 dp Android leaves 328), instead of cutting the tags off at the screen edge.
  const artScale = Math.min(1, (width - 32) / 368);
  const art = (
    <View className="items-center justify-center" style={{ width: 300, height: 300, transform: [{ scale: artScale }], marginVertical: -(300 * (1 - artScale)) / 2 }}>
      <Ping color={colors['primary-fixed']} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 9999 }} />
      <View className="absolute rounded-full bg-surface-container" style={{ top: 0, left: 0, right: 0, bottom: 0 }} />
      <View className="absolute rounded-full bg-surface-container-low" style={{ top: 22, left: 22, right: 22, bottom: 22 }} />
      <View className="absolute rounded-full bg-surface-container-lowest" style={{ top: 52, left: 52, right: 52, bottom: 52, boxShadow: '0 1px 2px rgba(25,25,48,0.06)' }} />
      <Image source={images.celebrate} contentFit="contain" style={{ width: 236, height: 236 }} accessibilityLabel={t('intro.welcomeArt')} />

      {EXAMS.map((e) => (
        <Float key={e.label} style={{ position: 'absolute', ...e.pos }} tilt={e.tilt} delay={e.delay} duration={3400} amplitude={6}>
          <View className="rounded-full px-3 py-[7px]" style={{ backgroundColor: e.bg, boxShadow: `0 3px 0 0 ${e.edge}` }}>
            <Text variant="label-sm" weight="900" style={{ color: e.fg, letterSpacing: 0.6 }}>
              {e.label}
            </Text>
          </View>
        </Float>
      ))}
      <Float style={{ position: 'absolute', top: 132, right: -30 }} tilt={4} delay={600} duration={3400}>
        <View className="h-10 w-10 items-center justify-center rounded-full bg-surface-container-lowest" style={{ boxShadow: `0 3px 0 0 ${colors['surface-container-highest']}` }}>
          <Icon name="local_fire_department" size={22} color={game.orange} />
        </View>
      </Float>
      <Float style={{ position: 'absolute', top: 120, left: -34 }} tilt={-3} delay={1000} duration={3400}>
        <View className="h-10 w-10 items-center justify-center rounded-full bg-surface-container-lowest" style={{ boxShadow: `0 3px 0 0 ${colors['surface-container-highest']}` }}>
          <Icon name="bolt" size={22} color={game['yellow-edge']} />
        </View>
      </Float>
    </View>
  );

  return (
    <IntroShell
      header={header}
      art={art}
      aboveTitle={<StepDots step={1} />}
      title={<IntroTitle title={t('intro.welcomeTitle')} accent={t('intro.welcomeAccent')} size={32} />}
      body={t('intro.welcomeBody')}
      cta={t('intro.getStarted')}
      onCta={() => router.push('/(auth)/intro-path')}
      below={
        <Pressable accessibilityRole="link" onPress={() => router.push('/(auth)/log-in')} className="items-center justify-center" style={{ minHeight: 44 }}>
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            {t('intro.haveAccount')}{' '}
            <Text variant="label-md" weight="900" className="text-primary">
              {t('intro.logIn')}
            </Text>
          </Text>
        </Pressable>
      }
    />
  );
}

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { IntroHeader, IntroShell, IntroTitle } from '@/components/onboarding/IntroShell';
import { Icon } from '@/components/ui/Icon';
import { Float, SwapIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import type { StringKey } from '@/i18n';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, subjects } from '@/theme';

/**
 * Three sample chats the student can flip between. The French one stays in French whatever the app language, because
 * it shows that Ollie answers in French.
 */
const TALKS: { label: StringKey | null; fixedLabel?: string; icon: string; iconColor: string; q: StringKey | string; a: StringKey | string; tip: StringKey | string }[] = [
  { label: 'intro.tutorMaths', icon: 'calculate', iconColor: subjects.math.color, q: 'intro.tutorMathsQ', a: 'intro.tutorMathsA', tip: 'intro.tutorMathsTip' },
  { label: 'intro.tutorBio', icon: 'eco', iconColor: subjects.biology.edge, q: 'intro.tutorBioQ', a: 'intro.tutorBioA', tip: 'intro.tutorBioTip' },
  {
    label: null,
    fixedLabel: 'En français',
    icon: 'translate',
    iconColor: colors.tertiary,
    q: 'Explique-moi la loi d’Ohm.',
    a: 'U = R × I. La tension est égale à la résistance multipliée par l’intensité du courant.',
    tip: 'Un exemple chiffré ?',
  },
];

/** Intro 3 of 4: Professor Ollie, shown as a short chat; the chips swap in other sample questions. */
export default function IntroTutorScreen() {
  const router = useRouter();
  const t = useT();
  const [pick, setPick] = useState(0);
  const say = (s: string) => (s.startsWith('intro.') ? t(s as StringKey) : s);
  const talk = TALKS[pick];

  const art = (
    <View className="w-full gap-3.5">
      <View className="w-full gap-3.5 rounded-3xl bg-surface-container-lowest p-space-md" style={{ minHeight: 360, boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
        <Float style={{ position: 'absolute', right: 2, top: -34 }} tilt={-2} duration={3600}>
          <Image source={images.tutor} contentFit="contain" style={{ width: 96, height: 96 }} accessibilityLabel={t('intro.tutorArt')} />
        </Float>

        <View className="flex-row items-center gap-2.5">
          <View className="h-10 w-10 items-center justify-center rounded-full bg-tertiary-fixed">
            <Icon name="auto_awesome" size={22} color={colors.tertiary} />
          </View>
          <View>
            <Text variant="label-lg" weight="900">
              {t('tutor.name')}
            </Text>
            <Text variant="label-sm" className="text-tertiary">
              {t('intro.tutorTag')}
            </Text>
          </View>
        </View>
        <View className="h-px bg-surface-container" />

        <SwapIn key={pick} className="flex-1 gap-3">
          <View className="self-end rounded-[18px] rounded-br-[4px] bg-primary-container px-3.5 py-2.5" style={{ maxWidth: 250 }}>
            <Text variant="body-md" weight="700" style={{ color: '#ffffff', lineHeight: 21 }}>
              {say(talk.q)}
            </Text>
          </View>
          <View className="flex-row items-end gap-2">
            <View className="h-8 w-8 items-center justify-center rounded-full bg-tertiary-fixed">
              <Icon name="owl" size={18} color={colors.tertiary} />
            </View>
            <View className="shrink gap-2 rounded-[18px] rounded-bl-[4px] bg-surface-container-low px-3.5 py-3" style={{ maxWidth: 262 }}>
              <Text variant="body-md" style={{ lineHeight: 21 }}>
                {say(talk.a)}
              </Text>
              <View className="flex-row items-center gap-1.5">
                <Icon name="lightbulb" size={16} color={colors.tertiary} />
                <Text variant="label-md" weight="800" className="shrink text-tertiary">
                  {say(talk.tip)}
                </Text>
              </View>
            </View>
          </View>
        </SwapIn>

        {/* A picture of the question box, not a working one: the real tutor comes after sign-up. */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="h-12 flex-row items-center gap-2 rounded-full bg-surface-container-low pl-3.5 pr-1.5">
          <Text variant="body-md" className="flex-1 text-on-surface-variant">
            {t('intro.tutorAsk')}
          </Text>
          <View className="h-9 w-9 items-center justify-center">
            <Icon name="document_scanner" size={22} color={colors['on-surface-variant']} />
          </View>
          <View className="h-9 w-9 items-center justify-center rounded-full bg-tertiary">
            <Icon name="mic" size={20} color="#ffffff" />
          </View>
        </View>
      </View>

      <View className="gap-2">
        <Text variant="label-sm" className="pl-0.5 text-on-surface-variant">
          {t('intro.tutorTry')}
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {TALKS.map((c, i) => {
            const on = i === pick;
            return (
              <Pressable
                key={c.icon}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.select();
                  setPick(i);
                }}
                className="h-10 flex-row items-center gap-1.5 rounded-full px-3"
                style={{ borderWidth: 2, borderColor: on ? colors['primary-container'] : colors['surface-container-highest'], backgroundColor: on ? colors['primary-fixed'] : colors['surface-container-lowest'] }}
              >
                <Icon name={c.icon} size={16} color={c.iconColor} />
                <Text variant="label-md" weight="800">
                  {c.label ? t(c.label) : c.fixedLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );

  return (
    <IntroShell
      header={<IntroHeader step={3} onBack={() => router.back()} onSkip={() => router.push('/(auth)/journey')} />}
      art={art}
      title={<IntroTitle title={t('intro.tutorTitle')} accent={t('intro.tutorAccent')} accentColor={colors.tertiary} />}
      body={t('intro.tutorBody')}
      cta={t('intro.continue')}
      onCta={() => router.push('/(auth)/intro-streak')}
    />
  );
}

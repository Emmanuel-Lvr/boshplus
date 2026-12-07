import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { IntroHeader, IntroShell, IntroTitle } from '@/components/onboarding/IntroShell';
import { Bob, Bubble, Chip, Col, K, KCard, KPill, Ms, Row, T, kp } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { SUBJECT_ART } from '@/academic/subject-art';
import { SwapIn } from '@/components/ui/motion';
import type { StringKey } from '@/i18n';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, subjects } from '@/theme';

/**
 * Three sample chats the student can flip between. The French one stays in French whatever the app language, because
 * it shows that Ollie answers in French.
 */
const TALKS: { label: StringKey | null; fixedLabel?: string; art: number; icon: string; iconColor: string; q: StringKey | string; a: StringKey | string; tip: StringKey | string }[] = [
  { label: 'intro.tutorMaths', art: SUBJECT_ART.mathematics, icon: 'calculate', iconColor: subjects.math.color, q: 'intro.tutorMathsQ', a: 'intro.tutorMathsA', tip: 'intro.tutorMathsTip' },
  { label: 'intro.tutorBio', art: SUBJECT_ART.biology, icon: 'eco', iconColor: subjects.biology.edge, q: 'intro.tutorBioQ', a: 'intro.tutorBioA', tip: 'intro.tutorBioTip' },
  {
    label: null,
    fixedLabel: 'En français',
    art: SUBJECT_ART.french,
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

  const p = kp();
  const art = (
    <KCard borderColor={K.violet} lipColor={K.violet} style={{ width: '100%', gap: 12 }}>
      <Row gap={10}>
        <Bob>
          <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityLabel={t('intro.tutorArt')} />
        </Bob>
        <Col f1>
          <T w="900">{t('tutor.name')}</T>
          <T k="tag" color={p.violetInk}>
            {t('intro.tutorTag')}
          </T>
        </Col>
        <KPill tone="violet" icon="auto_awesome" label="AI" />
      </Row>

      <SwapIn key={pick} style={{ gap: 8, minHeight: 176, justifyContent: 'flex-end' }}>
        <Bubble me style={{ alignSelf: 'flex-end', maxWidth: 262 }}>
          {say(talk.q)}
        </Bubble>
        <Bubble style={{ alignSelf: 'flex-start', maxWidth: 286, backgroundColor: p.violetBg, borderColor: 'transparent' }}>
          <Col gap={6}>
            <T>{say(talk.a)}</T>
            <Row gap={6}>
              <GameIcon name="lightbulb" size={16} />
              <T k="lbl" color={p.violetInk} style={{ flexShrink: 1 }}>
                {say(talk.tip)}
              </T>
            </Row>
          </Col>
        </Bubble>
      </SwapIn>

      <Col gap={6}>
        <T k="tag" color={p.sub}>
          {t('intro.tutorTry')}
        </T>
        {/* Three short chips: they wrap inside the card instead of scrolling, so none is cut by its edge. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 6, paddingTop: 2 }}>
          {TALKS.map((c, i) => (
            <Chip
              key={c.icon}
              art={c.art}
              label={c.label ? t(c.label) : (c.fixedLabel ?? '')}
              on={i === pick}
              onPress={() => {
                haptic.select();
                setPick(i);
              }}
            />
          ))}
        </View>
      </Col>

      {/* A picture of the question box, not a working one: the real tutor comes after sign-up. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 16, paddingLeft: 14, paddingRight: 4, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line }}>
        <T color={p.mute} style={{ flex: 1 }}>
          {t('intro.tutorAsk')}
        </T>
        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Ms name="mic" color={p.sub} />
        </View>
        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Ms name="photo_camera" color={p.sub} />
        </View>
      </View>
    </KCard>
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

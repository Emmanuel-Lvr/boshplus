import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, Foot, IconBtn, LinkBtn, Rise, Segs, T, kp, type SegState } from '@/components/kit';
import { useT } from '@/i18n';

/** How many intro screens come before "Hi, I’m Ollie". */
export const INTRO_STEPS = 4;

/** Where the student is in the intro: one segment for each of the three steps after Welcome (Welcome itself has none). */
export function StepDots({ step }: { step: number }) {
  const t = useT();
  const items: SegState[] = Array.from({ length: INTRO_STEPS - 1 }, (_, i) => (i + 2 < step ? 'ok' : i + 2 === step ? 'on' : 'off'));
  return (
    <View accessible accessibilityLabel={t('intro.step', { n: step, total: INTRO_STEPS })} style={{ flex: 1 }}>
      <Segs items={items} />
    </View>
  );
}

/** Back arrow, the step bar and Skip, for intro steps 2 to 4 (boards "Intro"). */
export function IntroHeader({ step, onBack, onSkip }: { step: number; onBack: () => void; onSkip?: () => void }) {
  const t = useT();
  return (
    <>
      <IconBtn icon="arrow_back" label={t('intro.back')} onPress={onBack} />
      <StepDots step={step} />
      {onSkip ? <LinkBtn label={t('intro.skip')} onPress={onSkip} /> : <View style={{ width: 44, height: 44 }} />}
    </>
  );
}

/** A two-part title: the plain part, then the part in an accent colour. 32 and up is the Welcome screen's centred title. */
export function IntroTitle({ title, accent, accentColor, size = 28 }: { title: string; accent?: string; accentColor?: string; size?: number }) {
  const big = size >= 32;
  return (
    <T k={big ? 'big' : 'h1'} accessibilityRole="header" center={big}>
      {title}
      {accent ? (
        <T k={big ? 'big' : 'h1'} color={accentColor ?? kp().primary}>
          {big ? '\n' : ' '}
          {accent}
        </T>
      ) : null}
    </T>
  );
}

/**
 * The frame every intro screen shares: a 56 pt top bar, the picture, the title and line under it, and one big button fixed
 * to the bottom. The page scrolls on a short phone rather than squashing.
 */
export function IntroShell({
  header,
  art,
  aboveTitle,
  title,
  body,
  cta,
  onCta,
  below,
  center = false,
  afterBody,
}: {
  header: ReactNode;
  art: ReactNode;
  /** Something between the picture and the title. */
  aboveTitle?: ReactNode;
  title: ReactNode;
  body: string;
  cta: string;
  onCta: () => void;
  /** Under the button (the Welcome screen's log-in link). */
  below?: ReactNode;
  /** Centre the title and line (the Welcome screen). */
  center?: boolean;
  /** Something under the title and line (the Welcome screen's exam pills). */
  afterBody?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const p = kp();
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 12 }}>{header}</View>
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingBottom: 16, gap: 16 }}>
        <View style={{ width: '100%', maxWidth: 448, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', flexGrow: 1 }}>{art}</View>
        {aboveTitle ? <View style={{ alignItems: 'center' }}>{aboveTitle}</View> : null}
        <Rise>
          <View style={{ width: '100%', maxWidth: 448, alignSelf: 'center', gap: 8, alignItems: center ? 'center' : 'flex-start' }}>
            {title}
            <T k="blg" color={p.sub} center={center}>
              {body}
            </T>
            {afterBody}
          </View>
        </Rise>
      </ScrollView>
      <Foot style={{ borderTopWidth: center ? 0 : 1.5, paddingBottom: Math.max(insets.bottom, 12) + 4, gap: 4 }}>
        <View style={{ width: '100%', maxWidth: 448, alignSelf: 'center', gap: 4 }}>
          <Btn label={cta} trailingIcon="arrow_forward" onPress={onCta} />
          {below}
        </View>
      </Foot>
    </View>
  );
}

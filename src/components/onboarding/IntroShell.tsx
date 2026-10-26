import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { Rise } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { colors } from '@/theme';

/** How many intro screens come before "Hi, I'm Ollie". */
export const INTRO_STEPS = 4;

/** The step dots: a long pill for this step, light dots for the ones seen, faint dots for the ones to come. */
export function StepDots({ step }: { step: number }) {
  const t = useT();
  return (
    <View accessible accessibilityLabel={t('intro.step', { n: step, total: INTRO_STEPS })} className="flex-row items-center gap-1.5">
      {Array.from({ length: INTRO_STEPS }, (_, i) => (
        <View
          key={i}
          style={{
            width: i === step - 1 ? 28 : 6,
            height: 6,
            borderRadius: 9999,
            backgroundColor: i === step - 1 ? colors['primary-container'] : i < step - 1 ? colors['primary-fixed-dim'] : colors['surface-container-highest'],
          }}
        />
      ))}
    </View>
  );
}

/** Back arrow, the dots and Skip, for intro steps 2 to 4. */
export function IntroHeader({ step, onBack, onSkip }: { step: number; onBack: () => void; onSkip?: () => void }) {
  const t = useT();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('intro.back')} onPress={onBack} className="h-11 w-11 items-center justify-center rounded-full">
        <Icon name="arrow_back" size={24} color={colors['on-surface']} />
      </Pressable>
      <StepDots step={step} />
      {onSkip ? (
        <Pressable accessibilityRole="button" onPress={onSkip} className="h-11 items-end justify-center" style={{ minWidth: 44 }}>
          <Text variant="label-md" weight="800" className="text-on-surface-variant">
            {t('intro.skip')}
          </Text>
        </Pressable>
      ) : (
        <View style={{ width: 44, height: 44 }} />
      )}
    </>
  );
}

/** A two-part title: the plain part, then the part in an accent colour. */
export function IntroTitle({ title, accent, accentColor = colors.primary, size = 28 }: { title: string; accent?: string; accentColor?: string; size?: number }) {
  const style = { fontSize: size, lineHeight: size + 6, letterSpacing: -0.5 };
  return (
    <Text variant="headline-lg" weight="900" accessibilityRole="header" className="text-center" style={style}>
      {title}
      {accent ? (
        <Text variant="headline-lg" weight="900" style={{ ...style, color: accentColor }}>
          {size >= 32 ? '\n' : ' '}
          {accent}
        </Text>
      ) : null}
    </Text>
  );
}

/**
 * The frame every intro screen shares: a 44px top bar, the picture in the middle (it scrolls on a short phone rather
 * than squashing), the title and line under it, and one big button at the bottom.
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
}: {
  header: ReactNode;
  art: ReactNode;
  /** Something between the picture and the title (the Welcome screen's dots). */
  aboveTitle?: ReactNode;
  title: ReactNode;
  body: string;
  cta: string;
  onCta: () => void;
  /** Under the button (the Welcome screen's log-in link). */
  below?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top + 8 }}>
      <View className="h-11 flex-row items-center justify-between gap-space-sm px-gutter">{header}</View>
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16 }}>
        <View className="w-full max-w-md flex-1 items-center justify-center self-center py-space-md">{art}</View>
        {aboveTitle ? <View className="mb-5 items-center">{aboveTitle}</View> : null}
        <Rise>
          <View className="w-full max-w-md items-center gap-2.5 self-center px-space-sm pb-space-lg">
            {title}
            <Text variant="body-md" className="text-center text-on-surface-variant" style={{ maxWidth: 320, lineHeight: 22 }}>
              {body}
            </Text>
          </View>
        </Rise>
      </ScrollView>
      <View className="w-full max-w-md gap-2.5 self-center px-gutter" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
        <TactileButton label={cta} trailingIcon="arrow_forward" labelWeight="900" radius={16} onPress={onCta} />
        {below}
      </View>
    </View>
  );
}

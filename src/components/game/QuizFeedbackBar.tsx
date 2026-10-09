import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { PopIn, SlideUp } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { colors, game, isDark } from '@/theme';
import type { QuizQuestion } from '@/data/quiz';

export type FeedbackState = 'idle' | 'correct' | 'incorrect';

export interface QuizFeedbackBarProps {
  state: FeedbackState;
  question: QuizQuestion;
  canCheck: boolean;
  isLast: boolean;
  onHint: () => void;
  onCheck: () => void;
  onContinue: () => void;
  onFlag: () => void;
}

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

const theme = () => {
  const dark = isDark();
  return {
  correct: {
    strip: ['#22c55e', '#4ade80', '#16a34a'] as const,
    iconBg: dark ? '#14532d' : '#dcfce7',
    icon: 'check_circle',
    iconColor: dark ? '#4ade80' : '#16a34a',
    titleColor: dark ? '#bbf7d0' : '#14532d',
    title: "Awesome! That's correct! 🎉",
    noteBg: dark ? '#10281a' : '#f0fdf4',
  },
  incorrect: {
    strip: ['#ff4d6d', '#ff758f', '#d92546'] as const,
    iconBg: dark ? '#5c1a26' : '#ffe4e6',
    icon: 'cancel',
    iconColor: dark ? '#ff8fa3' : '#d92546',
    titleColor: dark ? '#fecdd3' : '#881337',
    title: 'Not quite — you’ve got this! 💪',
    noteBg: dark ? '#2a1219' : '#fff1f2',
  },
  };
};

/** Pinned action bar: Hint + Check while answering, then the colour-coded feedback sheet. */
export function QuizFeedbackBar({ state, question, canCheck, isLast, onHint, onCheck, onContinue, onFlag }: QuizFeedbackBarProps) {
  if (state === 'idle') {
    return (
      <View className="max-w-[640px] flex-row items-center gap-space-sm self-center px-gutter py-space-md" style={{ width: '100%' }}>
        <TactileButton label="Hint" tone="soft" size="md" fullWidth={false} edgeSize={3} leadingIcon="lightbulb" onPress={onHint} labelWeight="800" />
        <TactileButton label="Check" size="md" flex disabled={!canCheck} onPress={onCheck} labelWeight="800" />
      </View>
    );
  }

  const t = theme()[state];
  return (
    <SlideUp>
      <LinearGradient colors={[...t.strip]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ height: 6 }} />
      <View className="max-w-[640px] gap-space-sm self-center px-gutter py-space-md" style={{ width: '100%' }}>
        <View className="flex-row items-center justify-between">
          <View className="flex-1 flex-row items-center gap-space-xs">
            {state === 'incorrect' ? (
              // A gentle wince, never a scolding: wrong answers are part of learning.
              <PopIn delay={120}>
                <Image source={images.oops} contentFit="contain" style={{ width: 44, height: 42, marginVertical: -4 }} accessibilityLabel="Ollie winces kindly" />
              </PopIn>
            ) : (
              <PopIn delay={120}>
                <View className="h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: t.iconBg }}>
                  <Icon name={t.icon} size={18} color={t.iconColor} />
                </View>
              </PopIn>
            )}
            <Text variant="headline-sm" className="flex-1" style={{ color: t.titleColor }}>
              {t.title}
            </Text>
          </View>
          <Pressable className="h-8 w-8 items-center justify-center" accessibilityRole="button" accessibilityLabel="Flag question" onPress={onFlag}>
            <Icon name="flag" size={20} color={colors.outline} />
          </Pressable>
        </View>

        <Text variant="body-sm" className="rounded-lg p-3 text-on-surface-variant" style={{ backgroundColor: t.noteBg, lineHeight: 21 }}>
          {question.explanation.map((seg, i) =>
            seg.style === 'code' ? (
              <Text
                key={i}
                variant="body-sm"
                style={{ fontFamily: MONO, fontSize: 12, backgroundColor: colors['surface-container'], color: colors['on-surface-variant'] }}
              >
                {` ${seg.text} `}
              </Text>
            ) : (
              <Text key={i} variant="body-sm" weight={seg.style === 'bold' ? '800' : '500'} className={seg.style === 'bold' ? 'text-on-surface' : 'text-on-surface-variant'}>
                {seg.text}
              </Text>
            ),
          )}
        </Text>

        <View className="flex-row items-center gap-space-sm pt-space-xs">
          <TactileButton label="Hint" tone="soft" size="md" fullWidth={false} edgeSize={3} leadingIcon="lightbulb" onPress={onHint} labelWeight="800" />
          {state === 'correct' ? (
            <TactileButton
              label={isLast ? `Finish (+${question.xp} XP)` : `Continue (+${question.xp} XP)`}
              size="md"
              flex
              bgColor="#22c55e"
              edgeColor="#15803d"
              trailingIcon="arrow_forward"
              labelWeight="800"
              onPress={onContinue}
            />
          ) : (
            <TactileButton
              label={isLast ? 'Finish' : 'Continue'}
              size="md"
              flex
              trailingIcon="arrow_forward"
              labelWeight="800"
              onPress={onContinue}
            />
          )}
        </View>
      </View>
    </SlideUp>
  );
}

export const feedbackColors = { correct: '#22c55e', get incorrect() { return game.rose; } };

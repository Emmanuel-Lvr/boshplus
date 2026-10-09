import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Rise, SheetIn } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import type { SpeakState } from '@/lib/speech';
import { colors, game, isDark } from '@/theme';
import { comboTitle } from '@/data/quiz-progress';
import type { QuizQuestion } from '@/data/quiz';

export type FeedbackState = 'idle' | 'correct' | 'incorrect';

export interface QuizFeedbackBarProps {
  state: FeedbackState;
  question: QuizQuestion;
  canCheck: boolean;
  isLast: boolean;
  /** The hint for this question was already shown, so the button says so and rests. */
  hintShown?: boolean;
  /** How many answers in a row are right, counting this one when it is. */
  run?: number;
  onHint: () => void;
  onCheck: () => void;
  onContinue: () => void;
  onFlag: () => void;
  /** Reads the explanation aloud (or stops it); `listenState` is what the voice is doing. Without them the button is not shown. */
  onListen?: () => void;
  listenState?: SpeakState;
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
export function QuizFeedbackBar({ state, question, canCheck, isLast, hintShown, run = 1, onHint, onCheck, onContinue, onFlag, onListen, listenState = 'idle' }: QuizFeedbackBarProps) {
  const tr = useT();
  if (state === 'idle') {
    return (
      <View className="max-w-[640px] flex-row items-center gap-space-sm self-center px-gutter py-space-md" style={{ width: '100%' }}>
        <TactileButton label={hintShown ? 'Hint shown' : 'Hint'} tone="soft" size="md" fullWidth={false} edgeSize={3} leadingIcon="lightbulb" disabled={hintShown} onPress={onHint} labelWeight="800" />
        <TactileButton label="Check" size="md" flex disabled={!canCheck} onPress={onCheck} labelWeight="800" />
      </View>
    );
  }

  const t = theme()[state];
  const title = state === 'correct' ? comboTitle(run) : t.title;
  return (
    <SheetIn>
      <LinearGradient colors={[...t.strip]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ height: 6 }} />
      <View className="max-w-[640px] gap-space-sm self-center px-gutter py-space-md" style={{ width: '100%' }}>
        <Rise delay={50}>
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
                {title}
              </Text>
            </View>
            <View className="flex-row items-center">
              {onListen ? (
                <Pressable
                  className="h-9 w-9 items-center justify-center rounded-full"
                  accessibilityRole="button"
                  accessibilityLabel={listenState === 'idle' ? tr('tutor.listen') : tr('tutor.stopListening')}
                  accessibilityState={{ selected: listenState !== 'idle' }}
                  onPress={onListen}
                  style={{ backgroundColor: listenState === 'idle' ? 'transparent' : colors['primary-fixed'] }}
                >
                  {listenState === 'loading' ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name={listenState === 'playing' ? 'stop' : 'volume_up'} size={20} color={listenState === 'idle' ? colors.outline : colors.primary} />}
                </Pressable>
              ) : null}
              <Pressable className="h-8 w-8 items-center justify-center" accessibilityRole="button" accessibilityLabel="Flag question" onPress={onFlag}>
                <Icon name="flag" size={20} color={colors.outline} />
              </Pressable>
            </View>
          </View>
        </Rise>

        <Rise delay={120}>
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
        </Rise>

        <Rise delay={190}>
          <View className="pt-space-xs">
            {state === 'correct' ? (
              <TactileButton
                label={isLast ? `Finish (+${question.xp} XP)` : `Continue (+${question.xp} XP)`}
                size="md"
                bgColor="#22c55e"
                edgeColor="#15803d"
                trailingIcon="arrow_forward"
                labelWeight="800"
                onPress={onContinue}
              />
            ) : (
              <TactileButton label={isLast ? 'Finish' : 'Continue'} size="md" trailingIcon="arrow_forward" labelWeight="800" onPress={onContinue} />
            )}
          </View>
        </Rise>
      </View>
    </SheetIn>
  );
}

export const feedbackColors = { correct: '#22c55e', get incorrect() { return game.rose; } };

import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { usePop, useShake } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors, game, isDark } from '@/theme';

export type AnswerState = 'default' | 'selected' | 'correct' | 'incorrect';

export interface AnswerTileProps {
  /** Answer key shown in the square badge (A, B, C, D). */
  letter: string;
  text: string;
  state?: AnswerState;
  /** XP awarded, shown on the correct tile. */
  xp?: number;
  disabled?: boolean;
  onPress?: () => void;
}

/** Edge (bottom lip) colour per state — Stitch: default #c5c5d9, correct #1b7a42. */
const edge = (): Record<AnswerState, string> => ({
  default: colors['outline-variant'],
  selected: '#2741D9',
  correct: '#1b7a42',
  incorrect: game['rose-edge'],
});

const gradientFrom = (state: AnswerState) => (isDark() ? { correct: '#10281a', incorrect: '#2a1219' } : { correct: '#eafaf1', incorrect: '#fff1f2' })[state as 'correct' | 'incorrect'];

/** Multiple-choice tile with the tactile 4px edge that sinks on press. */
export function AnswerTile({ letter, text, state = 'default', xp, disabled, onPress }: AnswerTileProps) {
  const revealed = state === 'correct' || state === 'incorrect';
  const accent = state === 'correct' ? '#22c55e' : game.rose;
  const labelColor = isDark() ? (state === 'correct' ? '#86efac' : '#fda4af') : state === 'correct' ? '#15803d' : '#9f1239';
  const from = gradientFrom(state);
  // A wrong answer shakes; a right one gives a little pop.
  const shake = useShake(state === 'incorrect');
  const pop = usePop(state === 'correct', 1.035);

  return (
    <Animated.View style={[shake, pop]}>
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: state === 'selected', disabled }}
      accessibilityLabel={`Answer ${letter}: ${text}`}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => Haptics.selectionAsync()}
    >
      {({ pressed }) => (
        <View
          className="overflow-hidden rounded-xl bg-surface-container-lowest"
          style={{
            transform: [{ translateY: pressed ? 4 : 0 }],
            boxShadow: pressed ? '0 0 0 0 transparent' : `0 4px 0 0 ${edge()[state]}`,
            backgroundColor: state === 'selected' ? colors['primary-fixed'] : undefined,
            borderWidth: state === 'selected' ? 2 : 0,
            borderColor: colors['primary-container'],
          }}
        >
          {from ? (
            <LinearGradient
              colors={[from, colors['surface-container-lowest']]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
            />
          ) : null}
          {revealed ? (
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, backgroundColor: accent }} />
          ) : null}

          <View className="flex-row items-start gap-space-sm p-space-md" style={revealed ? { paddingLeft: 20 } : undefined}>
            <View
              className="h-8 w-8 items-center justify-center rounded-lg"
              style={{
                backgroundColor: revealed ? accent : state === 'selected' ? colors['primary-container'] : colors['surface-container'],
              }}
            >
              {revealed ? (
                <Icon name={state === 'correct' ? 'check' : 'close'} size={20} color={colors['on-primary']} />
              ) : (
                <Text
                  variant="headline-sm"
                  style={{ color: state === 'selected' ? colors['on-primary'] : colors['on-surface-variant'] }}
                >
                  {letter}
                </Text>
              )}
            </View>

            {revealed ? (
              <View className="min-w-0 flex-1 pt-0.5">
                <View className="mb-1 flex-row items-center justify-between gap-1">
                  <Text variant="label-sm" weight="800" style={{ color: labelColor }}>
                    {state === 'correct' ? 'CORRECT ANSWER' : 'INCORRECT'}
                  </Text>
                  {state === 'correct' && xp ? (
                    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: accent }}>
                      <Text variant="label-sm" weight="900" style={{ color: colors['on-primary'], fontSize: 12 }}>
                        +{xp} XP
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text variant="body-md" weight="700">
                  {text}
                </Text>
              </View>
            ) : (
              <Text
                variant="body-md"
                weight={state === 'selected' ? '700' : undefined}
                className="flex-1 pt-0.5"
                style={state === 'selected' ? { color: colors['primary-container'] } : undefined}
              >
                {text}
              </Text>
            )}
          </View>
        </View>
      )}
    </Pressable>
    </Animated.View>
  );
}

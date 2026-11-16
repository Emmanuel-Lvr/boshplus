import * as Haptics from 'expo-haptics';
import Animated from 'react-native-reanimated';

import { Ans, K, Ms } from '@/components/kit';
import { usePop, useShake } from '@/components/ui/motion';
import { useT } from '@/i18n';

export type AnswerState = 'default' | 'selected' | 'correct' | 'incorrect';

export interface AnswerTileProps {
  /** Answer key shown in the square badge (A, B, C, D). */
  letter: string;
  text: string;
  state?: AnswerState;
  /** XP awarded; kept for the callers that pass it (the feedback sheet now shows it). */
  xp?: number;
  disabled?: boolean;
  onPress?: () => void;
}

/** A multiple-choice answer (board "Quiz"): a lettered key and the text; picked, right (mint, with a tick) or wrong (rose, with a cross). */
export function AnswerTile({ letter, text, state = 'default', disabled, onPress }: AnswerTileProps) {
  const t = useT();
  // A wrong answer shakes; a right one gives a little pop.
  const shake = useShake(state === 'incorrect');
  const pop = usePop(state === 'correct', 1.035);
  const look = state === 'default' ? 'idle' : state === 'selected' ? 'on' : state === 'correct' ? 'ok' : 'no';

  return (
    <Animated.View style={[shake, pop]}>
      <Ans
        k={letter}
        label={text}
        state={look}
        disabled={disabled}
        onPress={() => {
          void Haptics.selectionAsync();
          onPress?.();
        }}
        accessibilityLabel={t('ls.answerLetter', { l: letter, opt: text })}
        right={state === 'correct' ? <Ms name="check_circle" color={K.mint} fill /> : state === 'incorrect' ? <Ms name="cancel" color={K.rose} fill /> : undefined}
      />
    </Animated.View>
  );
}

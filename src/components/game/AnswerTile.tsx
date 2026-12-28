import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Ms, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Rich } from '@/components/kit/SoftParts';
import { usePop, useShake } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { isDark } from '@/theme';

export type AnswerState = 'default' | 'selected' | 'correct' | 'incorrect';

export interface AnswerTileProps {
  /** Answer key shown in the square badge (A, B, C, D). */
  letter: string;
  text: string;
  state?: AnswerState;
  /** XP awarded; kept for the callers that pass it (the feedback sheet now shows it). */
  xp?: number;
  disabled?: boolean;
  /** A little shorter, with a tick or cross but no words (the quick check in a lesson, two by two). */
  compact?: boolean;
  onPress?: () => void;
}

/** From this length the words "Correct answer" go under the text instead of beside it. */
const LONG = 14;

/**
 * A multiple-choice answer (canvas "BoshPlus Lesson + Quiz redesign"): a lettered key and the text; picked (violet), right
 * (green, a tick and "Correct answer") or wrong (red, a cross and "Your answer"). Once answered, the others step back.
 */
export function AnswerTile({ letter, text, state = 'default', disabled, compact, onPress }: AnswerTileProps) {
  const t = useT();
  const p = kp();
  const s = soft();
  const dark = isDark();
  const [pressed, setPressed] = useState(false);
  // A wrong answer shakes; a right one gives a little pop.
  const shake = useShake(state === 'incorrect');
  const pop = usePop(state === 'correct', 1.035);
  const quiet = state === 'default' && !!disabled;
  const look =
    state === 'selected'
      ? { bg: s.wash, line: '#7c4dff', key: '#7c4dff', keyInk: '#ffffff', tag: s.ink }
      : state === 'correct'
        ? { bg: dark ? p.mintBg : '#dcf7e6', line: '#16a34a', key: '#11803c', keyInk: '#ffffff', tag: dark ? p.mintInk : '#11803c' }
        : state === 'incorrect'
          ? { bg: dark ? p.roseBg : '#ffe4e9', line: '#e11d48', key: '#c2183f', keyInk: '#ffffff', tag: dark ? p.roseInk : '#c2183f' }
          : quiet
            ? { bg: dark ? p.card : '#fbfaff', line: dark ? p.line : '#e9e5fb', key: s.idle, keyInk: p.sub, tag: p.sub }
            : { bg: p.card, line: s.lip, key: s.track, keyInk: s.ink, tag: s.ink };
  const marked = state === 'correct' || state === 'incorrect';
  const tag = marked && !compact ? t(state === 'correct' ? 'qz.correctAnswer' : 'qz.yourAnswer') : null;
  const under = !!tag && text.length > LONG;
  const words = tag ? (
    <T k="tag" w="900" color={look.tag} style={{ letterSpacing: 0.8 }}>
      {tag}
    </T>
  ) : null;

  return (
    <Animated.View style={[shake, pop]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('ls.answerLetter', { l: letter, opt: text })}${marked ? `. ${t(state === 'correct' ? 'qz.correctAnswer' : 'qz.yourAnswer')}` : ''}`}
        accessibilityState={{ selected: state !== 'default', disabled: !!disabled }}
        disabled={disabled || !onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        onPress={() => {
          haptic.select();
          onPress?.();
        }}
        style={{ marginBottom: 3 }}
      >
        <View
          style={[
            { minHeight: compact ? 54 : 58, paddingVertical: 9, paddingLeft: 12, paddingRight: 14, borderRadius: 16, borderWidth: 2, borderColor: look.line, backgroundColor: look.bg, flexDirection: 'row', alignItems: 'center', gap: compact ? 10 : 12 },
            quiet ? null : pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${look.line}` },
          ]}
        >
          <View style={{ width: compact ? 28 : 32, height: compact ? 28 : 32, borderRadius: 10, backgroundColor: look.key, alignItems: 'center', justifyContent: 'center' }}>
            <T w="900" size={compact ? 14 : 15} lh={19} color={look.keyInk} maxFontSizeMultiplier={1.1}>
              {letter}
            </T>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Rich text={text} w="700" size={text.length <= LONG ? 18 : 16} lh={text.length <= LONG ? 24 : 22} color={quiet ? p.sub : p.text} />
            {under ? words : null}
          </View>
          {under ? null : words}
          {marked ? <Ms name={state === 'correct' ? 'check' : 'close'} size={22} color={look.tag} /> : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

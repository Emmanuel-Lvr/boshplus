import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { images } from '@/assets';
import { Ans, Btn, K, kp, Row, T, type AnsState } from '@/components/kit';
import { Pop } from '@/components/kit';
import { useShake } from '@/components/ui/motion';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import type { TutorBlock } from '@/lib/tutor-blocks';
import type { BlockState } from '@/store/tutor';

import { BlockCard, Burst, XpFloat, blockText } from './shared';

type Quiz = Extract<TutorBlock, { kind: 'quiz' }>;

/**
 * A question inside the answer: pick, Check, and Ollie says why. A right first try earns a little XP (`onRight` decides how
 * much, within the day's allowance). The result is kept with the message, so the chat shows it again when reopened.
 */
export function QuizBlock({ block, state, onState, onRight }: { block: Quiz; state?: BlockState; onState: (patch: BlockState) => void; onRight: () => number }) {
  const p = kp();
  const answered = state?.right !== undefined;
  const [picked, setPicked] = useState<number | null>(answered ? (state?.picked ?? null) : null);
  const [checked, setChecked] = useState(answered);
  const [earned, setEarned] = useState(0);
  const [wrongTick, setWrongTick] = useState(0);
  // Counted here too: while the answer is still arriving nothing is saved, and a retry must never look like a first try.
  const [tries, setTries] = useState(state?.tries ?? 0);
  const right = checked && picked === block.answer;
  const shake = useShake(wrongTick > 0 && wrongTick % 2 === 1);
  const shakeAgain = useShake(wrongTick > 0 && wrongTick % 2 === 0);

  const check = () => {
    if (picked === null) return;
    const ok = picked === block.answer;
    const now = tries + 1;
    setTries(now);
    setChecked(true);
    onState({ picked, right: ok, tries: now });
    if (ok) {
      haptic.success();
      playEvent('answer.right');
      if (now === 1) setEarned(onRight());
    } else {
      haptic.error();
      playEvent('answer.wrong');
      setWrongTick((n) => n + 1);
    }
  };

  const stateOf = (i: number): AnsState => {
    if (!checked) return picked === i ? 'on' : 'idle';
    if (i === picked) return right ? 'ok' : 'no';
    return 'idle';
  };

  return (
    <BlockCard
      label="Check yourself"
      right={
        <View
          style={{
            borderRadius: 99,
            paddingHorizontal: 8,
            paddingVertical: 2,
            backgroundColor: K.gold,
          }}
        >
          <T k="tag" color="#5c4500">
            QUIZ
          </T>
        </View>
      }
    >
      <T k="blg" w="800" style={{ marginBottom: 12 }}>
        {blockText(block.question)}
      </T>
      <Animated.View style={[{ gap: 6 }, wrongTick % 2 === 1 ? shake : shakeAgain]} accessibilityRole="radiogroup">
        {block.options.map((o, i) => (
          <Ans
            key={i}
            k={'ABCDE'[i]}
            label={blockText(o)}
            state={stateOf(i)}
            disabled={right}
            onPress={() => {
              haptic.select();
              playEvent('answer.pick');
              setPicked(i);
              setChecked(false);
            }}
          />
        ))}
      </Animated.View>
      {checked ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            marginTop: 10,
            padding: 10,
            borderRadius: 16,
            backgroundColor: right ? p.mintBg : p.roseBg,
          }}
        >
          <Row gap={10}>
            {right ? (
              <Pop>
                <Image source={images.celebrate} contentFit="contain" style={{ width: 52, height: 52 }} accessibilityIgnoresInvertColors />
              </Pop>
            ) : (
              <Image source={images.hint} contentFit="contain" style={{ width: 52, height: 52 }} accessibilityIgnoresInvertColors />
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T k="tag" color={right ? p.mintInk : p.roseInk}>
                {right ? (earned ? `RIGHT · +${earned} XP` : 'RIGHT') : 'NOT QUITE · TRY AGAIN'}
              </T>
              <T k="sm" lh={19}>
                {right ? blockText(block.why) || 'Well done.' : 'Look at the explanation again, then pick another answer.'}
              </T>
            </View>
          </Row>
          {right && earned ? (
            <>
              <Burst x={36} y={36} />
              <XpFloat xp={earned} style={{ right: 10, top: 4 }} />
            </>
          ) : null}
        </View>
      ) : null}
      {!right ? (
        <View style={{ marginTop: 10 }}>
          <Btn
            label={picked === null ? 'Pick an answer' : checked ? 'Pick another answer' : 'Check'}
            tone={picked === null || checked ? 'off' : 'primary'}
            disabled={picked === null || checked}
            onPress={check}
          />
        </View>
      ) : null}
    </BlockCard>
  );
}

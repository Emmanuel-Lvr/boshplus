import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { images } from '@/assets';
import { kp, Pop, Row, T, type AnsState } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useShake } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import type { TutorBlock } from '@/lib/tutor-blocks';
import type { BlockState } from '@/store/tutor';

import { quiet } from '../quiet';
import { TutorButton } from '../TutorButtons';
import { BlockCard, Burst, XpFloat, blockText } from './shared';

type Quiz = Extract<TutorBlock, { kind: 'quiz' }>;

/** One answer: a letter, the words, and once checked a tick or cross picture with the words that say it (never colour alone). */
function Tile({ k, label, state, disabled, onPress }: { k: string; label: string; state: AnsState; disabled: boolean; onPress: () => void }) {
  const p = kp();
  const q = quiet();
  const t = useT();
  const look = {
    idle: { bg: q.page, border: q.line, width: 1.5, fg: q.text },
    on: { bg: q.accentSoft, border: q.accent, width: 2, fg: q.accentInk },
    ok: { bg: p.mintBg, border: '#22c55e', width: 2, fg: p.mintInk },
    no: { bg: p.roseBg, border: '#ff4d6d', width: 2, fg: p.roseInk },
  }[state];
  const verdict = state === 'ok' ? t('tc.qz.correct') : state === 'no' ? t('tc.qz.incorrect') : null;
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={verdict ? `${label}. ${verdict.toLowerCase()}` : label} accessibilityState={{ selected: state !== 'idle', disabled }} disabled={disabled} onPress={onPress}>
      {({ pressed }) => (
        <View style={{ minHeight: 50, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, borderWidth: look.width, borderColor: look.border, backgroundColor: look.bg, flexDirection: 'row', alignItems: 'center', gap: 12, transform: [{ scale: pressed ? 0.985 : 1 }] }}>
          {state === 'ok' || state === 'no' ? (
            <ArtIcon name={state === 'ok' ? 'ui-done' : 'ui-wrong'} size={28} />
          ) : (
            <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'on' ? q.accent : q.field }}>
              <T w="800" size={13} color={state === 'on' ? q.onAccent : q.sub} maxFontSizeMultiplier={1.1}>
                {k}
              </T>
            </View>
          )}
          <T w={state === 'idle' ? '700' : '800'} size={15} lh={21} color={look.fg} style={{ flex: 1, minWidth: 0 }}>
            {label}
          </T>
          {verdict ? (
            <T k="tag" size={10} color={look.fg}>
              {verdict}
            </T>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/**
 * A question inside the answer: pick, Check, and Ollie says why. A right first try earns a little XP (`onRight` decides how
 * much, within the day's allowance). The result is kept with the message, so the chat shows it again when reopened.
 */
export function QuizBlock({ block, state, onState, onRight }: { block: Quiz; state?: BlockState; onState: (patch: BlockState) => void; onRight: () => number }) {
  const p = kp();
  const t = useT();
  const answered = state?.right !== undefined;
  const [picked, setPicked] = useState<number | null>(answered ? (state?.picked ?? null) : null);
  const [checked, setChecked] = useState(answered);
  const [earned, setEarned] = useState(0);
  const [wrongTick, setWrongTick] = useState(0);
  // Counted here too: while the answer is still arriving nothing is saved, and a retry must never look like a first try.
  const [tries, setTries] = useState(state?.tries ?? 0);
  const right = checked && picked === block.answer;
  /** Two wrong tries: Ollie stops making the student guess and shows the right answer, kindly. */
  const shown = checked && !right && tries >= 2;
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
    if (shown && i === block.answer) return 'ok';
    return 'idle';
  };

  return (
    <BlockCard
      label={t('tc.qz.title')}
      art="explore-quiz"
      right={
        earned ? (
          <Row gap={4} style={{ borderRadius: 99, paddingLeft: 4, paddingRight: 10, paddingVertical: 3, backgroundColor: '#ffc93c', boxShadow: '0 2px 0 0 #dda312' }}>
            <ArtIcon name="ui-xp" size={18} />
            <T k="tag" color="#14142b">{`+${earned} XP`}</T>
          </Row>
        ) : null
      }
    >
      <T k="blg" w="800" style={{ marginBottom: 12 }}>
        {blockText(block.question)}
      </T>
      <Animated.View style={[{ gap: 8 }, wrongTick % 2 === 1 ? shake : shakeAgain]} accessibilityRole="radiogroup">
        {block.options.map((o, i) => (
          <Tile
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
            backgroundColor: quiet().field,
          }}
        >
          <Row gap={10}>
            {right ? (
              <Pop>
                <Image source={images.celebrate} contentFit="contain" style={{ width: 52, height: 52 }} accessibilityIgnoresInvertColors />
              </Pop>
            ) : (
              <Image source={shown ? images.oops : images.hint} contentFit="contain" style={{ width: 52, height: 52 }} accessibilityIgnoresInvertColors />
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T k="tag" color={right ? p.mintInk : quiet().accentInk}>
                {right ? t('tc.qz.right') : shown ? t('tc.qz.show') : t('tc.qz.notQuite')}
              </T>
              <T k="sm" lh={19}>
                {right
                  ? blockText(block.why) || t('tc.qz.well')
                  : shown
                    ? t('tc.qz.itIs', { letter: 'ABCDE'[block.answer], option: blockText(block.options[block.answer]), why: blockText(block.why) }).trim()
                    : t('tc.qz.look')}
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
      {/* Once Ollie has shown the answer there is nothing left to pick, so the button goes. */}
      {!right && !shown ? (
        <View style={{ marginTop: 12 }}>
          <TutorButton main label={picked === null ? t('tc.qz.pick') : checked ? t('tc.qz.pickOther') : t('tc.qz.check')} disabled={picked === null || checked} onPress={check} />
        </View>
      ) : null}
    </BlockCard>
  );
}

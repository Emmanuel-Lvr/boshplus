import { Image } from 'expo-image';
import { Platform, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Foot, IconBtn, K, KPill, Row, T, kp } from '@/components/kit';
import { PopIn, Rise, SheetIn } from '@/components/ui/motion';
import { comboTitle } from '@/data/quiz-progress';
import type { QuizQuestion } from '@/data/quiz';
import { useT } from '@/i18n';
import type { SpeakState } from '@/lib/speech';
import { game } from '@/theme';

export type FeedbackState = 'idle' | 'correct' | 'incorrect';

export interface QuizFeedbackBarProps {
  state: FeedbackState;
  question: QuizQuestion;
  canCheck: boolean;
  isLast: boolean;
  /** Kept for the callers that pass it: the hint is now asked for inside the page, so the bar has no Hint button. */
  hintShown?: boolean;
  /** How many answers in a row are right, counting this one when it is. */
  run?: number;
  onHint?: () => void;
  onCheck: () => void;
  onContinue: () => void;
  onFlag: () => void;
  /** Reads the explanation aloud (or stops it); `listenState` is what the voice is doing. Without them the button is not shown. */
  onListen?: () => void;
  listenState?: SpeakState;
}

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** Pinned action bar: Check while answering, then the colour-coded feedback sheet (board "Quiz"). */
export function QuizFeedbackBar({ state, question, canCheck, isLast, run = 1, onCheck, onContinue, onFlag, onListen, listenState = 'idle' }: QuizFeedbackBarProps) {
  const t = useT();
  const p = kp();
  if (state === 'idle') {
    return (
      <Foot>
        <Btn label={t('qz.check')} tone={canCheck ? 'primary' : 'off'} disabled={!canCheck} onPress={onCheck} />
      </Foot>
    );
  }

  const right = state === 'correct';
  const ink = right ? p.mintInk : p.roseInk;
  const title = right ? (run >= 2 ? comboTitle(run) : t('qz.right')) : t('qz.wrong');
  const listening = listenState !== 'idle';
  return (
    <SheetIn>
      <Foot style={{ backgroundColor: right ? p.mintBg : p.roseBg, borderTopColor: right ? K.mint : K.rose, gap: 12 }} >
        <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
          <Rise delay={50}>
            <Row gap={12} top>
              <PopIn delay={120}>
                <Image source={right ? images.celebrate : images.oops} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityLabel={right ? '' : t('qz.oopsA11y')} />
              </PopIn>
              <Col gap={2} f1>
                <T k="h3" color={ink} accessibilityRole="header">
                  {title}
                </T>
                {right && run >= 2 ? (
                  <T k="sm" w="700" color={ink}>
                    {t('qz.rowKeep', { n: run })}
                  </T>
                ) : null}
              </Col>
              {right ? (
                <PopIn delay={220}>
                  <KPill xp lg label={t('qz.xpGain', { xp: question.xp })} />
                </PopIn>
              ) : null}
            </Row>
          </Rise>

          <Rise delay={120}>
            <Row gap={4} top>
              <T k="sm" color={ink} style={{ flex: 1, lineHeight: 21 }}>
                {question.explanation.map((seg, i) =>
                  seg.style === 'code' ? (
                    <T key={i} k="sm" color={ink} style={{ fontFamily: MONO }}>
                      {` ${seg.text} `}
                    </T>
                  ) : (
                    <T key={i} k="sm" w={seg.style === 'bold' ? '900' : '700'} color={ink}>
                      {seg.text}
                    </T>
                  ),
                )}
              </T>
              <Col>
                {onListen ? <IconBtn icon={listening ? 'stop' : 'volume_up'} label={listening ? t('tutor.stopListening') : t('qz.listenExplain')} color={ink} onPress={onListen} /> : null}
                <IconBtn icon="flag" label={t('qz.flag')} color={ink} onPress={onFlag} />
              </Col>
            </Row>
          </Rise>

          <Rise delay={190}>
            <Btn tone={right ? 'mint' : 'danger'} label={isLast ? t('qz.finish') : t('qz.continue')} onPress={onContinue} />
          </Rise>
        </View>
      </Foot>
    </SheetIn>
  );
}

export const feedbackColors = { correct: '#22c55e', get incorrect() { return game.rose; } };

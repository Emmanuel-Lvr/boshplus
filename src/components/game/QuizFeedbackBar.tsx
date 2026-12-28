import { Platform } from 'react-native';

import { Btn, Foot, IconBtn, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Rich } from '@/components/kit/SoftParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { comboTitle } from '@/data/quiz-progress';
import type { QuizQuestion } from '@/data/quiz';
import { useT } from '@/i18n';
import type { SpeakState } from '@/lib/speech';

import { AnswerSheet, answerInk } from './AnswerSheet';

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
  /** A wrong answer went into Fix my mistakes, so the sheet may say so. */
  saved?: boolean;
  onHint?: () => void;
  onCheck: () => void;
  onContinue: () => void;
  onFlag: () => void;
  /** Reads the explanation aloud (or stops it); `listenState` is what the voice is doing. Without them the button is not shown. */
  onListen?: () => void;
  listenState?: SpeakState;
}

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/**
 * Pinned action bar: Check while answering, then the answer sheet (canvas "BoshPlus Lesson + Quiz redesign"): a white sheet
 * with a green or red edge that slides up with what was right and why. The screen's footer must have no background of its
 * own while the sheet shows (`sheetFooter`), so the page is seen behind its round corners.
 */
export function QuizFeedbackBar({ state, question, canCheck, isLast, run = 1, saved, onCheck, onContinue, onFlag, onListen, listenState = 'idle' }: QuizFeedbackBarProps) {
  const t = useT();
  const p = kp();
  const s = soft();
  if (state === 'idle') {
    return (
      <Foot style={{ backgroundColor: s.page, borderTopColor: s.lip }}>
        <Btn label={t('qz.check')} tone={canCheck ? 'violet' : 'off'} disabled={!canCheck} onPress={onCheck} />
      </Foot>
    );
  }

  const right = state === 'correct';
  const { ink, bg } = answerInk(right);
  const listening = listenState !== 'idle';
  return (
    <AnswerSheet right={right} title={right ? (run >= 2 ? comboTitle(run, t) : t('qz.right')) : t('qz.wrong')} sub={right ? (run >= 2 ? t('qz.keepGoing') : t('qz.whyRight')) : t('qz.howWorks')} xp={right ? question.xp : undefined}>
      <Rise delay={120}>
        <Row gap={0} style={{ paddingVertical: 8, paddingLeft: 14, paddingRight: 4, borderRadius: 16, backgroundColor: bg }}>
          <T lh={22} w="700" color={ink} style={{ flex: 1, paddingVertical: 4 }}>
            {question.explanation.map((seg, i) =>
              seg.style === 'code' ? (
                <T key={i} color={ink} style={{ fontFamily: MONO }}>
                  {` ${seg.text} `}
                </T>
              ) : (
                <Rich key={i} text={seg.text} lh={22} w={seg.style === 'bold' ? '900' : '700'} color={ink} />
              ),
            )}
          </T>
          {onListen ? <IconBtn icon={listening ? 'stop' : 'volume_up'} label={listening ? t('tutor.stopListening') : t('qz.listenExplain')} color={ink} onPress={onListen} /> : null}
          <IconBtn icon="flag" size={22} label={t('qz.flag')} color={ink} onPress={onFlag} style={{ marginLeft: -6 }} />
        </Row>
      </Rise>

      {!right && saved ? (
        <Rise delay={160}>
          <Row gap={10}>
            <ArtIcon name="mistakes" size={32} />
            <T k="sm" size={14} lh={19} w="700" color={p.sub} style={{ flex: 1 }}>
              {t('qz.saved')}
            </T>
          </Row>
        </Rise>
      ) : null}

      <Rise delay={190}>
        <Btn tone={right ? 'right' : 'wrong'} label={isLast ? t('qz.finish') : t('qz.continue')} trailingIcon="arrow_forward" onPress={onContinue} />
      </Rise>
    </AnswerSheet>
  );
}

/** What the screen passes to `Screen` around this bar: the page colour under Check, nothing at all behind the sheet. */
export const sheetFooter = (state: FeedbackState) => ({ footerBackground: state === 'idle' ? soft().page : 'transparent', footerShadow: 'none' });

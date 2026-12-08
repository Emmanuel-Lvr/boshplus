import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, IconBtn, K, KCard, Ms, Row, T, kp, tint, type Tone } from '@/components/kit';
import { counts } from '@/exams/rules';
import { useT } from '@/i18n';

/**
 * All the questions at a glance (answered, not answered, flagged, current): tap one to go to it. With `handIn` it is also
 * where the student hands the exam in, after seeing what is left.
 */
export function QuestionGrid({
  visible,
  answers,
  flags,
  current,
  secondsLeft,
  onGo,
  onClose,
  onHandIn,
}: {
  visible: boolean;
  answers: readonly (number | null)[];
  flags: readonly boolean[];
  current: number;
  /** Exam mode's time left, for the hand-in note. */
  secondsLeft: number | null;
  onGo: (idx: number) => void;
  onClose: () => void;
  onHandIn: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const c = counts(answers, flags);
  const minutes = secondsLeft === null ? null : Math.max(1, Math.ceil(secondsLeft / 60));
  const p = kp();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('exams.close')} onPress={onClose} style={{ flex: 1, backgroundColor: p.scrim }} />
      <View accessibilityViewIsModal style={{ gap: 16, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 16 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.field }} />
        <Row between>
          <T k="h3" style={{ flex: 1 }} accessibilityRole="header">
            {t('exams.allQuestions')}
          </T>
          <IconBtn solid icon="close" label={t('exams.close')} onPress={onClose} />
        </Row>
        <Row gap={12} wrap>
          <Legend swatch={<View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: K.blue }} />} label={t('exams.legendAnswered')} />
          <Legend swatch={<View style={{ width: 14, height: 14, borderRadius: 4, borderWidth: 2, borderColor: p.line, backgroundColor: p.card }} />} label={t('exams.legendOpen')} />
          <Legend swatch={<Ms name="flag" fill size={16} color={K.orange} />} label={t('exams.legendFlagged')} />
        </Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {answers.map((a, i) => {
            const open = a === null;
            const flagged = !!flags[i];
            const here = i === current;
            const label = [t('exams.questionN', { n: i + 1 }), open ? t('exams.legendOpen') : t('exams.legendAnswered'), flagged ? t('exams.legendFlagged') : null, here ? t('exams.current') : null].filter(Boolean).join(', ');
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => onGo(i)}
                style={{
                  width: '11.4%',
                  height: 40,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: open ? p.card : K.blue,
                  borderWidth: flagged ? 2.5 : open ? 1.5 : 0,
                  borderColor: flagged ? K.orange : p.line,
                  boxShadow: `0 3px 0 0 ${open ? p.line : '#2741d9'}`,
                  outlineWidth: here ? 3 : 0,
                  outlineColor: K.gold,
                  outlineStyle: 'solid',
                  outlineOffset: 2,
                }}
              >
                <T k="lbl" color={open ? p.text : '#ffffff'}>
                  {i + 1}
                </T>
              </Pressable>
            );
          })}
        </View>
        <KCard flat style={{ gap: 10 }}>
          <T w="900">{t('exams.readyTitle')}</T>
          <Row gap={8}>
            <Count n={c.answered} label={t('exams.countAnswered')} tone="blue" />
            <Count n={c.unanswered} label={t('exams.countOpen')} tone="grey" />
            <Count n={c.flagged} label={t('exams.countFlagged')} tone="orange" />
          </Row>
          <T k="sm" color={p.sub}>
            {[minutes !== null ? t('exams.timeLeftNote', { n: minutes }) : null, c.unanswered ? t('exams.blankNote') : null, t('exams.savedNote')].filter(Boolean).join(' ')}
          </T>
        </KCard>
        <Row gap={8}>
          <Btn flex tone="soft" label={t('exams.keepGoing')} onPress={onClose} />
          <Btn flex label={t('exams.handIn')} onPress={onHandIn} />
        </Row>
      </View>
    </Modal>
  );
}

function Legend({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <Row gap={6}>
      {swatch}
      <T k="sm" w="800" color={kp().sub}>
        {label}
      </T>
    </Row>
  );
}

function Count({ n, label, tone }: { n: number; label: string; tone: Tone }) {
  const look = tint(tone);
  return (
    <View style={{ minWidth: 0, flex: 1, alignItems: 'center', borderRadius: 14, paddingHorizontal: 4, paddingVertical: 8, backgroundColor: look.bg }}>
      <T k="num" color={look.fg}>
        {n}
      </T>
      <T k="tag" color={look.fg} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

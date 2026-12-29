import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Btn, Col, IconBtn, K, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { counts } from '@/exams/rules';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';

const IN_A_ROW = 5;

/**
 * All the questions in one sheet (answered, empty, flagged, and the one open now): tap one to go to it. The only place an exam
 * is handed in, so the student always sees what is still empty first; while something is, the big button goes there.
 */
export function QuestionGrid({ visible, answers, flags, current, onGo, onClose, onHandIn }: { visible: boolean; answers: readonly (number | null)[]; flags: readonly boolean[]; current: number; onGo: (idx: number) => void; onClose: () => void; onHandIn: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const p = kp();
  const s = soft();
  const c = counts(answers, flags);
  const empty = answers.findIndex((a) => a === null);
  const rows = Array.from({ length: Math.ceil(answers.length / IN_A_ROW) }, (_, r) => r);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('exams.close')} onPress={onClose} style={{ flex: 1, backgroundColor: p.scrim }} />
      <View accessibilityViewIsModal style={{ maxHeight: height - insets.top - 12, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, paddingHorizontal: 16, paddingTop: 18, paddingBottom: insets.bottom + 12 }}>
        <Row gap={12}>
          <T size={23} lh={29} w="900" style={{ flex: 1 }} accessibilityRole="header">
            {t('exams.allQuestions')}
          </T>
          <IconBtn solid icon="close" label={t('exams.close')} onPress={onClose} />
        </Row>
        <Row gap={16} wrap style={{ marginTop: 10, marginBottom: 14, rowGap: 6 }}>
          <Legend swatch={<View style={{ width: 16, height: 16, borderRadius: 5, backgroundColor: K.violet }} />} label={t('xn.nAnswered', { n: c.answered })} />
          <Legend swatch={<View style={{ width: 16, height: 16, borderRadius: 5, borderWidth: 2, borderStyle: 'dashed', borderColor: '#a78bff' }} />} label={t('xn.nEmpty', { n: c.unanswered })} />
          {c.flagged ? <Legend swatch={<FlagDot size={20} />} label={t('xn.nFlagged', { n: c.flagged })} /> : null}
        </Row>
        {/* A long paper scrolls here, so handing in stays in reach. */}
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12, paddingTop: 8, paddingHorizontal: 5, paddingBottom: 6 }} showsVerticalScrollIndicator={false}>
          {rows.map((r) => (
            <View key={r} style={{ flexDirection: 'row', gap: 11 }}>
              {Array.from({ length: IN_A_ROW }, (_, col) => {
                const i = r * IN_A_ROW + col;
                if (i >= answers.length) return <View key={col} style={{ flex: 1 }} />;
                const open = answers[i] === null;
                const flagged = !!flags[i];
                const here = i === current;
                const label = [t('exams.questionN', { n: i + 1 }), open ? t('xn.empty') : t('exams.countAnswered'), flagged ? t('exams.countFlagged') : null, here ? t('exams.current') : null].filter(Boolean).join(', ');
                return (
                  <Pressable
                    key={col}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    onPress={() => {
                      haptic.tap();
                      onGo(i);
                    }}
                    style={{ flex: 1 }}
                  >
                    <View
                      style={{
                        height: 50,
                        borderRadius: 15,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 2,
                        borderStyle: open ? 'dashed' : 'solid',
                        borderColor: open ? '#a78bff' : K.violet,
                        backgroundColor: open ? 'transparent' : K.violet,
                        outlineWidth: here ? 3 : 0,
                        outlineColor: K.gold,
                        outlineStyle: 'solid',
                        outlineOffset: 2,
                      }}
                    >
                      <T size={17} lh={22} w="900" color={open ? s.ink : '#ffffff'} maxFontSizeMultiplier={1.15}>
                        {i + 1}
                      </T>
                      {flagged ? (
                        <View style={{ position: 'absolute', right: -7, top: -8 }}>
                          <FlagDot size={22} />
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>
        <Row gap={12} style={{ marginTop: 12, padding: 12, borderRadius: 18, backgroundColor: s.page }}>
          <Image source={images.handIn} contentFit="contain" style={{ width: 58, height: 58 }} accessible={false} accessibilityIgnoresInvertColors />
          <Col f1>
            <T size={17} lh={23} w="900">
              {t('exams.readyTitle')}
            </T>
            <T size={14} lh={20} w="600" color={p.sub}>
              {c.unanswered ? t('xn.emptyNote') : t('xn.allDone')}
            </T>
          </Col>
        </Row>
        <Col gap={10} style={{ marginTop: 14 }}>
          {empty >= 0 ? <Btn tone="gold" label={t('xn.goEmpty')} trailingIcon="arrow_forward" onPress={() => onGo(empty)} /> : null}
          <Btn tone={empty >= 0 ? 'lilac' : 'gold'} label={t('xn.handInMine')} onPress={onHandIn} />
        </Col>
      </View>
    </Modal>
  );
}

const FlagDot = ({ size }: { size: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: K.gold }}>
    <Ms name="flag" fill size={size * 0.64} color="#4a3700" />
  </View>
);

const Legend = ({ swatch, label }: { swatch: ReactNode; label: string }) => (
  <Row gap={6}>
    {swatch}
    <T size={14} lh={19} w="800">
      {label}
    </T>
  </Row>
);

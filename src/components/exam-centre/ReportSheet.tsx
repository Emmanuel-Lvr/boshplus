import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, Col, Field, IconBtn, K, KCard, Ms, Row, T, kp } from '@/components/kit';
import { examsApi, ExamError } from '@/exams/api';
import type { ReportReason, ReportSource } from '@/exams/types';
import { useSheetSound } from '@/hooks/use-sound';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { ArtIcon } from '@/components/ui/ArtIcon';

/**
 * "Report a problem": what is wrong with a paper (or one of Ollie's questions), and a short note if the student wants. The
 * owner reads the reports on the Moderation page. The reasons offered depend on what is reported.
 */

const REASONS: Record<'paper' | 'question', ReportReason[]> = {
  paper: ['missing_pages', 'wrong_details', 'broken_file', 'rights', 'other'],
  question: ['wrong_answer', 'unclear', 'other'],
};
const LABEL: Record<ReportReason, StringKey> = {
  missing_pages: 'paperReport.missing_pages',
  wrong_details: 'paperReport.wrong_details',
  rights: 'paperReport.rights',
  broken_file: 'paperReport.broken_file',
  wrong_answer: 'paperReport.wrong_answer',
  unclear: 'paperReport.unclear',
  other: 'paperReport.other',
};

export interface ReportTarget {
  source: ReportSource;
  ref: string;
  title: string;
  /** A whole paper, or one question of it. */
  what: 'paper' | 'question';
}

type Phase = { kind: 'choosing' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string };

export function ReportSheet({ target, onClose }: { target: ReportTarget | null; onClose: () => void }) {
  useSheetSound(!!target);
  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={onClose}>
      {/* Remounted for each report, so it always starts empty. */}
      {target ? <ReportBody key={`${target.source}:${target.ref}`} target={target} onClose={onClose} /> : null}
    </Modal>
  );
}

function ReportBody({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'choosing' });

  const send = async () => {
    if (!reason) return;
    setPhase({ kind: 'sending' });
    try {
      await examsApi.report({ source: target.source, ref: target.ref, reason, note: note.trim(), title: target.title });
      haptic.success();
      setPhase({ kind: 'sent' });
    } catch (e) {
      setPhase({ kind: 'error', message: e instanceof ExamError && e.code === 'offline' ? t('paperReport.offline') : e instanceof Error ? e.message : t('library.wentWrong') });
    }
  };

  const p = kp();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('exams.close')} onPress={onClose} style={{ flex: 1, backgroundColor: p.scrim }} />
      <View accessibilityViewIsModal style={{ gap: 16, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 16 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.field }} />
        <Row gap={10}>
          <ArtIcon name="ui-flag" size={44} />
          <Col f1>
            <T k="h3" accessibilityRole="header">
              {target.what === 'question' ? t('paperReport.titleQuestion') : t('paperReport.title')}
            </T>
            <T k="sm" color={p.sub} numberOfLines={1}>
              {target.title}
            </T>
          </Col>
          <IconBtn solid icon="close" label={t('exams.close')} onPress={onClose} />
        </Row>
        {phase.kind === 'sent' ? (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 16 }}>
            <ArtIcon name="quest-done" size={60} />
            <T k="h3" center>
              {t('paperReport.thanks')}
            </T>
            <T center color={p.sub}>
              {t('paperReport.thanksBody')}
            </T>
            <View style={{ marginTop: 8, alignSelf: 'stretch' }}>
              <Btn label={t('exams.close')} onPress={onClose} />
            </View>
          </View>
        ) : (
          <>
            <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
              {REASONS[target.what].map((r) => {
                const on = r === reason;
                return (
                  <KCard
                    key={r}
                    tight
                    sel={on}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      haptic.select();
                      setReason(r);
                    }}
                  >
                    <Row gap={12}>
                      <Ms name={on ? 'radio_button_checked' : 'radio_button_unchecked'} size={22} color={on ? K.blue : p.mute} />
                      <T w="800" style={{ flex: 1, minWidth: 0 }}>
                        {t(LABEL[r])}
                      </T>
                    </Row>
                  </KCard>
                );
              })}
            </View>
            <Field value={note} onChangeText={(v) => setNote(v.slice(0, 500))} placeholder={t('paperReport.notePlaceholder')} multiline accessibilityLabel={t('paperReport.noteLabel')} style={{ minHeight: 80 }} />
            {phase.kind === 'error' ? (
              <T k="sm" color={K.rose}>
                {phase.message}
              </T>
            ) : null}
            <Btn tone={reason ? 'primary' : 'off'} label={phase.kind === 'sending' ? t('library.loading') : t('paperReport.send')} disabled={!reason || phase.kind === 'sending'} onPress={() => void send()} />
          </>
        )}
      </View>
    </>
  );
}

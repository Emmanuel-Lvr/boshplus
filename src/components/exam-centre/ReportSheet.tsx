import { useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { examsApi, ExamError } from '@/exams/api';
import type { ReportReason, ReportSource } from '@/exams/types';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, FONT_SCALE_CAP } from '@/theme';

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

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('exams.close')} onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(25,25,48,0.45)' }} />
      <View accessibilityViewIsModal className="gap-space-md rounded-t-[28px] bg-surface px-margin pt-space-md" style={{ paddingBottom: insets.bottom + 16 }}>
        <View className="flex-row items-center">
          <View className="min-w-0 flex-1">
            <Text variant="headline-sm" accessibilityRole="header">
              {target.what === 'question' ? t('paperReport.titleQuestion') : t('paperReport.title')}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={1}>
              {target.title}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('exams.close')} onPress={onClose} className="h-12 w-12 items-center justify-center rounded-full bg-surface-container">
            <Icon name="close" size={22} color={colors['on-surface']} />
          </Pressable>
        </View>

        {phase.kind === 'sent' ? (
          <View className="items-center gap-2 py-space-md">
            <Icon name="task_alt" size={40} color={colors.primary} />
            <Text variant="headline-sm" className="text-center">
              {t('paperReport.thanks')}
            </Text>
            <Text variant="body-md" className="text-center text-on-surface-variant">
              {t('paperReport.thanksBody')}
            </Text>
            <View className="mt-2 self-stretch">
              <TactileButton label={t('exams.close')} onPress={onClose} />
            </View>
          </View>
        ) : (
          <>
            <View accessibilityRole="radiogroup" className="gap-2">
              {REASONS[target.what].map((r) => {
                const on = r === reason;
                return (
                  <Pressable
                    key={r}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      haptic.select();
                      setReason(r);
                    }}
                    className="min-h-12 flex-row items-center gap-3 rounded-2xl px-4 py-3"
                    style={{ backgroundColor: on ? colors['primary-fixed'] : colors['surface-container-low'] }}
                  >
                    <Icon name={on ? 'radio_button_checked' : 'radio_button_unchecked'} size={22} color={on ? colors.primary : colors.outline} />
                    <Text variant="body-md" weight="800" className="min-w-0 flex-1">
                      {t(LABEL[r])}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              value={note}
              onChangeText={(v) => setNote(v.slice(0, 500))}
              placeholder={t('paperReport.notePlaceholder')}
              placeholderTextColor={colors.outline}
              multiline
              accessibilityLabel={t('paperReport.noteLabel')}
              className="min-h-20 rounded-2xl bg-surface-container-lowest px-4 py-3 text-on-surface"
              style={{ borderWidth: 1, borderColor: colors['outline-variant'], fontSize: 16, textAlignVertical: 'top' }}
            />
            {phase.kind === 'error' ? (
              <Text variant="body-sm" style={{ color: colors.error }}>
                {phase.message}
              </Text>
            ) : null}
            <TactileButton label={phase.kind === 'sending' ? t('library.loading') : t('paperReport.send')} disabled={!reason || phase.kind === 'sending'} onPress={() => void send()} />
          </>
        )}
      </View>
    </>
  );
}

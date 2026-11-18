import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import type { AcademicPath } from '@/academic/types';
import { SheetIn } from '@/components/ui/motion';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useSheetSound } from '@/hooks/use-sound';
import { smartScanApi, SmartScanError } from '@/smartscan/api';
import { colors } from '@/theme';

const REASONS = [
  { id: 'wrong_text', label: 'The words or maths are wrong', icon: 'abc' },
  { id: 'wrong_figure', label: 'The diagram is wrong or cut off', icon: 'crop' },
  { id: 'missing_part', label: 'A part of the question is missing', icon: 'playlist_add_check' },
] as const;

/** "Something wrong? Tell us": the question goes to the top of our team's review list. */
export function ReportSheet({ path, questionId, visible, onClose, preset }: { path: AcademicPath; questionId: number; visible: boolean; onClose: () => void; preset?: (typeof REASONS)[number]['id'] }) {
  useSheetSound(visible);
  const [reason, setReason] = useState<(typeof REASONS)[number]['id'] | null>(preset ?? null);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | string>('idle');
  const close = () => {
    onClose();
    setTimeout(() => {
      setState('idle');
      setReason(preset ?? null);
    }, 300);
  };
  const send = async () => {
    if (!reason) return;
    setState('sending');
    try {
      await smartScanApi.report(path, questionId, reason);
      setState('sent');
    } catch (error) {
      setState(error instanceof SmartScanError ? error.message : 'That could not be sent. Please try again.');
    }
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable accessibilityLabel="Close" onPress={close} className="flex-1 justify-end" style={{ backgroundColor: 'rgba(25,25,48,0.55)' }}>
        <SheetIn>
          <Pressable accessibilityRole="none" onPress={() => {}} className="gap-3 rounded-t-[28px] bg-surface px-4 pb-8 pt-5">
            {state === 'sent' ? (
              <>
                <View className="items-center gap-2 py-2">
                  <ArtIcon name="quest-done" size={64} />
                  <Text variant="headline-sm" className="text-center text-on-surface">
                    Thank you
                  </Text>
                  <Text variant="body-md" className="text-center text-on-surface-variant">
                    Our team will compare this question with the paper. The PDF is always the original.
                  </Text>
                </View>
                <TactileButton label="Done" onPress={close} fullWidth />
              </>
            ) : (
              <>
                <Text variant="headline-sm" className="text-on-surface" accessibilityRole="header">
                  What is wrong?
                </Text>
                {REASONS.map((r) => {
                  const on = reason === r.id;
                  return (
                    <Pressable
                      key={r.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => setReason(r.id)}
                      className="min-h-12 flex-row items-center gap-3 rounded-2xl px-3.5 py-2.5"
                      style={{ borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : colors['outline-variant'], backgroundColor: colors['surface-container-lowest'] }}
                    >
                      <Icon name={r.icon} size={22} color={on ? colors.primary : colors['on-surface-variant']} />
                      <Text variant="body-md" weight="800" className="flex-1 text-on-surface">
                        {r.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {state !== 'idle' && state !== 'sending' ? (
                  <Text variant="body-sm" className="text-error">
                    {state}
                  </Text>
                ) : null}
                <TactileButton label={state === 'sending' ? 'Sending…' : 'Send'} onPress={send} disabled={!reason || state === 'sending'} fullWidth />
              </>
            )}
          </Pressable>
        </SheetIn>
      </Pressable>
    </Modal>
  );
}

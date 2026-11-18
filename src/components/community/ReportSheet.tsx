import { Modal, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useSheetSound } from '@/hooks/use-sound';
import { useT, type StringKey } from '@/i18n';
import type { ReportReason } from '@/community/api';
import { colors } from '@/theme';

const REASONS: { id: ReportReason; label: StringKey; icon: string }[] = [
  { id: 'unsafe', label: 'report.unsafe', icon: 'report' },
  { id: 'personal_info', label: 'report.personal_info', icon: 'lock' },
  { id: 'spam', label: 'report.spam', icon: 'block' },
  { id: 'wrong', label: 'report.wrong', icon: 'error' },
  { id: 'other', label: 'report.other', icon: 'flag' },
];

/** "Why are you reporting this?": a bottom sheet with the reasons a student can pick. */
export function ReportSheet({ visible, onPick, onClose }: { visible: boolean; onPick: (reason: ReportReason) => void; onClose: () => void }) {
  useSheetSound(visible);
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} className="flex-1 justify-end" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}>
        {/* A tap on the sheet itself must not close it. */}
        <Pressable accessible={false} className="gap-1 rounded-t-3xl bg-surface-container-lowest px-space-md pt-space-md" style={{ paddingBottom: insets.bottom + 16 }}>
          <Text variant="headline-sm">{t('report.title')}</Text>
          <Text variant="body-sm" className="mb-2 text-on-surface-variant">
            {t('report.subtitle')}
          </Text>
          {REASONS.map((r) => (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => onPick(r.id)} className="h-12 flex-row items-center gap-3 rounded-xl px-2">
              <Icon name={r.icon} size={22} color={colors['on-surface-variant']} />
              <Text variant="body-md">{t(r.label)}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={onClose} className="mt-1 h-12 items-center justify-center rounded-xl bg-surface-container">
            <Text variant="label-md">{t('report.cancel')}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

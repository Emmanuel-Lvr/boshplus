import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, K, Ms, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useSheetSound } from '@/hooks/use-sound';
import { useT, type StringKey } from '@/i18n';
import type { ReportReason } from '@/community/api';
import { haptic } from '@/lib/haptics';

const REASONS: { id: ReportReason; label: StringKey; icon: string; color: string | null }[] = [
  { id: 'unsafe', label: 'sq.r.unsafe', icon: 'report', color: '#d92d3a' },
  { id: 'personal_info', label: 'sq.r.personal', icon: 'lock', color: null },
  { id: 'spam', label: 'sq.r.spam', icon: 'block', color: '#757688' },
  { id: 'wrong', label: 'sq.r.wrong', icon: 'error', color: '#b85a00' },
  { id: 'other', label: 'sq.r.other', icon: 'more_horiz', color: '#757688' },
];

/** Board 11, "Why are you reporting this?": a bottom sheet where the student picks a reason, then sends it. */
export function ReportSheet({ visible, onPick, onClose }: { visible: boolean; onPick: (reason: ReportReason) => void; onClose: () => void }) {
  useSheetSound(visible);
  const insets = useSafeAreaInsets();
  const t = useT();
  const p = kp();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const close = () => {
    setReason(null);
    onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Pressable accessibilityLabel={t('sq.close')} onPress={close} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(25,25,48,0.45)' }}>
        {/* A tap on the sheet itself must not close it. */}
        <Pressable accessible={false} accessibilityViewIsModal style={{ paddingTop: 10, paddingHorizontal: 20, paddingBottom: insets.bottom + 20, gap: 10, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.bg }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 999, backgroundColor: p.field }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <ArtIcon name="ui-flag" size={48} />
            <T w="900" size={21} lh={27} accessibilityRole="header" style={{ flex: 1 }}>
              {t('sq.reportTitle')}
            </T>
            <Pressable accessibilityRole="button" accessibilityLabel={t('sq.close')} onPress={close} style={{ width: 44, height: 44, borderRadius: 999, backgroundColor: p.halo, alignItems: 'center', justifyContent: 'center' }}>
              <Ms name="close" size={22} color={p.text} />
            </Pressable>
          </View>
          <T size={14} lh={20} color={p.sub}>
            {t('sq.reportBody')}
          </T>
          <View accessibilityRole="radiogroup" style={{ gap: 8, marginTop: 4 }}>
            {REASONS.map((r) => {
              const on = reason === r.id;
              return (
                <Pressable
                  key={r.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    haptic.select();
                    setReason(r.id);
                  }}
                  style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: on ? 2 : 1.5, borderColor: on ? K.blue : p.line, backgroundColor: on ? p.tint : p.card, boxShadow: `0 3px 0 0 ${on ? '#bbc3ff' : p.line}` }}
                >
                  <Ms name={r.icon} size={22} color={on ? p.primary : (r.color ?? p.sub)} />
                  <T w={on ? '900' : '800'} size={15} lh={20} color={on ? p.primary : p.text} style={{ flex: 1 }}>
                    {t(r.label)}
                  </T>
                  {on ? <Ms name="check_circle" size={22} color={p.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
          <View style={{ marginTop: 6 }}>
            <Btn
              label={t('sq.sendReport')}
              disabled={reason === null}
              onPress={() => {
                if (!reason) return;
                const picked = reason;
                setReason(null);
                onPick(picked);
              }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

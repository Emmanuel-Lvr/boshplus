import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn } from '@/components/kit/SoftParts';
import { useSheetSound } from '@/hooks/use-sound';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { isDark } from '@/theme';

/** A lilac sheet from the bottom of a paper's screens. `above` stands over it (the question torn out of the paper). */
export function PaperSheet({ visible, title, sub, right, above, onClose, children, maxHeight = '86%' }: { visible: boolean; title: string; sub?: string; right?: ReactNode; above?: ReactNode; onClose: () => void; children: ReactNode; maxHeight?: `${number}%` }) {
  useSheetSound(visible);
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: kp().scrim }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('sheet.close')} onPress={onClose} style={{ flex: 1, minHeight: insets.top + 24 }} />
        {above}
        <View accessibilityViewIsModal style={{ maxHeight, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: soft().page, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 14) }}>
          <View style={{ alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: isDark() ? '#4a4a68' : '#c4b3f5', marginBottom: 12 }} />
          <Row gap={10} style={{ paddingHorizontal: 16 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={21} lh={27} w="900" accessibilityRole="header" numberOfLines={2}>
                {title}
              </T>
              {sub ? (
                <T lh={21} w="700" color={kp().sub}>
                  {sub}
                </T>
              ) : null}
            </View>
            {right}
            <RoundBtn icon="close" label={t('sheet.close')} onPress={onClose} />
          </Row>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface MenuItem {
  icon: string;
  label: string;
  danger?: boolean;
  onPress: () => void;
}

/** What else can be done with a paper (the three dots). */
export function PaperMenu({ visible, title, items, onClose }: { visible: boolean; title: string; items: MenuItem[]; onClose: () => void }) {
  const p = kp();
  const s = soft();
  return (
    <PaperSheet visible={visible} title={title} onClose={onClose}>
      <View style={{ marginHorizontal: 16, marginTop: 14, marginBottom: 6, paddingHorizontal: 14, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${s.lip}` }}>
        {items.map((it, i) => (
          <Pressable
            key={it.label}
            accessibilityRole="button"
            accessibilityLabel={it.label}
            onPress={() => {
              haptic.tap();
              onClose();
              // Once the sheet has gone: iOS shows nothing new (an alert, the share sheet) over a sheet that is closing.
              setTimeout(it.onPress, 420);
            }}
          >
            {({ pressed }) => (
              <Row gap={12} style={{ minHeight: 56, borderTopWidth: i ? 1.5 : 0, borderTopColor: s.line, opacity: pressed ? 0.6 : 1 }}>
                <Ms name={it.icon} size={24} color={it.danger ? p.roseInk : s.ink} />
                <T size={16} lh={21} w="800" color={it.danger ? p.roseInk : p.text} style={{ flex: 1 }}>
                  {it.label}
                </T>
              </Row>
            )}
          </Pressable>
        ))}
      </View>
    </PaperSheet>
  );
}

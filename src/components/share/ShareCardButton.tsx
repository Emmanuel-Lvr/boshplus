import { useRef, useState, type ReactNode } from 'react';
import { Alert, Modal, Pressable, StyleSheet, useWindowDimensions, View, type HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TactileButton, type TactileButtonProps } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { canShareCards, CARD_H, CARD_W, shareCard } from '@/lib/share-card';

/** Room the sheet needs around the card: its padding, title, line of text and two buttons. */
const SHEET_CHROME = 290;

/**
 * A button that opens a preview of a share card with Share and Close. The card is drawn at its full size and scaled down
 * to fit, and the picture is taken of the full-size card, so what the student sees is what gets posted. Not shown on the web.
 */
export function ShareCardButton({ card, cardLabel, ...button }: { card: ReactNode; cardLabel: string } & Omit<TactileButtonProps, 'onPress'>) {
  const [open, setOpen] = useState(false);
  if (!canShareCards) return null;
  return (
    <>
      <TactileButton
        leadingIcon="ios_share"
        {...button}
        onPress={() => {
          haptic.tap();
          setOpen(true);
        }}
      />
      {open ? <ShareSheet card={card} cardLabel={cardLabel} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ShareSheet({ card, cardLabel, onClose }: { card: ReactNode; cardLabel: string; onClose: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const cardRef = useRef<HostInstance>(null);
  const [busy, setBusy] = useState(false);
  const scale = Math.min(1, (width - 80) / CARD_W, (height - insets.top - insets.bottom - SHEET_CHROME) / CARD_H);
  const w = CARD_W * scale;
  const h = CARD_H * scale;

  const onShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await shareCard(cardRef, t('share.sheetTitle'));
    } catch {
      Alert.alert(t('share.failed'), t('share.failedBody'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View accessibilityViewIsModal className="flex-1 items-center justify-center px-margin" style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('share.close')} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View className="items-center gap-space-sm rounded-3xl bg-surface-container-lowest p-space-md" style={{ width: w + 32 }}>
          <Text accessibilityRole="header" variant="headline-sm">
            {t('share.sheetTitle')}
          </Text>
          <Text variant="body-sm" className="text-center text-on-surface-variant">
            {t('share.sheetBody')}
          </Text>
          <View accessible accessibilityRole="image" accessibilityLabel={cardLabel} style={{ width: w, height: h, overflow: 'hidden', borderRadius: 16 }}>
            {/* Full size, scaled about its centre to fit the preview box. */}
            <View
              ref={cardRef}
              collapsable={false}
              style={{ position: 'absolute', width: CARD_W, height: CARD_H, left: (w - CARD_W) / 2, top: (h - CARD_H) / 2, transform: [{ scale }] }}
            >
              {card}
            </View>
          </View>
          <View className="w-full gap-space-sm pt-1">
            <TactileButton label={t('share.share')} leadingIcon="ios_share" radius={12} labelWeight="800" disabled={busy} onPress={onShare} />
            <TactileButton label={t('share.close')} tone="soft" size="md" height={44} edgeSize={3} labelWeight="700" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

import { useRef, useState, type ReactNode } from 'react';
import { Alert, Modal, Pressable, StyleSheet, useWindowDimensions, View, type HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TactileButton, type TactileButtonProps } from '@/components/ui/TactileButton';
import { Btn, T, kp } from '@/components/kit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { canShareCards, CARD_H, CARD_W, shareCard } from '@/lib/share-card';

/** Room the sheet needs around the card: its padding, title, line of text and two buttons. */
const SHEET_CHROME = 290;

/**
 * A button that opens a preview of a share card with Share and Close. The card is drawn at its full size and scaled down
 * to fit, and the picture is taken of the full-size card, so what the student sees is what gets posted. Not shown on the web.
 */
export function ShareCardButton({ card, cardLabel, trigger, ...button }: { card: ReactNode; cardLabel: string; /** Draws the opening control in another style (the kit's); it gets the function that opens the preview. */ trigger?: (open: () => void) => ReactNode } & Omit<TactileButtonProps, 'onPress'>) {
  const [open, setOpen] = useState(false);
  if (!canShareCards) return null;
  const show = () => {
    haptic.tap();
    setOpen(true);
  };
  return (
    <>
      {trigger ? trigger(show) : <TactileButton leadingIcon="ios_share" {...button} onPress={show} />}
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
      <View accessibilityViewIsModal style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: kp().scrim }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('share.close')} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={{ alignItems: 'center', gap: 10, borderRadius: 24, padding: 16, width: w + 32, backgroundColor: kp().card, borderWidth: 1.5, borderColor: kp().line, boxShadow: `0 4px 0 0 ${kp().line}` }}>
          <T k="h3" accessibilityRole="header">
            {t('share.sheetTitle')}
          </T>
          <T k="sm" center color={kp().sub}>
            {t('share.sheetBody')}
          </T>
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
          <View style={{ alignSelf: 'stretch', gap: 8, paddingTop: 4 }}>
            <Btn label={t('share.share')} icon="ios_share" disabled={busy} onPress={onShare} />
            <Btn tone="ghost" label={t('share.close')} onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

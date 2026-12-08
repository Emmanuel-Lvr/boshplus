import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { MascotImage } from '@/components/ollie/MascotImage';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useSheetSound } from '@/hooks/use-sound';
import { useT } from '@/i18n';
import { colors } from '@/theme';

const BENEFITS = ['pdf.b1', 'pdf.b2', 'pdf.b3'] as const;

/** Bottom sheet shown when a free student taps a locked PDF button. */
export function PdfPaywallSheet({ visible, onClose, onUpgrade }: { visible: boolean; onClose: () => void; onUpgrade: () => void }) {
  useSheetSound(visible, 'content.locked');
  const insets = useSafeAreaInsets();
  const t = useT();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(20,20,43,0.5)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('pdf.dismiss')} onPress={onClose} style={{ flex: 1 }} />
        <View
          className="items-center rounded-t-[28px] bg-surface-container-lowest px-margin pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 8, boxShadow: '0 -12px 32px rgba(20,20,43,0.12)' }}
        >
          <View className="mb-4 h-1.5 w-10 rounded-full bg-outline-variant" />

          {/* The same Ollie-with-a-padlock as the main paywall, so a locked thing looks the same wherever it is met. */}
          <MascotImage source={images.locked} contentFit="contain" style={{ width: 96, height: 108 }} accessibilityLabel="Ollie holding a padlock" />

          <Text variant="headline-md" className="mt-2 text-center">
            {t('pdf.title')}
          </Text>
          <Text variant="body-md" className="mt-1 text-center text-on-surface-variant">
            {t('pdf.subtitle')}
          </Text>

          <View className="mt-4 w-full gap-2.5 rounded-2xl bg-surface-container-low p-space-md">
            {BENEFITS.map((b) => (
              <View key={b} className="flex-row items-center gap-2.5">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-primary-fixed">
                  <Icon name="check" size={16} color={colors.primary} />
                </View>
                <Text variant="body-md" weight="700">
                  {t(b)}
                </Text>
              </View>
            ))}
          </View>

          <View className="mt-5 w-full">
            <TactileButton label={t('pdf.see')} tone="reward" radius={14} labelWeight="900" trailingIcon="arrow_forward" onPress={onUpgrade} />
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} className="mt-1 h-12 items-center justify-center px-6">
            <Text variant="label-lg" weight="700" className="text-on-surface-variant">
              {t('pdf.later')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

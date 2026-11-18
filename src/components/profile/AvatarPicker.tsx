import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AVATARS, DEFAULT_AVATAR } from '@/avatars';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useSheetSound } from '@/hooks/use-sound';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors } from '@/theme';
import { StudentAvatar } from './StudentAvatar';

/** "Choose your picture": a bottom sheet with every avatar in a grid. Tapping one chooses it and closes the sheet. */
export function AvatarPicker({ visible, selected, onPick, onClose }: { visible: boolean; selected: string | null; onPick: (id: string) => void; onClose: () => void }) {
  useSheetSound(visible);
  const t = useT();
  const insets = useSafeAreaInsets();
  const current = AVATARS.some((a) => a.id === selected) ? selected : DEFAULT_AVATAR;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(20,20,43,0.5)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('community.back')} onPress={onClose} style={{ flex: 1 }} />
        <View className="rounded-t-[28px] bg-surface-container-lowest px-margin pt-3" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8, maxHeight: '85%' }}>
          <View className="mb-3 items-center">
            <View className="h-1.5 w-10 rounded-full bg-outline-variant" />
          </View>
          <View className="mb-1 flex-row items-center justify-between">
            <Text variant="headline-md" accessibilityRole="header">
              {t('avatar.title')}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('premium.close')} onPress={onClose} className="h-9 w-9 items-center justify-center rounded-full bg-surface-container">
              <Icon name="close" size={20} color={colors['on-surface-variant']} />
            </Pressable>
          </View>
          <Text variant="body-sm" className="mb-3 text-on-surface-variant">
            {t('avatar.subtitle')}
          </Text>

          {/* flexShrink lets the list scroll inside the sheet's maximum height; without it the grid is clipped, not scrolled. */}
          <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
            <View className="flex-row flex-wrap">
              {AVATARS.map((a) => {
                const isCurrent = a.id === current;
                const label = t(`avatar.${a.id}`);
                return (
                  <View key={a.id} style={{ width: '33.333%' }} className="items-center pb-4">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: isCurrent }}
                      onPress={() => {
                        haptic.tap();
                        onPick(a.id);
                      }}
                      className="items-center gap-1.5"
                    >
                      <View>
                        <StudentAvatar id={a.id} size={92} ring={isCurrent} />
                        {isCurrent ? (
                          <View className="absolute bottom-0 right-0 h-7 w-7 items-center justify-center rounded-full bg-primary" style={{ boxShadow: `0 0 0 3px ${colors['surface-container-lowest']}` }}>
                            <Icon name="check" size={18} color={colors['on-primary']} />
                          </View>
                        ) : null}
                      </View>
                      <Text variant="label-md" weight={isCurrent ? '900' : '700'} numberOfLines={1} className={isCurrent ? 'text-primary' : 'text-on-surface-variant'}>
                        {label}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

import { View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors, shadowSm } from '@/theme';

/** The forum and league are not live yet: say so, instead of showing invented activity as real. */
export function SampleNotice({ what }: { what: 'posts' | 'rankings' }) {
  return (
    <View className="flex-row items-center gap-2.5 rounded-xl bg-surface-container-low p-space-sm" style={{ boxShadow: shadowSm }}>
      <Icon name="info" size={18} color={colors.primary} />
      <Text variant="body-sm" className="flex-1 text-on-surface-variant">
        {`These ${what} are examples. Real student discussions and weekly leagues are coming soon.`}
      </Text>
    </View>
  );
}

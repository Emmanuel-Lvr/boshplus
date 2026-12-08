import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/** A short, kind explanation of what went wrong, shown above the button the student pressed. Renders nothing without one. */
export function ErrorBanner({ message, action }: { message: string | null; action?: { label: string; onPress: () => void } }) {
  if (!message) return null;
  return (
    <Reveal>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="flex-row items-start gap-2 rounded-xl bg-error-container p-3">
        <Icon name="error" size={18} color={colors.error} />
        <View className="flex-1 gap-1">
          <Text variant="body-sm" className="text-on-error-container">
            {message}
          </Text>
          {action ? (
            <Pressable accessibilityRole="link" onPress={action.onPress} hitSlop={8} className="self-start">
              <Text variant="label-md" weight="900" className="text-on-error-container" style={{ textDecorationLine: 'underline' }}>
                {action.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Reveal>
  );
}

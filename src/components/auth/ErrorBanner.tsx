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

/** "You're offline": a calm card (not a red error) with a Try again button, since nothing went wrong but the connection. */
export function OfflineCard({ onRetry }: { onRetry: () => void }) {
  return (
    <Reveal>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="flex-row items-start gap-3 rounded-2xl p-3.5" style={{ backgroundColor: 'rgba(255,143,31,0.12)', borderWidth: 1.5, borderColor: 'rgba(214,108,0,0.3)' }}>
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-surface-container-lowest">
          <Icon name="wifi_off" size={20} color="#B85A00" />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text variant="label-lg">You&apos;re offline</Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            Connect to Wi-Fi or data to log in. Anything saved on this phone is safe.
          </Text>
          <Pressable accessibilityRole="button" onPress={onRetry} className="mt-1 self-start rounded-full bg-surface-container-lowest px-3.5 py-1.5" style={{ borderWidth: 1.5, borderColor: 'rgba(214,108,0,0.3)', boxShadow: '0 3px 0 0 rgba(214,108,0,0.3)' }}>
            <Text variant="label-md" weight="900" style={{ color: '#B85A00' }}>
              Try again
            </Text>
          </Pressable>
        </View>
      </View>
    </Reveal>
  );
}

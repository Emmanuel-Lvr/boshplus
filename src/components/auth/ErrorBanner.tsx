import { View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/** A short, kind explanation of what went wrong, shown above the button the student pressed. Renders nothing without one. */
export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Reveal>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="flex-row items-start gap-2 rounded-xl bg-error-container p-3">
        <Icon name="error" size={18} color={colors.error} />
        <Text variant="body-sm" className="flex-1 text-on-error-container">
          {message}
        </Text>
      </View>
    </Reveal>
  );
}

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { usePop } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { useUnreadCount } from '@/notifications/unread';
import { colors } from '@/theme';

const BELL_NEW = require('../../../assets/images/ui/ui-bell.webp') as number;
const BELL_QUIET = require('../../../assets/images/ui/ui-bell-quiet.webp') as number;

/** What the badge says: the number, or "99+" so it never outgrows the button. */
export const badgeLabel = (n: number) => (n > 99 ? '99+' : String(n));

/**
 * The bell in Home's header. With nothing new it is a quiet outlined bell; with something new the bell fills in, its
 * button takes the brand tint, and a red badge with the count fades in (its pill swells each time the count changes, the digits stay still and sharp).
 */
export function NotificationBell() {
  const router = useRouter();
  const t = useT();
  const unread = useUnreadCount();
  const calm = useReducedMotion();
  const swell = usePop(unread, 1.18);
  const has = unread > 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={has ? t('notifications.bellUnread', { n: unread }) : t('notifications.bell')}
      onPress={() => router.push('/notifications')}
      hitSlop={6}
      className={`h-10 w-10 items-center justify-center rounded-full ${has ? 'bg-primary-fixed' : 'bg-surface-container'}`}
    >
      {/* The golden bell: with its red dot when something is new, without when nothing is. */}
      <Image source={has ? BELL_NEW : BELL_QUIET} contentFit="contain" style={{ width: 28, height: 28 }} accessible={false} accessibilityIgnoresInvertColors />
      {has ? (
        // Only the red pill swells; the digits stay at full size, so they never blur (iOS scales a view as a picture while it animates).
        <Animated.View entering={calm ? undefined : FadeIn.duration(160)} pointerEvents="none" style={{ position: 'absolute', top: -5, right: -5, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: unread > 9 ? 5 : 0 }}>
          <Animated.View className="rounded-full bg-error" style={[{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: 2, borderColor: colors.surface }, swell]} />
          <Text variant="label-sm" weight="900" className="text-on-error" style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0, includeFontPadding: false }}>
            {badgeLabel(unread)}
          </Text>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

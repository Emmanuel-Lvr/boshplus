import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Pressable, View } from 'react-native';

import Animated from 'react-native-reanimated';

import { images } from '@/assets';
import { signInAgain } from '@/auth/reauth';
import { Icon } from '@/components/ui/Icon';
import { Pulse, PopIn, usePop } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { Text } from '@/components/ui/Text';
import { avatarFor, initialsOf } from '@/community/format';
import { topicLook } from '@/community/topics';
import { colors, shadowSm } from '@/theme';

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const { bg, fg } = avatarFor(name);
  return (
    <View className="items-center justify-center rounded-full" style={{ width: size, height: size, backgroundColor: bg }}>
      <Text variant={size >= 40 ? 'headline-sm' : 'label-md'} style={{ color: fg }}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

export function LevelBadge({ level }: { level: number }) {
  return (
    <View className="rounded bg-secondary-container px-1.5">
      <Text variant="label-sm" className="text-on-secondary-container">
        Lv {level}
      </Text>
    </View>
  );
}

export function TopicTag({ topic }: { topic: string }) {
  const look = topicLook(topic);
  return (
    <View className="flex-row items-center gap-1 self-start rounded-full px-2 py-0.5" style={{ backgroundColor: look.bg, maxWidth: '100%' }}>
      <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: look.dot }} />
      <Text variant="label-sm" numberOfLines={1} className="shrink" style={{ color: look.fg }}>
        {look.label}
      </Text>
    </View>
  );
}

export function StatusBadge({ solved }: { solved: boolean }) {
  const t = useT();
  return solved ? (
    <PopIn key="solved">
    <View className="flex-row items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1">
      <Icon name="check_circle" size={14} color="#065f46" />
      <Text variant="label-sm" className="text-emerald-800">
        {t('forum.solved')}
      </Text>
    </View>
    </PopIn>
  ) : (
    <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2.5 py-1">
      <View className="h-2 w-2 rounded-full bg-primary-container" />
      <Text variant="label-sm" className="text-on-surface-variant">
        {t('forum.open')}
      </Text>
    </View>
  );
}

/** The thumbs-up pill: a post's or reply's like button. */
export function LikeButton({ liked, count, onPress, label }: { liked: boolean; count: number; onPress: () => void; label: string }) {
  const t = useT();
  // The thumb swells each time it is tapped.
  const pop = usePop(liked);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: liked }}
      accessibilityLabel={`${label}: ${t(count === 1 ? 'forum.likes.one' : 'forum.likes.other', { n: count })}`}
      onPress={onPress}
      className="h-10 flex-row items-center gap-1.5 rounded-full px-3.5"
      style={{ backgroundColor: liked ? colors['primary-fixed'] : colors['surface-container-low'], boxShadow: shadowSm }}
    >
      <Animated.View style={pop} className="flex-row items-center gap-1.5">
        <Icon name="thumb_up" size={18} color={colors.primary} />
        <Text variant="label-md" className="text-primary">
          {count}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** A loading placeholder shaped like a post card. */
export function PostSkeleton() {
  return (
    <Pulse>
    <View className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm }}>
      <View className="flex-row items-center gap-2.5">
        <View className="h-10 w-10 rounded-full bg-surface-container" />
        <View className="gap-1.5">
          <View className="h-3 w-28 rounded bg-surface-container" />
          <View className="h-3 w-20 rounded bg-surface-container" />
        </View>
      </View>
      <View className="h-4 w-4/5 rounded bg-surface-container" />
      <View className="h-3 w-full rounded bg-surface-container" />
      <View className="h-3 w-2/3 rounded bg-surface-container" />
    </View>
    </Pulse>
  );
}

/**
 * What to show when the forum cannot be reached or is not set up, with a way to try again. When the login has expired
 * (`onSignIn`), signing in again is offered next to it, since retrying alone would fail the same way.
 */
export function ForumProblem({ message, onRetry, onSignIn, offline = false }: { message: string; onRetry?: () => void; onSignIn?: () => void; offline?: boolean }) {
  const t = useT();
  return (
    <View className="items-center gap-2 rounded-xl bg-surface-container-low p-space-lg">
      {offline ? (
        <Image source={images.offline} contentFit="contain" style={{ width: 130, height: 124 }} accessibilityLabel="Ollie, with no connection" />
      ) : (
        <Icon name={onSignIn ? 'lock_clock' : 'cloud_off'} size={32} color={colors.outline} />
      )}
      <Text variant="body-md" className="text-center text-on-surface-variant">
        {message}
      </Text>
      {onRetry || onSignIn ? (
        <View className="mt-1 flex-row flex-wrap items-center justify-center gap-2">
          {onSignIn ? (
            <Pressable accessibilityRole="button" onPress={onSignIn} className="h-10 flex-row items-center justify-center gap-1.5 rounded-full bg-primary px-5">
              <Icon name="login" size={18} color={colors['on-primary']} />
              <Text variant="label-md" className="text-on-primary">
                {t('community.signInAgain')}
              </Text>
            </Pressable>
          ) : null}
          {onRetry ? (
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              className={`h-10 flex-row items-center justify-center gap-1.5 rounded-full px-5 ${onSignIn ? 'bg-surface-container' : 'bg-primary'}`}
            >
              <Icon name="refresh" size={18} color={onSignIn ? colors.primary : colors['on-primary']} />
              <Text variant="label-md" className={onSignIn ? 'text-primary' : 'text-on-primary'}>
                {t('community.tryAgain')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Signs in again after the login expired; says so if even that fails (no connection). */
export function useReauth() {
  const t = useT();
  return () =>
    void signInAgain().catch(() => {
      Alert.alert(t('community.signInAgain'), t('community.signInFailed'));
    });
}

/** The content of a `Screen` header on a page opened from the forum: a back arrow, the title, and optional buttons at the right. */
export function BackBar({ title, right }: { title: string; right?: ReactNode }) {
  const router = useRouter();
  const t = useT();
  return (
    <>
      <View className="flex-1 flex-row items-center gap-1">
        <Pressable accessibilityRole="button" accessibilityLabel={t('community.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} className="h-11 w-11 items-center justify-center rounded-xl">
          <Icon name="arrow_back" size={24} color={colors['on-surface-variant']} />
        </Pressable>
        <Text variant="headline-sm" accessibilityRole="header" numberOfLines={1} className="flex-1">
          {title}
        </Text>
      </View>
      {right}
    </>
  );
}

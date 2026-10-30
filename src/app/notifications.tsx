import { useRouter } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import { isLoginExpired } from '@/auth/reauth';
import { ForumProblem, PostSkeleton, useReauth } from '@/components/community/parts';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { timeAgo } from '@/community/format';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { notificationText, type NotificationJson } from '@/notifications/present';
import { useInbox } from '@/notifications/useInbox';
import { remindersSupported } from '@/reminders';
import { useSettingsStore } from '@/store/settings';
import { colors, shadowSm } from '@/theme';

const ICON: Record<NotificationJson['kind'], { name: string; tint: string; fg: string }> = {
  reply: { name: 'forum', tint: colors['primary-fixed'], fg: colors.primary },
  answer: { name: 'check_circle', tint: colors['tertiary-fixed'], fg: colors['on-tertiary-fixed'] },
  like: { name: 'favorite', tint: colors['secondary-fixed'], fg: colors.secondary },
  announcement: { name: 'campaign', tint: colors['secondary-container'], fg: colors['on-secondary-container'] },
};

/** The inbox behind the bell on Home: replies to the student's questions, answers chosen, likes, and messages from BoshPlus. */
export default function NotificationsScreen() {
  const router = useRouter();
  const t = useT();
  const inbox = useInbox();
  const reauth = useReauth();
  const noAlerts = useSettingsStore((s) => !s.reminders && !s.streakAlert);

  const open = (n: NotificationJson) => {
    if (!n.read) inbox.markRead(n.id);
    if (n.postId) router.push({ pathname: '/discussion', params: { id: n.postId } });
  };
  const confirmClear = () =>
    Alert.alert(t('notifications.clearTitle'), t('notifications.clearBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      { text: t('notifications.clear'), style: 'destructive', onPress: inbox.clear },
    ]);

  return (
    <Screen header={<FlowHeader title={t('notifications.title')} />} headerPadding={8} tabBar={false} bottomPad={32}>
      <View className="gap-space-sm px-gutter pb-space-xl pt-space-sm">
        {remindersSupported && noAlerts ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/settings/alerts' as never)}
            className="flex-row items-center gap-3 rounded-xl bg-secondary-fixed p-space-sm"
            style={{ boxShadow: shadowSm }}
          >
            <Icon name="alarm" size={24} color={colors['on-secondary-fixed']} />
            <View className="flex-1">
              <Text variant="label-lg" className="text-on-secondary-fixed">
                {t('notifications.remindersTitle')}
              </Text>
              <Text variant="body-sm" className="text-on-secondary-fixed">
                {t('notifications.remindersBody')}
              </Text>
            </View>
            <Icon name="chevron_right" size={22} color={colors['on-secondary-fixed']} />
          </Pressable>
        ) : null}

        {inbox.status === 'loading' ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : null}

        {inbox.status === 'error' && inbox.error ? (
          <ForumProblem offline={inbox.error.status === 0} message={inbox.error.message} onRetry={inbox.reload} onSignIn={isLoginExpired(inbox.error) ? reauth : undefined} />
        ) : null}

        {inbox.status === 'ready' && inbox.items.length > 0 ? (
          <View className="flex-row items-center justify-between px-1">
            <Pressable accessibilityRole="button" disabled={inbox.unreadHere === 0} onPress={inbox.markAllRead} hitSlop={8} className="min-h-[36px] justify-center">
              <Text variant="label-md" className={inbox.unreadHere === 0 ? 'text-outline' : 'text-primary'}>
                {t('notifications.markAll')}
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={confirmClear} hitSlop={8} className="min-h-[36px] justify-center">
              <Text variant="label-md" className="text-on-surface-variant">
                {t('notifications.clear')}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {inbox.status === 'ready'
          ? inbox.items.map((n, i) => (
              <Reveal key={n.id} index={i}>
                <Row n={n} onOpen={() => open(n)} onDelete={() => inbox.remove(n.id)} />
              </Reveal>
            ))
          : null}

        {inbox.status === 'ready' && inbox.items.length === 0 ? (
          <Reveal className="items-center gap-2 rounded-xl bg-surface-container-low p-space-lg">
            <View className="mb-1 h-12 w-12 items-center justify-center rounded-full bg-surface-container">
              <Icon name="notifications" size={28} color={colors.primary} />
            </View>
            <Text variant="headline-sm" className="text-center">
              {t('notifications.emptyTitle')}
            </Text>
            <Text variant="body-sm" className="max-w-xs text-center text-on-surface-variant">
              {t('notifications.emptyBody')}
            </Text>
          </Reveal>
        ) : null}

        {inbox.status === 'ready' && inbox.hasMore ? (
          <Pressable accessibilityRole="button" disabled={inbox.loadingMore} onPress={() => void inbox.loadMore()} className="h-11 items-center justify-center self-center rounded-full bg-surface-container px-6">
            <Text variant="label-md" className="text-primary">
              {inbox.loadingMore ? t('forum.loading') : inbox.moreFailed ? t('forum.moreFailed') : t('forum.showMore')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}

function Row({ n, onOpen, onDelete }: { n: NotificationJson; onOpen: () => void; onDelete: () => void }) {
  const t = useT();
  const icon = ICON[n.kind];
  const { title, detail } = notificationText(n, (key: StringKey, vars?: Record<string, string | number>) => t(key, vars));
  return (
    <View className={`flex-row items-start gap-3 rounded-xl p-space-sm ${n.read ? 'bg-surface-container-lowest' : 'bg-primary-fixed/40'}`} style={{ boxShadow: shadowSm }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} accessibilityState={{ selected: !n.read }} onPress={onOpen} className="flex-1 flex-row items-start gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: icon.tint }}>
          <Icon name={icon.name} size={22} color={icon.fg} />
        </View>
        <View className="flex-1 gap-0.5">
          <Text variant="label-lg" weight={n.read ? '600' : '800'}>
            {title}
          </Text>
          {detail ? (
            <Text variant="body-sm" numberOfLines={2} className="text-on-surface-variant">
              {detail}
            </Text>
          ) : null}
          <Text variant="label-sm" className="text-outline">
            {timeAgo(n.createdAt)}
          </Text>
        </View>
        {n.read ? null : <View className="mt-1 h-2.5 w-2.5 rounded-full bg-primary" accessibilityLabel={t('notifications.unread')} />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('notifications.delete')}
        onPress={() => {
          haptic.tap();
          onDelete();
        }}
        hitSlop={8}
        className="h-8 w-8 items-center justify-center rounded-full"
      >
        <Icon name="close" size={18} color={colors.outline} />
      </Pressable>
    </View>
  );
}

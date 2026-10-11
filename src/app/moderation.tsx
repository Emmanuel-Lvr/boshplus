import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackHeader } from '@/components/layout/BackHeader';
import { ForumProblem } from '@/components/community/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { CommunityError } from '@/community/api';
import { timeAgo } from '@/community/format';
import { topicLook } from '@/community/topics';
import { moderationApi, type Decision, type ReviewItem } from '@/moderation/api';
import { colors } from '@/theme';

const REASON_LABEL: Record<string, string> = { unsafe: 'Unkind or unsafe', personal_info: 'Personal details', spam: 'Spam', wrong: 'Wrong or misleading', other: 'Something else' };
const messageOf = (e: unknown) => (e instanceof CommunityError ? e.message : 'Something went wrong. Please try again.');

/** The owner's queue: everything students reported or that was hidden after reports. Only reachable from Settings for the owner. */
export default function ModerationScreen() {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<{ items?: ReviewItem[]; error?: CommunityError } | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    moderationApi.queue().then(
      (items) => {
        if (!stale) setState({ items });
      },
      (e) => {
        if (!stale) setState({ error: e instanceof CommunityError ? e : new CommunityError(0, 'offline', 'Could not reach the server.') });
      },
    );
    return () => {
      stale = true;
    };
  }, [round]);

  async function decide(item: ReviewItem, action: Decision) {
    setBusy(item.id);
    try {
      await moderationApi.decide(item.kind, item.id, action);
      setState((s) => (s?.items ? { items: s.items.filter((i) => i.id !== item.id) } : s));
    } catch (e) {
      Alert.alert("Couldn't do that", messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  function confirmRemove(item: ReviewItem) {
    Alert.alert(`Delete this ${item.kind} for good?`, item.kind === 'post' ? 'Its replies are deleted too. This cannot be undone.' : 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void decide(item, 'remove') },
    ]);
  }

  return (
    <View className="flex-1 bg-surface">
      <BackHeader title="Moderation" />
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 32 }} showsVerticalScrollIndicator={false}>
        <View className="w-full max-w-md gap-space-md self-center">
          {!state ? (
            <View className="items-center py-space-xl">
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : null}
          {state?.error ? (
            <ForumProblem
              offline={state.error.status === 0}
              message={state.error.status === 403 ? 'Only the owner can open this page.' : state.error.message}
              onRetry={state.error.retryable ? () => (setState(null), setRound((n) => n + 1)) : undefined}
            />
          ) : null}
          {state?.items && state.items.length === 0 ? (
            <View className="items-center gap-2 rounded-xl bg-surface-container-low p-space-lg">
              <Icon name="check_circle" size={32} color={colors.primary} />
              <Text variant="headline-sm" className="text-center">
                All clear
              </Text>
              <Text variant="body-sm" className="text-center text-on-surface-variant">
                Nothing has been reported or hidden.
              </Text>
            </View>
          ) : null}
          {state?.items?.map((item) => (
            <Surface key={item.id} className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
              <View className="flex-row flex-wrap items-center gap-1.5">
                <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: item.status === 'hidden' ? colors['error-container'] : colors['secondary-fixed'] }}>
                  <Text variant="label-sm" style={{ color: item.status === 'hidden' ? colors['on-error-container'] : colors['on-secondary-fixed'] }}>
                    {item.status === 'hidden' ? 'HIDDEN' : 'REPORTED'}
                  </Text>
                </View>
                <Text variant="label-sm" className="text-on-surface-variant">
                  {item.kind === 'post' ? 'Question' : 'Reply'} · {item.reports} {item.reports === 1 ? 'report' : 'reports'} · {item.path.replace('_', ' ')} · {topicLook(item.topic).label} · {timeAgo(item.createdAt)}
                </Text>
              </View>
              <Text variant="label-md" className="text-on-surface-variant">
                {item.authorName} · Lv {item.authorLevel}
              </Text>
              {item.kind === 'reply' ? (
                <Text variant="body-sm" numberOfLines={2} className="text-on-surface-variant">
                  On: {item.title}
                </Text>
              ) : (
                <Text variant="headline-sm" selectable>
                  {item.title}
                </Text>
              )}
              {item.body ? (
                <Text variant="body-md" selectable>
                  {item.body}
                </Text>
              ) : null}
              <View className="flex-row flex-wrap gap-1.5">
                {Object.entries(item.reasons).map(([reason, count]) => (
                  <View key={reason} className="rounded-full bg-surface-container px-2.5 py-1">
                    <Text variant="label-sm" className="text-on-surface-variant">
                      {REASON_LABEL[reason] ?? reason} ×{count}
                    </Text>
                  </View>
                ))}
              </View>
              <Text variant="label-sm" selectable className="text-outline">
                Author id: {item.authorId}
              </Text>
              <View className="flex-row gap-2 pt-1">
                <TactileButton flex label="Keep it" tone="soft" size="md" disabled={busy === item.id} onPress={() => void decide(item, 'keep')} />
                <TactileButton flex label="Delete" tone="primary" size="md" bgColor={colors.error} edgeColor="#8c0009" disabled={busy === item.id} onPress={() => confirmRemove(item)} />
              </View>
            </Surface>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

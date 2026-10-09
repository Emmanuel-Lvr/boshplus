import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { CommunityError, communityApi, type ForumPost } from '@/community/api';
import { timeAgo } from '@/community/format';
import { feedFilters } from '@/community/topics';
import { useDebounced, useFeed } from '@/community/useFeed';
import { useAcademicPath, useAcademicStore } from '@/store/academic';
import { useProgress } from '@/store/user';
import { colors, glass, shadowMd, shadowSm } from '@/theme';
import { Avatar, ForumProblem, LevelBadge, LikeButton, PostSkeleton, StatusBadge, TopicTag } from './parts';

const SHADOW_XL = '0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)';

export function CommunitySwitch({ active, onChange }: { active: 'league' | 'forum'; onChange: (v: 'league' | 'forum') => void }) {
  return (
    <View className="flex-row gap-1 rounded-full bg-surface-container p-1">
      {(
        [
          ['league', 'trophy', 'Weekly League'],
          ['forum', 'forum', 'Student Forum'],
        ] as const
      ).map(([id, icon, label]) => {
        const on = active === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) haptic.select();
              onChange(id);
            }}
            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-full py-2"
            style={{ backgroundColor: on ? colors['surface-container-lowest'] : 'transparent', boxShadow: on ? shadowSm : undefined }}
          >
            <Icon name={icon} size={18} color={on ? colors.primary : colors['on-surface-variant']} />
            <Text variant="label-md" style={{ color: on ? colors.primary : colors['on-surface-variant'] }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function PostCard({ post, onOpen, onLike }: { post: ForumPost; onOpen: () => void; onLike: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${post.title}, by ${post.authorName}`} onPress={onOpen}>
      <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
        <View className="flex-row items-start justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
            <Avatar name={post.authorName} />
            <View className="min-w-0 flex-1 gap-0.5">
              <View className="flex-row flex-wrap items-center gap-1.5">
                <Text variant="label-md">{post.authorName}</Text>
                <LevelBadge level={post.authorLevel} />
                <Text variant="label-sm" weight="500" className="text-on-surface-variant" style={{ fontSize: 11, letterSpacing: 0 }}>
                  • {timeAgo(post.createdAt)}
                </Text>
              </View>
              <TopicTag topic={post.topic} />
            </View>
          </View>
          <StatusBadge solved={post.solved} />
        </View>

        <View className="gap-1">
          <Text variant="headline-sm" style={{ lineHeight: 23 }}>
            {post.title}
          </Text>
          {post.body ? (
            <Text variant="body-md" numberOfLines={3} className="text-on-surface-variant">
              {post.body}
            </Text>
          ) : null}
        </View>

        <View className="flex-row items-center justify-between pt-1">
          <LikeButton liked={post.liked} count={post.likes} onPress={onLike} label="Like this question" />
          <View className="flex-row items-center gap-1.5 px-3">
            <Icon name="chat_bubble_outline" size={18} color={colors['on-surface-variant']} />
            <Text variant="label-md" className="text-on-surface-variant">
              {post.replies} {post.replies === 1 ? 'Reply' : 'Replies'}
            </Text>
          </View>
        </View>
      </Surface>
    </Pressable>
  );
}

export function ForumView({ onSwitch }: { onSwitch: (v: 'league' | 'forum') => void }) {
  const router = useRouter();
  const { streak, level } = useProgress();
  const path = useAcademicPath();
  const mine = useAcademicStore((s) => s.profile?.subjects);
  const [topic, setTopic] = useState('all');
  const [query, setQuery] = useState('');
  const searchText = useDebounced(query.trim(), 350);
  const filters = useMemo(() => feedFilters(path, mine), [path, mine]);
  const feed = useFeed(path, topic, searchText);
  const filtered = topic !== 'all' || searchText !== '';

  async function like(post: ForumPost) {
    haptic.select();
    // Shown at once; put back if the server says no.
    feed.patch(post.id, { liked: !post.liked, likes: Math.max(post.likes + (post.liked ? -1 : 1), 0) });
    try {
      const result = await communityApi.like('post', post.id);
      feed.patch(post.id, result);
    } catch (e) {
      feed.patch(post.id, { liked: post.liked, likes: post.likes });
      Alert.alert("Couldn't like that", e instanceof CommunityError ? e.message : 'Please try again.');
    }
  }

  return (
    <Screen
      header={<AppHeader streak={streak} level={level} />}
      bottomPad={96}
      belowHeader={
        <View className="gap-space-sm px-gutter pb-space-sm pt-space-xs" style={{ backgroundColor: glass(0.95), boxShadow: shadowSm }}>
          <CommunitySwitch active="forum" onChange={onSwitch} />

          <View className="justify-center">
            <View pointerEvents="none" className="absolute left-3.5 z-10">
              <Icon name="search" size={20} color={colors['on-surface-variant']} />
            </View>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search questions, past papers, study tips..."
              placeholderTextColor={colors['on-surface-variant']}
              returnKeyType="search"
              autoCorrect={false}
              maxLength={80}
              className="h-11 rounded-full bg-surface-container-low pl-10 pr-10 text-on-surface"
              style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 13 }}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} className="absolute right-2.5 h-7 w-7 items-center justify-center rounded-full">
                <Icon name="close" size={18} color={colors['on-surface-variant']} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 2, gap: 8 }}>
            {filters.map((f) => {
              const on = topic === f.id;
              return (
                <Pressable
                  key={f.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    haptic.select();
                    setTopic(f.id);
                  }}
                  className="h-9 flex-row items-center gap-1.5 rounded-full"
                  style={{
                    paddingHorizontal: f.id === 'all' ? 16 : 14,
                    backgroundColor: on ? colors['primary-container'] : colors['surface-container-low'],
                    boxShadow: on ? shadowSm : undefined,
                  }}
                >
                  {f.id === 'all' ? <Icon name="stars" size={16} color={on ? colors['on-primary-container'] : colors['on-surface']} /> : null}
                  <Text variant="label-md" style={{ color: on ? colors['on-primary-container'] : colors['on-surface'] }}>
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      }
      overlay={
        <View pointerEvents="box-none" className="items-end px-4 pb-4">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ask a question"
            onPress={() => router.push('/ask')}
            className="h-14 flex-row items-center gap-2.5 rounded-full bg-primary-container px-5"
            style={{ boxShadow: SHADOW_XL }}
          >
            <Icon name="edit_square" size={26} color={colors['on-primary']} />
            <Text variant="label-lg" className="tracking-wide text-on-primary">
              Ask Question
            </Text>
          </Pressable>
        </View>
      }
    >
      <View className="gap-space-md px-gutter pb-space-xl pt-space-sm">
        {feed.status === 'loading' ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : null}

        {feed.status === 'error' && feed.error ? <ForumProblem message={feed.error.message} onRetry={feed.error.retryable ? feed.reload : undefined} /> : null}

        {feed.status === 'ready'
          ? feed.posts.map((p) => (
              <PostCard key={p.id} post={p} onOpen={() => router.push({ pathname: '/discussion', params: { id: p.id } })} onLike={() => void like(p)} />
            ))
          : null}

        {feed.status === 'ready' && feed.posts.length === 0 ? (
          <View className="items-center gap-2 rounded-xl bg-surface-container-low p-space-lg">
            <View className="mb-1 h-12 w-12 items-center justify-center rounded-full bg-surface-container">
              <Icon name="groups" size={28} color={colors.primary} />
            </View>
            <Text variant="headline-sm" className="text-center">
              {filtered ? 'No discussions match' : 'No questions yet'}
            </Text>
            <Text variant="body-sm" className="max-w-xs text-center text-on-surface-variant">
              {filtered ? 'Try other words or another topic, or ask it yourself.' : 'Be the first to ask your course a question. Students who know the answer can reply.'}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/ask')} className="mt-2 h-10 items-center justify-center rounded-full bg-primary px-5" style={{ boxShadow: shadowMd }}>
              <Text variant="label-md" className="text-on-primary">
                Ask a Question
              </Text>
            </Pressable>
          </View>
        ) : null}

        {feed.status === 'ready' && feed.hasMore ? (
          <Pressable accessibilityRole="button" disabled={feed.loadingMore} onPress={() => void feed.loadMore()} className="h-11 items-center justify-center self-center rounded-full bg-surface-container px-6">
            <Text variant="label-md" className="text-primary">
              {feed.loadingMore ? 'Loading…' : feed.moreFailed ? 'Could not load more. Tap to retry' : 'Show more'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}

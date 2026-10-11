import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { PopIn, PressScale, Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { useActivity } from '@/community/activity';
import { communityApi, messageOf, type ForumPost } from '@/community/api';
import { timeAgo } from '@/community/format';
import { feedFilters } from '@/community/topics';
import { useDebounced, useFeed } from '@/community/useFeed';
import { useT } from '@/i18n';
import { useAcademicPath, useAcademicStore } from '@/store/academic';
import { useProgress } from '@/store/user';
import { colors, glass, shadowMd, shadowSm } from '@/theme';
import { Avatar, ForumProblem, LevelBadge, LikeButton, PostSkeleton, StatusBadge, TopicTag } from './parts';

const SHADOW_XL = '0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)';

export function CommunitySwitch({ active, onChange }: { active: 'league' | 'forum'; onChange: (v: 'league' | 'forum') => void }) {
  const t = useT();
  return (
    <View className="flex-row gap-1 rounded-full bg-surface-container p-1">
      {(
        [
          ['league', 'trophy', t('community.league')],
          ['forum', 'forum', t('community.forum')],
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
            <Text variant="label-md" numberOfLines={1} style={{ color: on ? colors.primary : colors['on-surface-variant'] }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function PostCard({ post, onOpen, onLike }: { post: ForumPost; onOpen: () => void; onLike: () => void }) {
  const t = useT();
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={`${post.title}, by ${post.authorName}`} onPress={onOpen} scaleTo={0.98}>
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
          <LikeButton liked={post.liked} count={post.likes} onPress={onLike} label={t('forum.likeQuestion')} />
          <View className="flex-row items-center gap-1.5 px-3">
            <Icon name="chat_bubble_outline" size={18} color={colors['on-surface-variant']} />
            <Text variant="label-md" className="text-on-surface-variant">
              {t(post.replies === 1 ? 'forum.replies.one' : 'forum.replies.other', { n: post.replies })}
            </Text>
          </View>
        </View>
      </Surface>
    </PressScale>
  );
}

export function ForumView({ onSwitch }: { onSwitch: (v: 'league' | 'forum') => void }) {
  const router = useRouter();
  const t = useT();
  const { streak, level } = useProgress();
  const path = useAcademicPath();
  const mine = useAcademicStore((s) => s.profile?.subjects);
  const [topic, setTopic] = useState('all');
  const [query, setQuery] = useState('');
  const searchText = useDebounced(query.trim(), 350);
  const filters = useMemo(() => feedFilters(path, mine), [path, mine]);
  const feed = useFeed(path, topic, searchText);
  const news = useActivity();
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
      Alert.alert(t('forum.cantLike'), messageOf(e));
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
              placeholder={t('forum.searchPlaceholder')}
              placeholderTextColor={colors['on-surface-variant']}
              returnKeyType="search"
              autoCorrect={false}
              maxLength={80}
              className="h-11 rounded-full bg-surface-container-low pl-10 pr-10 text-on-surface"
              style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 13 }}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('forum.clearSearch')} onPress={() => setQuery('')} className="absolute right-2.5 h-7 w-7 items-center justify-center rounded-full">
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
        <PopIn delay={350} pointerEvents="box-none" style={{ alignItems: 'flex-end', paddingHorizontal: 16, paddingBottom: 16 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('forum.askA11y')}
            onPress={() => router.push('/ask')}
            className="h-14 flex-row items-center gap-2.5 rounded-full bg-primary-container px-5"
            style={{ boxShadow: SHADOW_XL }}
          >
            <Icon name="edit_square" size={26} color={colors['on-primary']} />
            <Text variant="label-lg" className="tracking-wide text-on-primary">
              {t('forum.ask')}
            </Text>
          </Pressable>
        </PopIn>
      }
    >
      <View className="gap-space-md px-gutter pb-space-xl pt-space-sm">
        {news.total > 0 ? (
          <Reveal className="gap-1 rounded-xl bg-primary-fixed p-space-sm" style={{ boxShadow: shadowSm }}>
            <View className="flex-row items-center gap-1.5">
              <Icon name="notifications_active" size={18} color={colors.primary} />
              <Text variant="label-lg" className="text-primary">
                {news.total === 1 ? t('forum.newOne') : t('forum.newMany', { n: news.total })}
              </Text>
            </View>
            {news.items.slice(0, 3).map((n) => (
              <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.title}: ${t('forum.newBadge', { n: n.unread })}`} onPress={() => router.push({ pathname: '/discussion', params: { id: n.id } })} className="min-h-[36px] flex-row items-center gap-2">
                <Text variant="body-sm" numberOfLines={1} className="flex-1 text-on-surface">
                  {n.title}
                </Text>
                <View className="rounded-full bg-primary px-2 py-0.5">
                  <Text variant="label-sm" className="text-on-primary">
                    +{n.unread}
                  </Text>
                </View>
              </Pressable>
            ))}
          </Reveal>
        ) : null}

        {feed.status === 'loading' ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : null}

        {feed.status === 'error' && feed.error ? <ForumProblem offline={feed.error.status === 0} message={feed.error.message} onRetry={feed.error.retryable ? feed.reload : undefined} /> : null}

        {feed.status === 'ready'
          ? feed.posts.map((p, i) => (
              <Reveal key={p.id} index={i}>
                <PostCard post={p} onOpen={() => router.push({ pathname: '/discussion', params: { id: p.id } })} onLike={() => void like(p)} />
              </Reveal>
            ))
          : null}

        {feed.status === 'ready' && feed.posts.length === 0 ? (
          <Reveal className="items-center gap-2 rounded-xl bg-surface-container-low p-space-lg">
            <View className="mb-1 h-12 w-12 items-center justify-center rounded-full bg-surface-container">
              <Icon name="groups" size={28} color={colors.primary} />
            </View>
            <Text variant="headline-sm" className="text-center">
              {filtered ? t('forum.emptyTitleFiltered') : t('forum.emptyTitle')}
            </Text>
            <Text variant="body-sm" className="max-w-xs text-center text-on-surface-variant">
              {filtered ? t('forum.emptyBodyFiltered') : t('forum.emptyBody')}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/ask')} className="mt-2 h-10 items-center justify-center rounded-full bg-primary px-5" style={{ boxShadow: shadowMd }}>
              <Text variant="label-md" className="text-on-primary">
                {t('forum.askCta')}
              </Text>
            </Pressable>
          </Reveal>
        ) : null}

        {feed.status === 'ready' && feed.hasMore ? (
          <Pressable accessibilityRole="button" disabled={feed.loadingMore} onPress={() => void feed.loadMore()} className="h-11 items-center justify-center self-center rounded-full bg-surface-container px-6">
            <Text variant="label-md" className="text-primary">
              {feed.loadingMore ? t('forum.loading') : feed.moreFailed ? t('forum.moreFailed') : t('forum.showMore')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}

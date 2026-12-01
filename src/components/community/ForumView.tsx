import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { isLoginExpired } from '@/auth/reauth';
import { Btn, Chip, Col, Fab, Hdr, IconBtn, K, KCard, KPill, LinkBtn, Ms, Rise, Row, SearchBox, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { PopIn } from '@/components/ui/motion';
import { useActivity } from '@/community/activity';
import { communityApi, messageOf, type ForumPost } from '@/community/api';
import { timeAgo } from '@/community/format';
import { feedFilters, topicLook } from '@/community/topics';
import { useDebounced, useFeed } from '@/community/useFeed';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useUnreadCount } from '@/notifications/unread';
import { useAcademicPath, useAcademicStore } from '@/store/academic';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { CommunityBar, type CommunityTab } from './CommunitySwitch';
import { Avatar, ForumProblem, LikeButton, PostSkeleton, SignInInvite, StatusBadge, useReauth } from './parts';

/** One question in the feed (board "Forum"): who asked it and when, its topic, the title, then its state, likes and replies. */
function PostCard({ post, fresh, onOpen, onLike }: { post: ForumPost; fresh: number; onOpen: () => void; onLike: () => void }) {
  const t = useT();
  const p = kp();
  const look = topicLook(post.topic);
  return (
    <KCard onPress={onOpen} accessibilityLabel={`${post.title}, by ${post.authorName}`} style={{ gap: 10 }}>
      <Row gap={10}>
        <Avatar name={post.authorName} size={32} />
        <Col f1>
          <T k="lbl" numberOfLines={1}>
            {post.authorName}
          </T>
          <T k="tag" color={p.sub} numberOfLines={1}>
            {`Lv ${post.authorLevel} · ${timeAgo(post.createdAt)}`}
          </T>
        </Col>
        <KPill bg={look.bg} fg={look.fg} label={look.label} upper style={{ maxWidth: '45%' }} />
      </Row>
      <T w="800">{post.title}</T>
      {post.body ? (
        <T k="sm" color={p.sub} numberOfLines={3}>
          {post.body}
        </T>
      ) : null}
      <Row gap={8}>
        {post.solved ? <StatusBadge solved /> : fresh > 0 ? <KPill tone="gold" label={t('fo.newReplies', { n: fresh })} /> : post.replies === 0 ? <KPill label={t('fo.noReplies')} /> : <StatusBadge solved={false} />}
        <View style={{ flex: 1 }} />
        <LikeButton liked={post.liked} count={post.likes} onPress={onLike} label={t('forum.likeQuestion')} />
        <Row gap={4} accessible accessibilityLabel={t(post.replies === 1 ? 'forum.replies.one' : 'forum.replies.other', { n: post.replies })}>
          <Ms name="chat_bubble" size={20} color={p.sub} />
          <T k="sm" w="700" color={p.sub}>
            {post.replies}
          </T>
        </Row>
      </Row>
    </KCard>
  );
}

export function ForumView({ onSwitch }: { onSwitch: (v: CommunityTab) => void }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const path = useAcademicPath();
  const mine = useAcademicStore((s) => s.profile?.subjects);
  const [topic, setTopic] = useState('all');
  const [query, setQuery] = useState('');
  const searchText = useDebounced(query.trim(), 350);
  const filters = useMemo(() => feedFilters(path, mine), [path, mine]);
  const feed = useFeed(path, topic, searchText);
  const news = useActivity();
  const unread = useUnreadCount();
  const filtered = topic !== 'all' || searchText !== '';
  const reauth = useReauth();
  const freshOf = (id: string) => news.items.find((n) => n.id === id)?.unread ?? 0;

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
      tabBar={false}
      bottomPad={96}
      overlay={
        // Asking needs the forum: while it cannot load, the error card's own actions are the way forward.
        feed.status === 'error' ? undefined : (
          <PopIn delay={350} pointerEvents="box-none" style={{ alignItems: 'flex-end', paddingHorizontal: 16, paddingBottom: 16 }}>
            <Fab icon="edit_square" label={t('forum.ask')} accessibilityLabel={t('forum.askA11y')} onPress={() => router.push('/ask')} />
          </PopIn>
        )
      }
    >
      <Hdr
        inset={false}
        title={t('fo.title')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
        backLabel={t('community.back')}
        right={<IconBtn icon="notifications" label={unread > 0 ? t('notifications.bellUnread', { n: unread }) : t('notifications.bell')} badge={unread > 0 ? unread : undefined} onPress={() => router.push('/notifications')} />}
      />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <CommunityBar active="forum" onChange={onSwitch}>
          <SearchBox
            value={query}
            onChangeText={setQuery}
            placeholder={t('forum.searchPlaceholder')}
            returnKeyType="search"
            autoCorrect={false}
            maxLength={80}
            right={query ? <IconBtn icon="close" label={t('forum.clearSearch')} onPress={() => setQuery('')} size={20} /> : undefined}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {filters.map((f) => (
              <Chip key={f.id} label={f.label} on={topic === f.id} onPress={() => setTopic(f.id)} />
            ))}
          </ScrollView>
        </CommunityBar>

        {news.total > 0 ? (
          <Rise>
            <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#DDA312" style={{ gap: 4 }}>
              <Row gap={10}>
                <Ms name="mark_chat_unread" color={p.goldInk} fill />
                <T w="800" color={p.goldInk} style={{ flex: 1 }}>
                  {news.total === 1 ? t('forum.newOne') : t('forum.newMany', { n: news.total })}
                </T>
              </Row>
              {news.items.slice(0, 3).map((n) => (
                <LinkBtn key={n.id} color={p.goldInk} label={`${n.title} · +${n.unread}`} accessibilityLabel={`${n.title}: ${t('forum.newBadge', { n: n.unread })}`} trailingIcon="chevron_right" onPress={() => router.push({ pathname: '/discussion', params: { id: n.id } })} style={{ alignSelf: 'stretch' }} />
              ))}
            </KCard>
          </Rise>
        ) : null}

        {feed.status === 'loading' ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : null}

        {feed.status === 'error' && feed.error ? (
          isLoginExpired(feed.error) ? (
          <SignInInvite onSignIn={reauth} />
        ) : (
          <ForumProblem offline={feed.error.status === 0} message={feed.error.message} onRetry={feed.reload} />
        )
        ) : null}

        {feed.status === 'ready'
          ? feed.posts.map((post, i) => (
              <Rise key={post.id} delay={Math.min(i, 5) * 50}>
                <PostCard post={post} fresh={freshOf(post.id)} onOpen={() => router.push({ pathname: '/discussion', params: { id: post.id } })} onLike={() => void like(post)} />
              </Rise>
            ))
          : null}

        {feed.status === 'ready' && feed.posts.length === 0 ? (
          <KCard flat style={{ alignItems: 'center', gap: 8 }}>
            <ArtIcon name="alert-reply" size={56} />
            <T k="h3" center>
              {filtered ? t('forum.emptyTitleFiltered') : t('forum.emptyTitle')}
            </T>
            <T k="sm" center color={p.sub}>
              {filtered ? t('forum.emptyBodyFiltered') : t('forum.emptyBody')}
            </T>
            <View style={{ alignSelf: 'stretch', marginTop: 4 }}>
              <Btn label={t('forum.askCta')} onPress={() => router.push('/ask')} />
            </View>
          </KCard>
        ) : null}

        {feed.status === 'ready' && feed.hasMore ? <Btn tone="soft" disabled={feed.loadingMore} label={feed.loadingMore ? t('forum.loading') : feed.moreFailed ? t('forum.moreFailed') : t('forum.showMore')} onPress={() => void feed.loadMore()} /> : null}
      </View>
    </Screen>
  );
}

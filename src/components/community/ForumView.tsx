import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { images } from '@/assets';
import { isLoginExpired } from '@/auth/reauth';
import { pathInfo } from '@/academic';
import { Btn, K, Ms, Rise, T, kp } from '@/components/kit';
import { FlightLayer, MomentStage } from '@/components/home/Moments';
import { Screen } from '@/components/layout/Screen';
import { MascotImage } from '@/components/ollie/MascotImage';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useActivity } from '@/community/activity';
import { communityApi, messageOf, type ForumPost } from '@/community/api';
import { timeAgo } from '@/community/format';
import { feedFilters } from '@/community/topics';
import { useDebounced, useFeed } from '@/community/useFeed';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useAcademicPath, useAcademicStore } from '@/store/academic';
import { fontFamilyForWeight } from '@/theme';

import { BellMoment } from './CommunityMoments';
import { type CommunityTab } from './CommunitySwitch';
import { LikeButton, PostSkeleton, useReauth } from './parts';
import { Face, LevelTag, SquareHeader, SquareTabs, TopicChip, TopicPill } from './Square';
import { EmptyTopicPanel, OfflinePanel, SignedOutPanel } from './SquareStates';

/** One question in the Study Square (board 1): who asked it and when, its topic, the title, likes, answers and its state. */
function PostCard({ post, fresh, onOpen, onLike }: { post: ForumPost; fresh: number; onOpen: () => void; onLike: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${post.title}, ${post.authorName}`} onPress={onOpen}>
      {({ pressed }) => (
        <View style={{ gap: 8, padding: 14, borderRadius: 20, backgroundColor: p.card, boxShadow: pressed ? 'none' : `0 4px 0 0 ${p.line}`, transform: [{ translateY: pressed ? 4 : 0 }] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Face name={post.authorName} avatar={post.authorAvatar} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <T w="900" size={14} lh={19} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {post.authorName}
                </T>
                <LevelTag level={post.authorLevel} />
              </View>
              <T size={12} lh={16} color={p.sub}>
                {timeAgo(post.createdAt)}
              </T>
            </View>
            <View style={{ maxWidth: '45%' }}>
              <TopicPill topic={post.topic} />
            </View>
          </View>
          <T w="900" size={16} lh={21}>
            {post.title}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <LikeButton liked={post.liked} count={post.likes} onPress={onLike} label={t('forum.likeQuestion')} />
            {post.replies > 0 ? (
              <View accessible accessibilityLabel={t(post.replies === 1 ? 'forum.replies.one' : 'forum.replies.other', { n: post.replies })} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <ArtIcon name="alert-reply" size={22} />
                <T w="800" size={13} lh={18} color={p.sub}>
                  {post.replies === 1 ? t('sq.answer') : t('sq.answers', { n: post.replies })}
                </T>
              </View>
            ) : null}
            <View style={{ flex: 1 }} />
            {post.solved ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingLeft: 4, paddingRight: 8, borderRadius: 999, backgroundColor: p.mintBg }}>
                <ArtIcon name="ui-done" size={18} />
                <T w="900" size={11} lh={15} color={p.mintInk} style={{ letterSpacing: 0.4, textTransform: 'uppercase' }}>
                  {t('sq.answered')}
                </T>
              </View>
            ) : fresh > 0 ? (
              <View style={{ paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, backgroundColor: K.rose }}>
                <T w="900" size={11} lh={15} color="#ffffff" style={{ letterSpacing: 0.4, textTransform: 'uppercase' }}>
                  {t('sq.newOnPost', { n: fresh })}
                </T>
              </View>
            ) : post.replies === 0 ? (
              <View style={{ flexShrink: 1, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, backgroundColor: p.goldBg }}>
                <T w="900" size={11} lh={15} color={p.goldInk} numberOfLines={1} style={{ letterSpacing: 0.4, textTransform: 'uppercase' }}>
                  {t('sq.noAnswer')}
                </T>
              </View>
            ) : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** The navy card at the top: the course's Study Square, one line, the Ask button and Ollie with his friends. */
function AskHero({ short, onAsk }: { short: string; onAsk: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, paddingLeft: 16, paddingRight: 12, borderRadius: 22, backgroundColor: p.hero, boxShadow: `0 5px 0 0 ${p.heroEdge}`, overflow: 'hidden' }}>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <T w="800" size={11} lh={14} color={K.gold} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>
          {t('sq.heroTag', { short })}
        </T>
        <T w="900" size={19} lh={24} color="#ffffff">
          {t('sq.heroTitle')}
        </T>
        <Pressable accessibilityRole="button" accessibilityLabel={t('sq.askBtn')} onPressIn={() => haptic.tap()} onPress={onAsk} style={{ alignSelf: 'flex-start' }}>
          {({ pressed }) => (
            <View style={{ height: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 12, backgroundColor: K.gold, boxShadow: pressed ? 'none' : `0 4px 0 0 ${K.goldEdge}`, transform: [{ translateY: pressed ? 4 : 0 }] }}>
              <Ms name="edit_square" size={20} color={K.ink} />
              <T w="900" size={14} lh={18} color={K.ink}>
                {t('sq.askBtn')}
              </T>
            </View>
          )}
        </Pressable>
      </View>
      <MascotImage source={images.friends} contentFit="contain" style={{ width: 118, height: 104 }} accessibilityLabel="Professor Ollie with two study friends" />
    </View>
  );
}

export function ForumView({ onSwitch }: { onSwitch: (v: CommunityTab) => void }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const path = useAcademicPath();
  const short = pathInfo(path).short;
  const mine = useAcademicStore((s) => s.profile?.subjects);
  const [topic, setTopic] = useState('all');
  const [query, setQuery] = useState('');
  const searchText = useDebounced(query.trim(), 350);
  const filters = useMemo(() => feedFilters(path, mine), [path, mine]);
  const feed = useFeed(path, topic, searchText);
  const news = useActivity();
  const reauth = useReauth();
  const freshOf = (id: string) => news.items.find((n) => n.id === id)?.unread ?? 0;
  const ask = (preset?: string) => router.push(preset && preset !== 'all' ? { pathname: '/ask', params: { topic: preset } } : '/ask');
  const signedOut = feed.status === 'error' && !!feed.error && isLoginExpired(feed.error);
  // Board 10: a subject with no questions yet shows just the topics and the empty card.
  const emptyTopic = feed.status === 'ready' && feed.posts.length === 0 && !searchText && topic !== 'all';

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
    <MomentStage>
      <View style={{ flex: 1 }}>
        <Screen tabBar={false} bottomPad={40}>
          <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 12 }}>
            <SquareHeader
              title={t('fo.title')}
              onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
              right={
                signedOut ? undefined : (
                  <BellMoment unread={news.total} loaded={news.loaded} label={news.total > 0 ? t('sq.yourQuestionsA11y', { n: news.total }) : t('sq.yourQuestions')} onPress={() => router.push('/my-questions' as never)} />
                )
              }
            />
            {signedOut ? null : <SquareTabs active="forum" onChange={onSwitch} />}

            {signedOut ? <SignedOutPanel onSignIn={reauth} /> : null}

            {feed.status === 'error' && feed.error && !signedOut ? <OfflinePanel offline={feed.error.status === 0} message={feed.error.message} onRetry={feed.reload} /> : null}

            {feed.status !== 'error' ? (
              <>
                {emptyTopic ? null : (
                  <Rise>
                    <AskHero short={short} onAsk={() => ask(topic)} />
                  </Rise>
                )}

                {news.total > 0 && !emptyTopic ? (
                  <Pressable accessibilityRole="link" onPress={() => router.push('/my-questions' as never)}>
                    {({ pressed }) => (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: p.mintBg, opacity: pressed ? 0.7 : 1 }}>
                        <ArtIcon name="icon-my-questions" size={30} />
                        <T w="800" size={14} lh={19} color={p.mintInk} style={{ flex: 1 }}>
                          {news.total === 1 ? t('sq.newReply') : t('sq.newReplies', { n: news.total })}
                        </T>
                        <Ms name="chevron_right" size={22} color={p.mintInk} />
                      </View>
                    )}
                  </Pressable>
                ) : null}

                {emptyTopic ? null : (
                <View style={{ height: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line }}>
                  <Ms name="search" size={22} color={p.mute} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder={t('sq.search')}
                    placeholderTextColor={p.mute}
                    accessibilityLabel={t('sq.searchA11y')}
                    returnKeyType="search"
                    autoCorrect={false}
                    maxLength={80}
                    style={{ flex: 1, minWidth: 0, fontFamily: fontFamilyForWeight('600'), fontSize: 15, color: p.text, paddingVertical: 0 }}
                  />
                  {query ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={t('forum.clearSearch')} onPress={() => setQuery('')} hitSlop={10}>
                      <Ms name="close" size={20} color={p.sub} />
                    </Pressable>
                  ) : null}
                </View>
                )}

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
                  {filters.map((f) => (
                    <TopicChip key={f.id} topic={f.id === 'all' ? null : f.id} label={f.id === 'all' ? t('sq.all') : f.label} on={topic === f.id} onPress={() => setTopic(f.id)} />
                  ))}
                </ScrollView>
              </>
            ) : null}

            {feed.status === 'loading' ? (
              <>
                <PostSkeleton />
                <PostSkeleton />
              </>
            ) : null}

            {feed.status === 'ready'
              ? feed.posts.map((post, i) => (
                  <Rise key={post.id} delay={Math.min(i, 5) * 50}>
                    <PostCard post={post} fresh={freshOf(post.id)} onOpen={() => router.push({ pathname: '/discussion', params: { id: post.id } })} onLike={() => void like(post)} />
                  </Rise>
                ))
              : null}

            {feed.status === 'ready' && feed.posts.length === 0 ? (
              searchText ? (
                <View style={{ alignItems: 'center', gap: 6, paddingVertical: 18 }}>
                  <ArtIcon name="icon-study-square" size={56} />
                  <T w="900" size={18} lh={24} center>
                    {t('forum.emptyTitleFiltered')}
                  </T>
                  <T size={14} lh={20} color={p.sub} center>
                    {t('forum.emptyBodyFiltered')}
                  </T>
                </View>
              ) : (
                <EmptyTopicPanel topic={topic === 'all' ? null : topic} onAsk={() => ask(topic)} onTutor={() => router.push('/tutor')} />
              )
            ) : null}

            {feed.status === 'ready' && feed.hasMore ? <Btn tone="soft" disabled={feed.loadingMore} label={feed.loadingMore ? t('forum.loading') : feed.moreFailed ? t('forum.moreFailed') : t('forum.showMore')} onPress={() => void feed.loadMore()} /> : null}
          </View>
          <FlightLayer />
        </Screen>
      </View>
    </MomentStage>
  );
}

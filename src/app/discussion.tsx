import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, TextInput, View, type ScrollViewInstance } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { Avatar, BackBar, ForumProblem, LevelBadge, LikeButton, StatusBadge, TopicTag } from '@/components/community/parts';
import { ReportSheet } from '@/components/community/ReportSheet';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { CommunityError, communityApi, messageOf, type Discussion, type ForumReply, type ReportReason, type TargetKind } from '@/community/api';
import { useSeenStore } from '@/community/activity';
import { timeAgo } from '@/community/format';
import { useForumSignal } from '@/community/signal';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { t as tNow, useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { ensureAiConsent } from '@/lib/consent';
import { useUserStore } from '@/store/user';
import { colors, FONT_SCALE_CAP, glass, liftOnDark, shadowSm } from '@/theme';

const REPLY_MAX = 1500;

function ReplyCard({
  reply,
  isAnswer,
  canChoose,
  onLike,
  onChoose,
  onReport,
  onDelete,
}: {
  reply: ForumReply;
  isAnswer: boolean;
  canChoose: boolean;
  onLike: () => void;
  onChoose: () => void;
  onReport: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  return (
    <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md" style={isAnswer ? { borderWidth: 2, borderColor: '#34d399' } : undefined}>
      {isAnswer ? (
        <PopIn style={{ alignSelf: 'flex-start' }}>
          <View className="flex-row items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1">
            <Icon name="verified" size={14} color="#065f46" />
            <Text variant="label-sm" className="text-emerald-800">
              {t('discussion.bestAnswer')}
            </Text>
          </View>
        </PopIn>
      ) : null}
      <View className="flex-row items-center gap-2.5">
        <Avatar name={reply.authorName} size={32} />
        <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-1.5">
          <Text variant="label-md">{reply.authorName}</Text>
          <LevelBadge level={reply.authorLevel} />
          {reply.byAsker ? (
            <View className="rounded bg-surface-container px-1.5">
              <Text variant="label-sm" className="text-on-surface-variant">
                {t('discussion.askedThis')}
              </Text>
            </View>
          ) : null}
          <Text variant="label-sm" weight="500" className="text-on-surface-variant" style={{ fontSize: 11, letterSpacing: 0 }}>
            • {timeAgo(reply.createdAt)}
          </Text>
        </View>
      </View>
      <Text variant="body-md" selectable>
        {reply.body}
      </Text>
      <View className="flex-row items-center justify-between">
        <LikeButton liked={reply.liked} count={reply.likes} onPress={onLike} label={t('forum.likeReply')} />
        <View className="flex-row items-center">
          {canChoose ? (
            <Pressable accessibilityRole="button" accessibilityLabel={isAnswer ? t('discussion.removeBest') : t('discussion.markBest')} onPress={onChoose} className="h-10 flex-row items-center gap-1 rounded-full px-3">
              <Icon name="check_circle" size={20} color={isAnswer ? liftOnDark('#065f46', 0.65) : colors['on-surface-variant']} />
              <Text variant="label-sm" style={{ color: isAnswer ? liftOnDark('#065f46', 0.65) : colors['on-surface-variant'] }}>
                {isAnswer ? t('discussion.undo') : t('discussion.thisHelped')}
              </Text>
            </Pressable>
          ) : null}
          {reply.mine ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('discussion.deleteReply')} onPress={onDelete} className="h-10 w-10 items-center justify-center rounded-full">
              <Icon name="delete" size={20} color={colors['on-surface-variant']} />
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={t('discussion.reportReply')} onPress={onReport} className="h-10 w-10 items-center justify-center rounded-full">
              <Icon name="flag" size={20} color={colors['on-surface-variant']} />
            </Pressable>
          )}
        </View>
      </View>
    </Surface>
  );
}

export default function DiscussionScreen() {
  const router = useRouter();
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const name = useUserStore((s) => s.name);
  const keyboard = useKeyboardHeight();
  const bump = useForumSignal((s) => s.bump);
  const scrollRef = useRef<ScrollViewInstance>(null);

  // What the server last said about this discussion, kept with the id it answers so a different id shows 'loading' at once.
  const [result, setResult] = useState<{ id: string; data?: Discussion; error?: CommunityError } | null>(null);
  const [reloads, setReloads] = useState(0);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [reporting, setReporting] = useState<{ kind: TargetKind; id: string } | null>(null);

  useEffect(() => {
    let stale = false;
    communityApi.discussion(id).then(
      (data) => {
        if (!stale) setResult({ id, data });
      },
      (e) => {
        // A reload that fails leaves what is on screen alone.
        if (!stale) setResult((prev) => (prev?.id === id && prev.data ? prev : { id, error: e instanceof CommunityError ? e : new CommunityError(0, 'offline', tNow('community.offline')) }));
      },
    );
    return () => {
      stale = true;
    };
  }, [id, reloads]);

  const current = result?.id === id ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;
  const state = !current ? 'loading' : data ? 'ready' : error?.status === 404 ? 'gone' : 'error';
  const setData = (change: (d: Discussion) => Discussion) => setResult((r) => (r?.data ? { ...r, data: change(r.data) } : r));
  const load = (fresh = false) => {
    if (fresh) setResult(null);
    setReloads((n) => n + 1);
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const patchPost = (change: Partial<Discussion['post']>) => setData((d) => ({ ...d, post: { ...d.post, ...change } }));
  const patchReply = (replyId: string, change: Partial<ForumReply>) => setData((d) => ({ ...d, replies: d.replies.map((r) => (r.id === replyId ? { ...r, ...change } : r)) }));
  const dropReply = (replyId: string) =>
    setData((d) => {
      const solvedHere = d.post.solvedReplyId === replyId;
      return { post: { ...d.post, replies: Math.max(d.post.replies - 1, 0), solved: solvedHere ? false : d.post.solved, solvedReplyId: solvedHere ? null : d.post.solvedReplyId }, replies: d.replies.filter((r) => r.id !== replyId) };
    });

  async function like(kind: TargetKind, target: { id: string; liked: boolean; likes: number }) {
    haptic.select();
    const apply = (liked: boolean, likes: number) => (kind === 'post' ? patchPost({ liked, likes }) : patchReply(target.id, { liked, likes }));
    apply(!target.liked, Math.max(target.likes + (target.liked ? -1 : 1), 0));
    try {
      const result = await communityApi.like(kind, target.id);
      apply(result.liked, result.likes);
      bump();
    } catch (e) {
      apply(target.liked, target.likes);
      Alert.alert(t('forum.cantLike'), messageOf(e));
    }
  }

  async function chooseAnswer(replyId: string) {
    if (!data) return;
    const before = { solved: data.post.solved, solvedReplyId: data.post.solvedReplyId };
    const next = before.solvedReplyId === replyId ? null : replyId;
    haptic.select();
    patchPost({ solved: next !== null, solvedReplyId: next });
    try {
      await communityApi.solve(data.post.id, next);
      bump();
    } catch (e) {
      patchPost(before);
      Alert.alert(t('discussion.cantSave'), messageOf(e));
    }
  }

  function confirmDelete(kind: TargetKind, targetId: string) {
    Alert.alert(t(kind === 'post' ? 'discussion.deletePostTitle' : 'discussion.deleteReplyTitle'), t(kind === 'post' ? 'discussion.deletePostBody' : 'discussion.deleteReplyBody'), [
      { text: t('discussion.keepIt'), style: 'cancel' },
      {
        text: t('discussion.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await communityApi.remove(kind, targetId);
            bump();
            if (kind === 'post') goBack();
            else dropReply(targetId);
          } catch (e) {
            Alert.alert(t('discussion.cantDelete'), messageOf(e));
          }
        },
      },
    ]);
  }

  async function report(reason: ReportReason) {
    const target = reporting;
    setReporting(null);
    if (!target) return;
    try {
      const result = await communityApi.report(target.kind, target.id, reason);
      bump();
      if (result.hidden) {
        if (target.kind === 'post') goBack();
        else dropReply(target.id);
      }
      Alert.alert(t('discussion.thanks'), t('discussion.thanksBody'));
    } catch (e) {
      Alert.alert(t('discussion.cantReport'), messageOf(e));
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    // The safety check reads the reply with an AI, so the student has to have agreed to that.
    if (!(await ensureAiConsent())) {
      setProblem(t('discussion.consent'));
      return;
    }
    setSending(true);
    setProblem(null);
    try {
      const reply = await communityApi.reply({ post: id, body, name });
      setData((d) => ({ post: { ...d.post, replies: d.post.replies + 1 }, replies: [...d.replies, reply] }));
      setDraft('');
      bump();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setSending(false);
    }
  }

  const post = data?.post;

  // Looking at your own question means you have seen the replies on it (the ones other students wrote).
  const markSeen = useSeenStore((s) => s.markSeen);
  const ownQuestion = !!post?.mine;
  const othersReplies = data ? data.replies.filter((r) => !r.mine).length : 0;
  useEffect(() => {
    if (ownQuestion && id) markSeen(id, othersReplies);
  }, [ownQuestion, id, othersReplies, markSeen]);
  const canSend = draft.trim().length > 0 && !sending;

  return (
    <Screen
      tabBar={false}
      scrollRef={scrollRef}
      headerPadding={8}
      header={
        <BackBar
          title={t('discussion.title')}
          right={
            post ? (
              <View className="flex-row items-center">
                <Pressable accessibilityRole="button" accessibilityLabel={t('discussion.reload')} onPress={() => load()} className="h-11 w-11 items-center justify-center rounded-xl">
                  <Icon name="refresh" size={22} color={colors['on-surface-variant']} />
                </Pressable>
                {post.mine ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('discussion.deleteMine')} onPress={() => confirmDelete('post', post.id)} className="h-11 w-11 items-center justify-center rounded-xl">
                    <Icon name="delete" size={22} color={colors['on-surface-variant']} />
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('discussion.reportQuestion')} onPress={() => setReporting({ kind: 'post', id: post.id })} className="h-11 w-11 items-center justify-center rounded-xl">
                    <Icon name="flag" size={22} color={colors['on-surface-variant']} />
                  </Pressable>
                )}
              </View>
            ) : undefined
          }
        />
      }
      footerBlur
      footerBackground={glass(0.85)}
      footerShadow="0 -4px 16px rgba(25,25,48,0.06)"
      footerOffset={keyboard}
      footer={
        state === 'ready' ? (
          <View className="px-space-md pb-2 pt-2">
            {problem ? (
              <View className="mb-2 flex-row items-start gap-2 rounded-xl bg-error-container px-3 py-2">
                <Icon name="info" size={18} color={colors['on-error-container']} />
                <Text variant="body-sm" className="flex-1 text-on-error-container">
                  {problem}
                </Text>
              </View>
            ) : null}
            <View className="flex-row items-end gap-1 rounded-3xl bg-surface-container-lowest p-1.5" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
              <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                value={draft}
                onChangeText={(text) => {
                  setDraft(text);
                  setProblem(null);
                }}
                multiline
                maxLength={REPLY_MAX}
                editable={!sending}
                placeholder={t('discussion.placeholder')}
                placeholderTextColor={colors.outline}
                className="min-w-0 flex-1 px-3 text-on-surface"
                style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15, lineHeight: 20, maxHeight: 112, paddingTop: 10, paddingBottom: 10 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('discussion.send')}
                accessibilityState={{ disabled: !canSend }}
                disabled={!canSend}
                onPress={() => void send()}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: canSend ? colors['primary-container'] : colors['surface-container-high'], boxShadow: canSend ? `0 3px 0 0 ${colors.primary}` : undefined }}
              >
                {sending ? <ActivityIndicator size="small" color={colors['on-primary']} /> : <Icon name="arrow_upward" size={20} color={canSend ? colors['on-primary'] : colors.outline} />}
              </Pressable>
            </View>
          </View>
        ) : undefined
      }
    >
      <View className="gap-space-md px-gutter pb-space-md pt-space-sm">
        {state === 'loading' ? (
          <View className="items-center py-space-xl">
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : null}

        {state === 'gone' ? <ForumProblem message={t('discussion.gone')} onRetry={goBack} /> : null}
        {state === 'error' ? <ForumProblem offline={error?.status === 0} message={error?.message ?? t('discussion.openFailed')} onRetry={error?.retryable === false ? undefined : () => load(true)} /> : null}

        {state === 'ready' && post && data ? (
          <>
            <Reveal>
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
              <Text variant="headline-sm" style={{ lineHeight: 24 }} selectable>
                {post.title}
              </Text>
              {post.body ? (
                <Text variant="body-md" className="text-on-surface-variant" selectable>
                  {post.body}
                </Text>
              ) : null}
              <View className="flex-row items-center justify-between pt-1">
                <LikeButton liked={post.liked} count={post.likes} onPress={() => void like('post', post)} label={t('forum.likeQuestion')} />
                <Text variant="label-md" className="px-3 text-on-surface-variant">
                  {t(post.replies === 1 ? 'forum.replies.one' : 'forum.replies.other', { n: post.replies })}
                </Text>
              </View>
            </Surface>
            </Reveal>

            {data.replies.length === 0 ? (
              <View className="items-center gap-1 rounded-xl bg-surface-container-low p-space-lg" style={{ boxShadow: shadowSm }}>
                <Text variant="headline-sm" className="text-center">
                  {t('discussion.noReplies')}
                </Text>
                <Text variant="body-sm" className="text-center text-on-surface-variant">
                  {post.mine ? t('discussion.noRepliesMine') : t('discussion.noRepliesOther')}
                </Text>
              </View>
            ) : null}

            {data.replies.map((r, i) => (
              <Reveal key={r.id} index={i + 1}>
                <ReplyCard
                  reply={r}
                  isAnswer={post.solvedReplyId === r.id}
                  canChoose={post.mine && !r.mine}
                  onLike={() => void like('reply', r)}
                  onChoose={() => void chooseAnswer(r.id)}
                  onReport={() => setReporting({ kind: 'reply', id: r.id })}
                  onDelete={() => confirmDelete('reply', r.id)}
                />
              </Reveal>
            ))}
          </>
        ) : null}
      </View>
      <ReportSheet visible={reporting !== null} onPick={(reason) => void report(reason)} onClose={() => setReporting(null)} />
    </Screen>
  );
}

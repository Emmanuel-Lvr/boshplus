import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, Alert, Pressable, View, type ScrollViewInstance } from 'react-native';
import { images } from '@/assets';

import { Screen } from '@/components/layout/Screen';
import { Avatar, BackBar, ForumProblem, LikeButton, StatusBadge, TopicTag } from '@/components/community/parts';
import { ReportSheet } from '@/components/community/ReportSheet';
import { Chip, Col, Field, IconBtn, K, KCard, KPill, Ms, Note, Pop, Rise, Row, Sect, T, kp } from '@/components/kit';
import { CommunityError, communityApi, messageOf, type Discussion, type ForumReply, type ReportReason, type TargetKind } from '@/community/api';
import { useSeenStore } from '@/community/activity';
import { timeAgo } from '@/community/format';
import { useForumSignal } from '@/community/signal';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { t as tNow, useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { ensureAiConsent } from '@/lib/consent';
import { playEvent } from '@/lib/sounds';
import { useUserStore } from '@/store/user';
import { glass } from '@/theme';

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
  const p = kp();
  return (
    <KCard borderColor={isAnswer ? K.mint : undefined} lipColor={isAnswer ? K.mint : undefined} style={{ gap: 10 }}>
      {isAnswer ? (
        <Pop>
          <KPill fill="mint" icon="workspace_premium" label={t('discussion.bestAnswer')} upper style={{ alignSelf: 'flex-start' }} />
        </Pop>
      ) : null}
      <Row gap={10}>
        <Avatar name={reply.authorName} size={40} />
        <Col f1>
          <Row gap={6} wrap>
            <T w="800">{reply.authorName}</T>
            {reply.byAsker ? <KPill tone="blue" label={t('discussion.askedThis')} upper /> : null}
          </Row>
          <T k="sm" color={p.sub}>
            {t('discussion.levelAgo', { n: reply.authorLevel, ago: timeAgo(reply.createdAt) })}
          </T>
        </Col>
        {reply.mine ? <IconBtn icon="delete" label={t('discussion.deleteReply')} onPress={onDelete} /> : <IconBtn icon="flag" label={t('discussion.reportReply')} onPress={onReport} />}
      </Row>
      <T selectable>{reply.body}</T>
      <Row gap={8} wrap>
        <LikeButton liked={reply.liked} count={reply.likes} onPress={onLike} label={t('forum.likeReply')} />
        {canChoose ? <Chip icon="workspace_premium" iconFill={isAnswer} on={isAnswer} label={isAnswer ? t('discussion.undo') : t('discussion.markBest')} accessibilityLabel={isAnswer ? t('discussion.removeBest') : t('discussion.markBest')} onPress={onChoose} /> : null}
      </Row>
    </KCard>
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
    if (next) playEvent('task.check');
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
    playEvent('action.warning');
    Alert.alert(t(kind === 'post' ? 'discussion.deletePostTitle' : 'discussion.deleteReplyTitle'), t(kind === 'post' ? 'discussion.deletePostBody' : 'discussion.deleteReplyBody'), [
      { text: t('discussion.keepIt'), style: 'cancel' },
      {
        text: t('discussion.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await communityApi.remove(kind, targetId);
            playEvent('item.deleted');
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
      playEvent('message.send');
      setData((d) => ({ post: { ...d.post, replies: d.post.replies + 1 }, replies: [...d.replies, reply] }));
      setDraft('');
      bump();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
    } catch (e) {
      playEvent('action.failed');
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
  const p = kp();
  // The chosen answer first, then the rest in the order they came.
  const ordered = data ? [...data.replies].sort((x, y) => Number(y.id === post?.solvedReplyId) - Number(x.id === post?.solvedReplyId)) : [];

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
              <Row>
                <IconBtn icon="refresh" label={t('discussion.reload')} onPress={() => load()} />
                {post.mine ? (
                  <IconBtn icon="delete" label={t('discussion.deleteMine')} onPress={() => confirmDelete('post', post.id)} />
                ) : (
                  <IconBtn icon="flag" label={t('discussion.reportQuestion')} onPress={() => setReporting({ kind: 'post', id: post.id })} />
                )}
              </Row>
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
          <View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}>
            {problem ? (
              <Note icon="info" iconColor={K.rose}>
                {problem}
              </Note>
            ) : null}
            <Row gap={8} style={{ alignItems: 'flex-end' }}>
              <View style={{ paddingBottom: 8 }}>
                <Avatar name={name || '?'} size={32} />
              </View>
              <Field
                value={draft}
                onChangeText={(text) => {
                  setDraft(text);
                  setProblem(null);
                }}
                multiline
                maxLength={REPLY_MAX}
                editable={!sending}
                accessibilityLabel={t('discussion.yourReply')}
                placeholder={t('discussion.placeholder')}
                style={{ flex: 1, minHeight: 48, maxHeight: 112, borderRadius: 24 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('discussion.send')}
                accessibilityState={{ disabled: !canSend }}
                disabled={!canSend}
                onPress={() => void send()}
                style={{ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: canSend ? K.blue : p.track, boxShadow: canSend ? '0 3px 0 0 #2741d9' : undefined }}
              >
                {sending ? <ActivityIndicator size="small" color="#ffffff" /> : <Ms name="send" fill color={canSend ? '#ffffff' : p.mute} />}
              </Pressable>
            </Row>
          </View>
        ) : undefined
      }
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 14 }}>
        {state === 'loading' ? (
          <View style={{ alignItems: 'center', paddingVertical: 32 }}>
            <ActivityIndicator color={p.primary} />
          </View>
        ) : null}
        {state === 'gone' ? <ForumProblem message={t('discussion.gone')} onRetry={goBack} /> : null}
        {state === 'error' ? <ForumProblem offline={error?.status === 0} message={error?.message ?? t('discussion.openFailed')} onRetry={error?.retryable === false ? undefined : () => load(true)} /> : null}
        {state === 'ready' && post && data ? (
          <>
            <Rise>
              <KCard style={{ gap: 12 }}>
                <Row gap={10}>
                  <Avatar name={post.authorName} />
                  <Col f1>
                    <Row gap={6} wrap>
                      <T w="800">{post.authorName}</T>
                      {post.mine ? <KPill tone="blue" label={t('discussion.you')} upper /> : null}
                    </Row>
                    <T k="sm" color={p.sub}>
                      {t('discussion.levelAgo', { n: post.authorLevel, ago: timeAgo(post.createdAt) })}
                    </T>
                  </Col>
                  <TopicTag topic={post.topic} />
                </Row>
                <T k="h3" selectable accessibilityRole="header">
                  {post.title}
                </T>
                {post.body ? (
                  <T color={p.sub} selectable>
                    {post.body}
                  </T>
                ) : null}
                <Row gap={8}>
                  <LikeButton liked={post.liked} count={post.likes} onPress={() => void like('post', post)} label={t('forum.likeQuestion')} />
                  <KPill icon="chat_bubble" iconFill={false} label={t(post.replies === 1 ? 'forum.replies.one' : 'forum.replies.other', { n: post.replies })} />
                  <View style={{ flex: 1 }} />
                  <StatusBadge solved={post.solved} />
                </Row>
              </KCard>
            </Rise>

            {data.replies.length > 0 ? <Sect title={t('discussion.answers')} right={<T k="tag" color={p.sub}>{t('discussion.bestFirst')}</T>} /> : null}

            {data.replies.length === 0 ? (
              <KCard flat style={{ alignItems: 'center', gap: 4 }}>
                <T k="h3" center>
                  {t('discussion.noReplies')}
                </T>
                <T k="sm" center color={p.sub}>
                  {post.mine ? t('discussion.noRepliesMine') : t('discussion.noRepliesOther')}
                </T>
              </KCard>
            ) : null}
            {ordered.map((r, i) => (
              <Rise key={r.id} delay={Math.min(i + 1, 6) * 50}>
                <ReplyCard
                  reply={r}
                  isAnswer={post.solvedReplyId === r.id}
                  canChoose={post.mine && !r.mine}
                  onLike={() => void like('reply', r)}
                  onChoose={() => void chooseAnswer(r.id)}
                  onReport={() => setReporting({ kind: 'reply', id: r.id })}
                  onDelete={() => confirmDelete('reply', r.id)}
                />
              </Rise>
            ))}

            <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => router.push('/tutor')} accessibilityRole="button" accessibilityLabel={t('discussion.tutorTitle')}>
              <Row gap={12}>
                <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                <Col f1>
                  <T w="800" color={p.violetInk}>
                    {t('discussion.tutorTitle')}
                  </T>
                  <T k="sm" color={p.sub}>
                    {t('discussion.tutorBody')}
                  </T>
                </Col>
                <Ms name="arrow_forward" color={p.violetInk} />
              </Row>
            </KCard>

            <Note icon="shield" iconColor={p.primary}>
              {t('discussion.safeNote')}
            </Note>
          </>
        ) : null}
      </View>
      <ReportSheet visible={reporting !== null} onPick={(reason) => void report(reason)} onClose={() => setReporting(null)} />
    </Screen>
  );
}

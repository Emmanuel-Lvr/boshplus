import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Screen } from '@/components/layout/Screen';
import { ForumProblem, LikeButton } from '@/components/community/parts';
import { ReportSheet } from '@/components/community/ReportSheet';
import { freshAt, HelpedSeal, Unroll } from '@/components/community/CommunityMoments';
import { Face, LevelTag, RoundBtn, SectionLabel, SquareCard, TopicPill } from '@/components/community/Square';
import { K, Ms, Note, Pop, Rise, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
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
import { fontFamilyForWeight } from '@/theme';

const REPLY_MAX = 1500;

/** One answer (board 2): who wrote it and when, the answer, its likes, and what this student can do with it. */
function ReplyCard({
  reply,
  isAnswer,
  sealAt,
  askerName,
  canChoose,
  onLike,
  onChoose,
  onReport,
  onDelete,
}: {
  reply: ForumReply;
  isAnswer: boolean;
  /** The asker just chose this answer: the seal stamps on at this many ms from now (board A). */
  sealAt: number | null;
  askerName: string;
  canChoose: boolean;
  onLike: () => void;
  onChoose: () => void;
  onReport: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const p = kp();
  const ribbon = (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingLeft: 4, paddingRight: 10, borderRadius: 999, backgroundColor: p.mintBg }}>
      <ArtIcon name="ui-done" size={18} />
      <T w="900" size={11} lh={15} color={p.mintInk} style={{ letterSpacing: 0.4, textTransform: 'uppercase' }}>
        {t('sq.helped', { name: askerName })}
      </T>
    </View>
  );
  return (
    <SquareCard good={isAnswer} style={{ gap: 8 }}>
      {isAnswer && sealAt !== null ? <HelpedSeal at={sealAt} /> : null}
      {isAnswer && sealAt !== null ? <Unroll at={sealAt + 520}>{ribbon}</Unroll> : isAnswer ? <Pop>{ribbon}</Pop> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Face name={reply.authorName} avatar={reply.authorAvatar} size={32} />
        <T w="900" size={14} lh={19} numberOfLines={1} style={{ flexShrink: 1 }}>
          {reply.authorName}
        </T>
        {reply.byAsker ? (
          <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: p.violetBg }}>
            <T w="900" size={10} lh={14} color={p.violetInk} style={{ letterSpacing: 0.5, textTransform: 'uppercase' }}>
              {t('sq.asker')}
            </T>
          </View>
        ) : (
          <LevelTag level={reply.authorLevel} />
        )}
        <T size={12} lh={16} color={p.sub} style={{ marginLeft: 'auto' }}>
          {timeAgo(reply.createdAt)}
        </T>
      </View>
      <T size={15} lh={22} selectable>
        {reply.body}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <LikeButton liked={reply.liked} count={reply.likes} onPress={onLike} label={t('forum.likeReply')} />
        <View style={{ flex: 1 }} />
        {canChoose ? (
          <Pressable accessibilityRole="button" accessibilityLabel={isAnswer ? t('discussion.removeBest') : t('sq.thisHelped')} onPressIn={() => haptic.tap()} onPress={onChoose}>
            {({ pressed }) => (
              <View style={{ height: 40, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center', backgroundColor: isAnswer ? p.card : K.mint, borderWidth: isAnswer ? 1.5 : 0, borderColor: p.line, boxShadow: pressed ? 'none' : `0 4px 0 0 ${isAnswer ? p.line : K.mintEdge}`, transform: [{ translateY: pressed ? 4 : 0 }] }}>
                <T w="900" size={14} lh={18} color={isAnswer ? p.sub : '#052e16'}>
                  {isAnswer ? t('sq.undoHelped') : t('sq.thisHelped')}
                </T>
              </View>
            )}
          </Pressable>
        ) : null}
        {reply.mine ? <RoundBtn flat icon="delete" label={t('discussion.deleteReply')} onPress={onDelete} /> : <RoundBtn flat icon="flag" label={t('discussion.reportReply')} onPress={onReport} />}
      </View>
    </SquareCard>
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
  const reduceMotion = useReducedMotion();

  // What the server last said about this discussion, kept with the id it answers so a different id shows 'loading' at once.
  const [result, setResult] = useState<{ id: string; data?: Discussion; error?: CommunityError } | null>(null);
  const [reloads, setReloads] = useState(0);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [reporting, setReporting] = useState<{ kind: TargetKind; id: string } | null>(null);
  const [seal, setSeal] = useState<{ id: string; at: number } | null>(null);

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
    setSeal(next ? { id: next, at: freshAt(120) } : null);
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

  /** The ⋮ button: reload, and report the question (or delete it when it is yours). */
  function openMenu() {
    if (!post) return;
    Alert.alert(post.title, undefined, [
      { text: t('discussion.reload'), onPress: () => load() },
      post.mine
        ? { text: t('discussion.deleteMine'), style: 'destructive', onPress: () => confirmDelete('post', post.id) }
        : { text: t('sq.reportQuestion'), onPress: () => setReporting({ kind: 'post', id: post.id }) },
      { text: t('report.cancel'), style: 'cancel' },
    ]);
  }

  return (
    <Screen
      tabBar={false}
      scrollRef={scrollRef}
      footerBackground={p.bg}
      footerShadow="none"
      footerOffset={keyboard}
      footer={
        state === 'ready' ? (
          <View style={{ paddingTop: 10, paddingHorizontal: 16, paddingBottom: 12, gap: 6, borderTopWidth: 1.5, borderTopColor: p.line }}>
            {problem ? (
              <Note icon="info" iconColor={K.rose}>
                {problem}
              </Note>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <TextInput
                value={draft}
                onChangeText={(text) => {
                  setDraft(text);
                  setProblem(null);
                }}
                multiline
                maxLength={REPLY_MAX}
                editable={!sending}
                accessibilityLabel={t('sq.writeAnswer')}
                placeholder={t('sq.writeAnswer')}
                placeholderTextColor={p.mute}
                style={{ flex: 1, minHeight: 48, maxHeight: 112, paddingHorizontal: 14, paddingTop: 13, paddingBottom: 13, borderRadius: 16, borderWidth: 2, borderColor: p.line, backgroundColor: p.card, fontFamily: fontFamilyForWeight('600'), fontSize: 15, lineHeight: 20, color: p.text }}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={t('sq.sendAnswer')} accessibilityState={{ disabled: !canSend }} disabled={!canSend} onPress={() => void send()}>
                {({ pressed }) => (
                  <View style={{ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: K.blue, opacity: canSend ? 1 : 0.45, boxShadow: pressed ? 'none' : `0 4px 0 0 ${K.blueEdge}`, transform: [{ translateY: pressed ? 4 : 0 }] }}>
                    {sending ? <ActivityIndicator size="small" color="#ffffff" /> : <Ms name="send" color="#ffffff" />}
                  </View>
                )}
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ArtIcon name="icon-safe" size={18} />
              <T size={12} lh={16} color={p.sub}>
                {t('sq.checksAnswers')}
              </T>
            </View>
          </View>
        ) : undefined
      }
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <RoundBtn icon="arrow_back" label={t('community.back')} onPress={() => { playEvent('nav.back'); goBack(); }} />
          {post ? <TopicPill topic={post.topic} big /> : null}
          <View style={{ flex: 1 }} />
          {post ? <RoundBtn flat icon="more_vert" label={post.mine ? t('discussion.deleteMine') : t('sq.reportQuestion')} onPress={openMenu} /> : null}
        </View>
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
              <View style={{ gap: 10, padding: 16, borderRadius: 22, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}` }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Face name={post.authorName} avatar={post.authorAvatar} size={38} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <T w="900" size={14} lh={19} numberOfLines={1} style={{ flexShrink: 1 }}>
                        {post.authorName}
                      </T>
                      <LevelTag level={post.authorLevel} />
                    </View>
                    <T size={12} lh={16} color={p.sub}>
                      {t('sq.asked', { ago: timeAgo(post.createdAt) })}
                    </T>
                  </View>
                </View>
                <T w="900" size={20} lh={26} selectable accessibilityRole="header">
                  {post.title}
                </T>
                {post.body ? (
                  <T size={15} lh={22} color={p.sub} selectable>
                    {post.body}
                  </T>
                ) : null}
                <LikeButton pill liked={post.liked} count={post.likes} onPress={() => void like('post', post)} label={t('forum.likeQuestion')} />
              </View>
            </Rise>

            {data.replies.length > 0 ? <SectionLabel>{data.replies.length === 1 ? t('sq.answer') : t('sq.answers', { n: data.replies.length })}</SectionLabel> : null}

            {data.replies.length === 0 ? (
              <View style={{ alignItems: 'center', gap: 4, paddingVertical: 12 }}>
                <ArtIcon name="alert-reply" size={48} />
                <T w="900" size={17} lh={22} center>
                  {t('discussion.noReplies')}
                </T>
                <T size={14} lh={20} center color={p.sub}>
                  {post.mine ? t('discussion.noRepliesMine') : t('discussion.noRepliesOther')}
                </T>
              </View>
            ) : null}
            {ordered.map((r, i) => (
              <Rise key={r.id} delay={Math.min(i + 1, 6) * 50}>
                <ReplyCard
                  reply={r}
                  isAnswer={post.solvedReplyId === r.id}
                  sealAt={seal?.id === r.id && !reduceMotion ? seal.at : null}
                  askerName={post.authorName}
                  canChoose={post.mine && !r.mine}
                  onLike={() => void like('reply', r)}
                  onChoose={() => void chooseAnswer(r.id)}
                  onReport={() => setReporting({ kind: 'reply', id: r.id })}
                  onDelete={() => confirmDelete('reply', r.id)}
                />
              </Rise>
            ))}
          </>
        ) : null}
      </View>
      <ReportSheet visible={reporting !== null} onPick={(reason) => void report(reason)} onClose={() => setReporting(null)} />
    </Screen>
  );
}

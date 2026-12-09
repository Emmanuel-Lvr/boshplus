import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, TextInput, useWindowDimensions, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';

import { subjectArt } from '@/academic/subject-art';
import { getSubject } from '@/academic/subjects';
import { pathInfo } from '@/academic/types';
import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { OllieWriting } from '@/components/moments/OllieWriting';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { AnswerCard, type AnswerAction } from '@/components/tutor/AnswerCard';
import { LessonBody, LessonMap, type BlockHandlers } from '@/components/tutor/blocks/LessonBlocks';
import { ChatList } from '@/components/tutor/ChatList';
import { JumpToLatest } from '@/components/tutor/JumpToLatest';
import { MicButton } from '@/components/tutor/MicButton';
import { RecordingBar } from '@/components/tutor/RecordingBar';
import { SubjectMark } from '@/components/tutor/SubjectMark';
import { TutorHeader } from '@/components/tutor/TutorHeader';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { TutorHome } from '@/components/tutor/TutorHome';
import { FeedbackSheet, ModeSheet, SubjectSheet } from '@/components/tutor/TutorSheets';
import { Icon } from '@/components/ui/Icon';
import { Pulse } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useVoiceInput } from '@/hooks/use-voice-input';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { playEvent, playSound } from '@/lib/sounds';
import { stopSpeaking } from '@/lib/speech';
import { learningSnapshot } from '@/lib/learning-snapshot';
import { makeCard, streamTutor, TutorError, TutorStreamError, type TutorStatus } from '@/lib/tutor';
import { answerAsText, type PlanItem, type TutorBlock } from '@/lib/tutor-blocks';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useSavedCards } from '@/store/savedCards';
import { useScanStore } from '@/store/scan';
import { useSettingsStore } from '@/store/settings';
import { activeChatOf, BLOCK_QUIZ_XP, FREE_TUTOR_QUESTIONS_PER_DAY, questionsLeft, threadOf, useTutorStore, type Chat, type ChatOptions } from '@/store/tutor';
import { useUserStore } from '@/store/user';
import { kp } from '@/components/kit';
import { colors, FONT_SCALE_CAP, glass } from '@/theme';

const BUBBLE_RADIUS = 16;
const NO_CHATS: Chat[] = [];
/** From this width the chat list sits beside the conversation (tablets, landscape). */
const WIDE = 900;

const STATUS_LABEL: Record<TutorStatus, string> = {
  reading: 'Reading your question…',
  syllabus: 'Using your syllabus…',
  writing: 'Writing an answer…',
};

/** The student's own message; a long one (a scanned question, a set of mistakes) collapses to a few lines. */
function UserText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const long = text.length > 320;
  return (
    <View className="gap-1.5">
      <Text variant="body-md" style={{ color: '#ffffff' }} numberOfLines={long && !open ? 6 : undefined}>
        {text}
      </Text>
      {long ? (
        <Pressable accessibilityRole="button" onPress={() => setOpen((v) => !v)} hitSlop={8}>
          <Text variant="label-md" weight="800" style={{ color: '#ffffff' }}>
            {open ? t('tutor.showLess') : t('tutor.showMore')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A request that did not finish: what went wrong, in words, and what the student can do. */
function Problem({ text, offline, latest, onRetry, onEdit }: { text: string; offline: boolean; latest: boolean; onRetry: () => void; onEdit: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch', gap: 14, padding: 16, borderRadius: 22, borderWidth: 1.5, borderColor: kp().line, backgroundColor: kp().card, boxShadow: `0 4px 0 0 ${kp().line}` }}>
      <View className="flex-row items-start gap-3">
        <Image source={offline ? images.offline : images.oops} contentFit="contain" style={{ width: 56, height: 56 }} accessibilityIgnoresInvertColors />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text variant="body-lg" weight="900" className="text-on-surface">
            {offline ? "You’re offline" : "Ollie couldn’t finish that"}
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            {offline ? 'Check your connection and try again. Your question is kept.' : text || 'Something went wrong while I was writing. Your question is kept.'}
          </Text>
        </View>
      </View>
      {latest ? (
        <View className="flex-row gap-2">
          <Pressable accessibilityRole="button" onPress={onRetry} className="h-12 flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl bg-primary-container" style={{ boxShadow: `0 4px 0 0 ${colors.primary}` }}>
            <Icon name="refresh" size={20} color="#ffffff" />
            <Text variant="label-lg" weight="900" numberOfLines={1} style={{ color: '#ffffff' }}>
              Try again
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onEdit} className="h-12 flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-outline-variant bg-surface-container-lowest">
            <Icon name="edit" size={20} color={colors['on-surface']} />
            <Text variant="label-lg" weight="900" numberOfLines={1} className="text-on-surface">
              Edit question
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const STAGE_NAME: Record<TutorStatus, string> = { reading: 'Reading', syllabus: 'Checking your syllabus', writing: 'Writing' };

/** What Ollie is really doing, as the stages he has been through (the syllabus one only when his instructions carry it). */
function Stages({ status, seen }: { status: TutorStatus; seen: TutorStatus[] }) {
  const stages = (['reading', 'syllabus', 'writing'] as const).filter((x) => x === status || seen.includes(x));
  return (
    <View className="flex-row flex-wrap items-center gap-x-3.5 gap-y-1 pl-1" accessibilityLiveRegion="polite" accessibilityLabel={STATUS_LABEL[status]}>
      {stages.map((x) =>
        x === status ? (
          <View key={x} className="flex-row items-center gap-1.5">
            <Pulse>
              <View className="h-2 w-2 rounded-full bg-primary-container" />
            </Pulse>
            <Text variant="label-md" weight="800">
              {STAGE_NAME[x]}
            </Text>
          </View>
        ) : (
          <View key={x} className="flex-row items-center gap-1">
            <Icon name="check" size={16} color={colors['on-surface-variant']} />
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              {STAGE_NAME[x]}
            </Text>
          </View>
        ),
      )}
    </View>
  );
}

/** The lesson parts of an answer, to keep with the message (nothing when it has none). */
const lessonOf = (a: { blocks?: TutorBlock[]; plan?: PlanItem[] }) => (a.blocks?.length ? { blocks: a.blocks, ...(a.plan ? { plan: a.plan } : {}) } : {});

/** The answer on its way: the stages he is really in, then the text as it is written, with a caret. */
function Streaming({ status, seen, text, blocks, plan }: { status: TutorStatus; seen: TutorStatus[]; text: string; blocks: TutorBlock[]; plan?: PlanItem[] }) {
  return (
    <Animated.View entering={FadeIn.duration(200)} className={`min-w-0 shrink gap-2.5 ${blocks.length || plan ? 'self-stretch' : 'self-start'}`} style={{ maxWidth: '96%' }}>
      {/* Before the first words: Ollie scribbling on his notepad (canvas "BoshPlus app animations", board 8). */}
      {text ? null : <OllieWriting label={STATUS_LABEL[status]} />}
      <Stages status={status} seen={seen} />
      {plan ? <LessonMap plan={plan} blocks={blocks.length} final={false} /> : null}
      {text ? (
        <Animated.View entering={ZoomIn.duration(260)} style={{ minWidth: 0, flexShrink: 1, padding: 16, borderRadius: 22, borderWidth: 1.5, borderColor: '#7C4DFF', backgroundColor: kp().card, boxShadow: '0 4px 0 0 #7C4DFF', transformOrigin: '0% 0%' }}>
          <LessonBody text={text} blocks={blocks} final={false} />
          <View className="mt-1.5 h-4 w-0.5 rounded-sm bg-on-surface" accessibilityElementsHidden />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

export default function TutorScreen() {
  // Time spent here counts towards the student's study time.
  useStudyTimer();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const keyboard = useKeyboardHeight();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const defaultMode = useSettingsStore((st) => st.tutorMode);
  const [input, setInput] = useState('');
  /** The answer being written: what Ollie is doing and the text so far. */
  const [live, setLive] = useState<{ status: TutorStatus; text: string; seen: TutorStatus[]; blocks: TutorBlock[]; plan?: PlanItem[] } | null>(null);
  const busy = live !== null;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const inputRef = useRef<TextInputInstance>(null);
  const [farFromEnd, setFarFromEnd] = useState(false);
  const [sheet, setSheet] = useState<'subject' | 'mode' | null>(null);
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, true>>({});
  const containerY = useRef(0);
  /** The request being answered; aborting it (Stop, leaving the chat) closes it so the server stops the model. */
  const request = useRef<AbortController | null>(null);
  /**
   * Set the moment a question is sent and cleared when its answer ends. `busy` comes from state, so two quick taps (or a
   * tap while the consent check is awaited) can both see it false; this cannot, so one question is never asked twice.
   */
  const sending = useRef(false);
  const savingCard = useRef(false);
  const positions = useRef<Record<string, number>>({});
  // Dictation: the spoken question lands in the input box so the student can check it before sending.
  const voice = useVoiceInput((text) => setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)));

  // The tutor always speaks to the student's own academic path and subjects (see buildTutorContext).
  const profile = useAcademicProfile();
  const thread = useTutorStore((st) => threadOf(st, profile.path));
  const chats = useTutorStore((st) => st.chats[profile.path]) ?? NO_CHATS;
  const activeChatId = useTutorStore((st) => st.activeChat[profile.path]);
  const chat = useTutorStore((st) => activeChatOf(st, profile.path));
  const nextOptions = useTutorStore((st) => st.nextOptions[profile.path]);
  const usage = useTutorStore((st) => st.usage);
  const premium = usePremium();
  const left = questionsLeft(usage, premium);
  const options: ChatOptions = chat ? { subject: chat.subject, mode: chat.mode, level: chat.level } : (nextOptions ?? {});
  const mode = options.mode ?? defaultMode;
  const level = options.level ?? 'standard';
  const subjectName = options.subject ? getSubject(options.subject)?.name : undefined;
  const lastId = thread.at(-1)?.id;
  const lastAssistantId = [...thread].reverse().find((m) => m.role === 'assistant' && !m.error)?.id;

  // Scrolling: a new question goes to the bottom; a new answer starts at its first line, so the student reads it from the top.
  const scrollToAnswerStart = (id: string) => {
    const y = positions.current[id];
    if (y === undefined) return false;
    scrollRef.current?.scrollTo({ y: Math.max(0, containerY.current + y - 8), animated: true });
    return true;
  };
  useEffect(() => {
    const id = setTimeout(() => {
      const last = thread.at(-1);
      // An empty chat shows the home, which reads from the top.
      if (!last && !busy) return;
      if (busy || !last || last.role !== 'assistant' || last.error || !scrollToAnswerStart(last.id)) scrollRef.current?.scrollToEnd({ animated: true });
    }, 90);
    return () => clearTimeout(id);
    // Only when a message arrives or the answering state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, busy]);
  // While the answer streams in, keep the newest text in view unless the student scrolled up to read.
  useEffect(() => {
    if (live?.text && !farFromEnd) scrollRef.current?.scrollToEnd({ animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.text]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const far = contentSize.height - (contentOffset.y + layoutMeasurement.height) > 360;
    setFarFromEnd((was) => (was === far ? was : far));
  };

  /** Sends the conversation so far (ending with the student's question) and streams Professor Ollie's reply into the chat. */
  const ask = async () => {
    const history = threadOf(useTutorStore.getState(), profile.path);
    // The chat's settings as they are now: a mission or starter may have just set the subject.
    const now = useTutorStore.getState();
    const current = activeChatOf(now, profile.path);
    const settings: ChatOptions = current ? { subject: current.subject, mode: current.mode, level: current.level, lessonId: current.lessonId } : (now.nextOptions[profile.path] ?? {});
    const chatMode = settings.mode ?? defaultMode;
    const controller = new AbortController();
    request.current = controller;
    setLive({ status: 'reading', text: '', seen: [], blocks: [] });
    const store = useTutorStore.getState();
    try {
      const answer = await streamTutor(profile, history, language, {
        mode: chatMode,
        level: settings.level ?? 'standard',
        focus: settings.subject,
        lessonId: settings.lessonId,
        progress: learningSnapshot(profile.path),
        signal: controller.signal,
        onStatus: (status) => request.current === controller && setLive((l) => (l ? { ...l, status, seen: l.seen.includes(l.status) ? l.seen : [...l.seen, l.status] } : l)),
        onText: (text) => request.current === controller && setLive((l) => (l ? { ...l, status: 'writing', text, seen: l.seen.includes(l.status) ? l.seen : [...l.seen, l.status] } : l)),
        blocks: true,
        onPlan: (plan) => request.current === controller && setLive((l) => (l ? { ...l, plan } : l)),
        onBlocks: (blocks) => request.current === controller && setLive((l) => (l ? { ...l, blocks } : l)),
      });
      if (request.current !== controller) return; // The student left this chat while it was being answered.
      if (answer.stopped) {
        store.add(profile.path, answer.reply.trim() ? { role: 'assistant', text: answer.reply, stopped: true, ...lessonOf(answer) } : { role: 'assistant', text: t('tutor.stopped'), error: true });
        return;
      }
      track('tutor_answered', { path: profile.path, mode: chatMode, suggested: answer.followUps.length, streamed: true, blocks: answer.blocks?.length ?? 0 });
      store.add(profile.path, { role: 'assistant', text: answer.reply, followUps: answer.followUps, ...lessonOf(answer) });
      playSound('reply');
      store.consume();
    } catch (e) {
      if (request.current !== controller) return;
      const partial = e instanceof TutorStreamError ? e.partial.trim() : '';
      if (partial) store.add(profile.path, { role: 'assistant', text: partial, stopped: true, ...(e instanceof TutorStreamError ? lessonOf({ blocks: e.blocks }) : {}) });
      const offline = e instanceof TutorError && e.code === 'offline';
      playEvent('action.failed');
      store.add(profile.path, { role: 'assistant', text: offline ? 'offline' : e instanceof TutorError ? e.message : 'Something went wrong. Please try again.', error: true });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLive(null);
      }
    }
  };

  /** Stops the answer: the request is closed (the server stops too) and what had arrived is kept. */
  const stop = () => {
    if (!request.current) return;
    haptic.tap();
    request.current.abort();
  };

  /** Leaves the chat being shown: stops reading aloud and drops an answer still on its way, so it cannot land in another chat. */
  const leaveChat = () => {
    stopSpeaking();
    request.current?.abort();
    request.current = null;
    setLive(null);
    positions.current = {};
  };
  useEffect(() => () => request.current?.abort(), []);

  const send = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy || sending.current) return;
    if (left <= 0) {
      playEvent('content.locked');
      Alert.alert("You’ve reached today’s free tutoring limit", 'Your questions come back at midnight. Premium lets you ask Ollie as much as you need.', [
        { text: 'Come back later', style: 'cancel' },
        { text: 'Explore Premium', onPress: () => router.push('/premium') },
      ]);
      return;
    }
    sending.current = true;
    if (!(await ensureAiConsent())) {
      sending.current = false;
      return;
    }
    stopSpeaking();
    useTutorStore.getState().dropTrailingError(profile.path);
    useTutorStore.getState().add(profile.path, { role: 'user', text });
    playEvent('message.send');
    setInput('');
    track('tutor_asked', { path: profile.path, viaChip: override !== undefined });
    void ask().finally(() => {
      sending.current = false;
    });
  };

  // A question scanned on the scanner screen arrives here and is sent straight away.
  const pendingScan = useScanStore((st) => st.pending);
  useEffect(() => {
    if (!pendingScan) return;
    const id = setTimeout(() => {
      const fromLesson = useScanStore.getState().pendingLesson;
      useScanStore.getState().setPending(null);
      // A scanned question, or a topic Ollie was asked about from another screen, gets a chat of its own.
      if (threadOf(useTutorStore.getState(), profile.path).length) {
        leaveChat();
        useTutorStore.getState().newChat(profile.path);
      }
      // Opened from a lesson: the new chat remembers it, so Ollie reads that lesson's notes for every answer in it.
      if (fromLesson) useTutorStore.getState().setOptions(profile.path, { lessonId: fromLesson });
      void send(pendingScan);
    }, 0);
    return () => clearTimeout(id);
    // `send` is recreated on every render; only a newly scanned question should trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingScan]);

  const retry = () => {
    if (busy) return;
    useTutorStore.getState().dropTrailingError(profile.path);
    void ask();
  };

  /** "Edit question": the failed question goes back in the box, and out of the chat. */
  const editLast = () => {
    useTutorStore.getState().dropTrailingError(profile.path);
    const last = threadOf(useTutorStore.getState(), profile.path).at(-1);
    if (last?.role === 'user') {
      setInput(last.text);
      // The question is asked again from the box, so it should not stay in the chat twice.
      useTutorStore.setState((s) => {
        const c = activeChatOf(s, profile.path);
        if (!c) return s;
        return { chats: { ...s.chats, [profile.path]: (s.chats[profile.path] ?? []).map((x) => (x.id === c.id ? { ...x, messages: x.messages.slice(0, -1) } : x)) } };
      });
    }
  };

  // The chat being shown stays saved; a new one starts with the next question.
  const newChat = () => {
    if (!thread.length) return;
    haptic.select();
    leaveChat();
    useTutorStore.getState().newChat(profile.path);
  };

  const openChat = (id: string) => {
    if (id === activeChatId) return;
    leaveChat();
    useTutorStore.getState().openChat(profile.path, id);
    // Back at the end of the conversation once it is on screen. Long answers settle their height a moment after
    // they appear, so the scroll is repeated once the layout has settled.
    for (const wait of [120, 450]) setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), wait);
  };

  const deleteChat = (id: string) => {
    if (id === activeChatId) leaveChat();
    useTutorStore.getState().deleteChat(profile.path, id);
  };

  const chooseSubject = (subject: string | undefined, fresh: boolean) => {
    if (fresh) {
      leaveChat();
      useTutorStore.getState().newChat(profile.path);
    }
    useTutorStore.getState().setOptions(profile.path, { subject });
  };

  /** Starts the home's mission or a starter question, in the right subject. */
  const askFromHome = (prompt: string, subjectId?: string | null) => {
    if (subjectId !== undefined && subjectId !== options.subject) useTutorStore.getState().setOptions(profile.path, { subject: subjectId ?? undefined });
    void send(prompt);
  };

  const saveCard = async (id: string) => {
    const index = thread.findIndex((m) => m.id === id);
    const answer = thread[index];
    if (!answer) return;
    const question = [...thread.slice(0, index)].reverse().find((m) => m.role === 'user')?.text ?? '';
    // One card at a time: a second tap before the first finishes would make (and pay for) the same card twice.
    if (savingCard.current) return;
    savingCard.current = true;
    setSaving(id);
    try {
      const card = await makeCard(profile, question, answerAsText(answer.text, answer.blocks));
      useSavedCards.getState().add(profile.path, { ...card, subjectId: options.subject, subjectName, chatId: activeChatId ?? undefined });
      setSavedIds((s) => ({ ...s, [id]: true }));
      haptic.success();
      track('tutor_card_saved', { kind: card.kind });
    } catch (e) {
      Alert.alert("Couldn’t save the card", e instanceof TutorError ? e.message : 'Please try again.');
    } finally {
      savingCard.current = false;
      setSaving(null);
    }
  };

  /** What the blocks in one answer do: their state is kept with the message, quiz XP comes from a small daily allowance. */
  const blockHandlers = (messageId: string): BlockHandlers => ({
    onState: (blockId, patch) => useTutorStore.getState().setBlockState(profile.path, messageId, blockId, patch),
    onRight: () => {
      const xp = useTutorStore.getState().takeBlockXp(BLOCK_QUIZ_XP);
      if (xp) useUserStore.getState().grantXp(xp);
      track('tutor_block_quiz', { right: true, xp });
      return xp;
    },
    onSaveCards: (cards) => {
      const saved = useSavedCards.getState();
      for (const c of cards) saved.add(profile.path, { kind: 'question', front: c.front, back: c.back, subjectId: options.subject, subjectName, chatId: activeChatId ?? undefined });
      track('tutor_card_saved', { kind: 'question', from: 'block', count: cards.length });
    },
  });

  const onAnswer = (id: string, action: AnswerAction) => {
    const store = useTutorStore.getState();
    const message = thread.find((m) => m.id === id);
    switch (action) {
      case 'up':
        haptic.tap();
        store.rate(profile.path, id, message?.rating === 'up' ? undefined : 'up');
        if (message?.rating !== 'up') track('tutor_feedback', { rating: 'up' });
        return;
      case 'down':
        if (message?.rating === 'down') store.rate(profile.path, id, undefined);
        else setFeedbackFor(id);
        return;
      case 'again':
        if (busy) return;
        stopSpeaking();
        if (store.dropLastReply(profile.path)) void ask();
        return;
      case 'save':
        void saveCard(id);
        return;
      case 'continue':
        void send('Please carry on from where you stopped.');
        return;
      case 'restart':
        if (busy) return;
        if (store.dropLastReply(profile.path)) void ask();
        return;
    }
  };

  const canSend = input.trim().length > 0 && !busy && voice.state === 'idle';
  const recording = voice.state === 'recording';
  const transcribing = voice.state === 'transcribing';
  // The subject has its own chip right below, so the header only says which exam this is.
  const subtitle = thread.length > 0 ? `${subjectName ?? 'All subjects'} · ${mode === 'direct' ? 'Direct' : 'Guided'}` : pathInfo(profile.path).label;

  const conversation = (
    <Screen
      scrollRef={scrollRef}
      onScroll={onScroll}
      overlay={<JumpToLatest visible={farFromEnd && thread.length > 0} onPress={() => scrollRef.current?.scrollToEnd({ animated: true })} />}
      tabBar={false}
      headerPadding={8}
      header={
        <TutorHeader
          subtitle={subtitle}
          typing={false}
          onSubtitlePress={thread.length > 0 ? () => setSheet('subject') : undefined}
          subtitleLabel={`Subject: ${subjectName ?? 'all subjects'}. Teaching style: ${mode === 'direct' ? 'Direct' : 'Guided'}. Change`}
          hasHistory={!wide && chats.length > 0}
          canStartNew={thread.length > 0}
          showAvatar={thread.length > 0}
          onHistory={() => router.push('/tutor-history')}
          onNewChat={newChat}
        />
      }
      footerBlur
      footerBackground={glass(0.85)}
      footerShadow="0 -4px 16px rgba(25,25,48,0.06)"
      footerOffset={keyboard}
      footer={
        <View className="pt-2">
          {/* While a question is spoken in an ongoing chat, Ollie listens above the box (the home shows it when empty). */}
          {recording && thread.length > 0 ? (
            <Animated.View entering={FadeInUp.duration(200)} className="mb-1 flex-row items-center gap-2 px-space-md" accessibilityLiveRegion="polite">
              <AnimatedOllie move="listening" height={52} />
              <Text variant="label-lg" weight="800" className="text-on-surface">
                {t('tutor.listeningNow')}
              </Text>
            </Animated.View>
          ) : null}
          {transcribing ? (
            <View className="mb-1 flex-row items-center gap-2 px-space-md" accessibilityLiveRegion="polite">
              <Icon name="graphic_eq" size={18} color={colors.primary} />
              <Text variant="label-md" weight="800" className="text-primary">
                Turning your voice into text…
              </Text>
            </View>
          ) : null}
          {!premium && left <= 3 ? (
            <View className="mb-1.5 flex-row items-center justify-between px-space-md">
              <View className="min-w-0 shrink flex-row items-center gap-1.5 rounded-full bg-surface-container px-2.5 py-0.5">
                <Icon name="bolt" size={14} color={left === 0 ? colors.error : colors['secondary-container']} />
                <Text variant="label-sm" numberOfLines={1} className="shrink text-on-surface-variant">
                  {t('tutor.quota', { left, total: FREE_TUTOR_QUESTIONS_PER_DAY })}
                </Text>
              </View>
              <Pressable accessibilityRole="link" onPress={() => router.push('/premium')} className="pl-3">
                <Text variant="label-sm" weight="700" numberOfLines={1} className="text-primary">
                  {t('tutor.unlimited')}
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View className="px-space-md pb-2">
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, padding: 6, borderRadius: 28, borderWidth: 1.5, borderColor: recording ? colors.error : kp().line, backgroundColor: kp().card, boxShadow: `0 3px 0 0 ${recording ? colors.error : kp().line}` }}>
              {recording ? (
                <RecordingBar getLevel={voice.getLevel} onCancel={voice.cancel} onDone={voice.toggle} />
              ) : (
                <>
                  <Pressable accessibilityRole="button" accessibilityLabel="Scan a question" onPress={() => router.push('/scanner')} className="h-11 w-11 items-center justify-center rounded-full">
                    <ArtIcon name="scan-single" size={28} />
                  </Pressable>
                  <MicButton state={voice.state} onPress={voice.toggle} onCancel={voice.cancel} />
                  <TextInput
                    ref={inputRef}
                    maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                    value={input}
                    onChangeText={setInput}
                    multiline
                    placeholder={transcribing ? t('tutor.transcribing') : 'Ask Ollie anything about your studies…'}
                    placeholderTextColor={colors.outline}
                    className="min-w-0 flex-1 px-1 text-on-surface"
                    style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15, lineHeight: 20, maxHeight: 112, paddingTop: 10, paddingBottom: 10 }}
                    accessibilityLabel="Your question"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={busy ? t('tutor.stop') : t('tutor.send')}
                    accessibilityState={{ disabled: !busy && !canSend }}
                    disabled={!busy && !canSend}
                    onPress={busy ? stop : () => void send()}
                    className="h-11 w-11 items-center justify-center rounded-full"
                    style={{ backgroundColor: busy ? colors['on-surface'] : canSend ? '#7C4DFF' : kp().track, boxShadow: !busy && canSend ? '0 3px 0 0 #5b32c9' : undefined }}
                  >
                    <Icon name={busy ? 'stop' : 'send'} size={20} color={busy ? colors.surface : canSend ? '#ffffff' : colors.outline} fill />
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </View>
      }
    >
      <View
        className="gap-space-md px-space-md pt-space-sm"
        onLayout={(e: LayoutChangeEvent) => {
          containerY.current = e.nativeEvent.layout.y;
        }}
      >
        {/* Subject and teaching style: chips on the empty home; once a chat has started they sit in the header. */}
        {thread.length === 0 ? (
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Subject: ${subjectName ?? 'all subjects'}. Change`}
              onPress={() => setSheet('subject')}
              className="h-10 min-w-0 flex-1 flex-row items-center gap-1.5 rounded-full bg-surface-container px-3"
            >
              {options.subject && subjectArt(options.subject) ? <SubjectMark subjectId={options.subject} size={24} /> : <Icon name={(options.subject && getSubject(options.subject)?.icon) || 'apps'} size={18} color={colors['on-surface-variant']} />}
              <Text variant="label-md" weight="800" numberOfLines={1} className="flex-1 text-on-surface">
                {subjectName ?? 'All subjects'}
              </Text>
              <Icon name="expand_more" size={18} color={colors['on-surface-variant']} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Level: ${level === 'simpler' ? 'Simpler' : level === 'challenge' ? 'Challenge' : 'Normal'}. Change`}
              onPress={() => setSheet('mode')}
              className="h-10 flex-row items-center gap-1.5 rounded-full bg-surface-container px-3"
            >
              <Icon name="tune" size={18} color={colors['on-surface-variant']} />
              <Text variant="label-md" weight="800" className="text-on-surface">
                {level === 'simpler' ? 'Simpler' : level === 'challenge' ? 'Challenge' : 'Normal'}
              </Text>
              <Icon name="expand_more" size={18} color={colors['on-surface-variant']} />
            </Pressable>
          </View>
        ) : null}

        {thread.length === 0 ? (
          <TutorHome
            profile={profile}
            chats={chats}
            subject={options.subject}
            mode={mode}
            listening={recording}
            onMode={(next) => useTutorStore.getState().setOptions(profile.path, { mode: next })}
            onAsk={askFromHome}
            onPrefill={(text) => {
              setInput(text);
              inputRef.current?.focus();
            }}
            onOpenChat={openChat}
          />
        ) : null}

        {thread.map((m, i) =>
          m.role === 'user' ? (
            <Animated.View
              key={m.id}
              entering={FadeInDown.duration(260)}
              className="items-end self-end"
              style={{ maxWidth: '85%' }}
              onLayout={(e: LayoutChangeEvent) => {
                positions.current[m.id] = e.nativeEvent.layout.y;
              }}
            >
              <View style={{ backgroundColor: '#3d5afe', padding: 14, borderRadius: BUBBLE_RADIUS + 2, borderBottomRightRadius: 6 }}>
                <UserText text={m.text} />
              </View>
            </Animated.View>
          ) : (
            <Animated.View
              key={m.id}
              entering={FadeInUp.springify().damping(16)}
              className={m.error || m.blocks?.length ? 'self-stretch' : 'self-start'}
              style={{ maxWidth: '96%' }}
              onLayout={(e: LayoutChangeEvent) => {
                positions.current[m.id] = e.nativeEvent.layout.y;
              }}
            >
              {m.error ? (
                <Problem text={m.text} offline={m.text === 'offline'} latest={i === thread.length - 1 && !busy} onRetry={retry} onEdit={editLast} />
              ) : (
                <AnswerCard
                  message={m}
                  latest={m.id === lastAssistantId && i === thread.length - 1 && !busy}
                  saving={saving === m.id}
                  saved={!!savedIds[m.id]}
                  onAction={(action) => onAnswer(m.id, action)}
                  onAsk={(prompt) => void send(prompt)}
                  handlers={m.blocks?.length ? blockHandlers(m.id) : undefined}
                />
              )}
            </Animated.View>
          ),
        )}

        {live ? <Streaming status={live.status} seen={live.seen} text={live.text} blocks={live.blocks} plan={live.plan} /> : null}
      </View>
    </Screen>
  );

  return (
    <View className="flex-1 flex-row bg-surface">
      {wide ? (
        <View className="border-r border-surface-container-high bg-surface-container-low px-4 pt-12" style={{ width: 340 }}>
          <View className="mb-3 flex-row items-center gap-2">
            <Text variant="headline-sm" weight="900" className="flex-1 text-on-surface" accessibilityRole="header">
              Your chats
            </Text>
            {chats.length > 0 ? (
              <TactileButton
                label="New chat"
                leadingIcon="add"
                size="sm"
                onPress={() => {
                  leaveChat();
                  useTutorStore.getState().newChat(profile.path);
                }}
              />
            ) : null}
          </View>
          <ChatList
            chats={chats}
            activeId={activeChatId}
            onOpen={openChat}
            onNew={() => {
              leaveChat();
              useTutorStore.getState().newChat(profile.path);
            }}
            onRename={(id, title) => useTutorStore.getState().renameChat(profile.path, id, title)}
            onDelete={deleteChat}
          />
        </View>
      ) : null}
      <View className="flex-1">{conversation}</View>

      <SubjectSheet
        visible={sheet === 'subject'}
        subjects={profile.subjects}
        current={options.subject}
        chatHasAnswers={thread.some((m) => m.role === 'assistant' && !m.error)}
        onClose={() => setSheet(null)}
        onChoose={chooseSubject}
        styleLabel={`${mode === 'direct' ? 'Direct' : 'Guided'}${level === 'simpler' ? ' · Simpler' : level === 'challenge' ? ' · Challenge' : ''}`}
        onStyle={() => setSheet('mode')}
      />
      <ModeSheet visible={sheet === 'mode'} mode={mode} level={level} onClose={() => setSheet(null)} onChange={(next) => useTutorStore.getState().setOptions(profile.path, next)} />
      <FeedbackSheet
        visible={feedbackFor !== null}
        onClose={() => setFeedbackFor(null)}
        onSend={(reason, simpler) => {
          if (feedbackFor) useTutorStore.getState().rate(profile.path, feedbackFor, 'down', reason);
          track('tutor_feedback', { rating: 'down', reason: reason ?? 'none' });
          setFeedbackFor(null);
          if (simpler) void send('That was not quite right for me. Explain it again more simply, with an everyday example.');
        }}
      />
    </View>
  );
}

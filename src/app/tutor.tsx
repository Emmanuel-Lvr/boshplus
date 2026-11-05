import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, TextInput, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';

import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { ChatHistorySheet } from '@/components/tutor/ChatHistorySheet';
import { JumpToLatest } from '@/components/tutor/JumpToLatest';
import { MicButton } from '@/components/tutor/MicButton';
import { ReplyBubble } from '@/components/tutor/ReplyBubble';
import { StarterGrid } from '@/components/tutor/StarterGrid';
import { TutorHeader } from '@/components/tutor/TutorHeader';
import { TypingDots } from '@/components/tutor/TypingDots';
import { RecordingBar } from '@/components/tutor/RecordingBar';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { tutorChipsFor, tutorSubtitle } from '@/data/tutor';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useVoiceInput } from '@/hooks/use-voice-input';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { stopSpeaking } from '@/lib/speech';
import { askTutor, TutorError } from '@/lib/tutor';
import { useAcademicProfile } from '@/store/academic';
import { useScanStore } from '@/store/scan';
import { useSettingsStore } from '@/store/settings';
import { FREE_TUTOR_QUESTIONS_PER_DAY, questionsLeft, threadOf, useTutorStore, type Chat } from '@/store/tutor';
import { usePremium } from '@/premium/store';
import { colors, FONT_SCALE_CAP, glass, shadowSm } from '@/theme';
import { useStudyTimer } from '@/lib/useStudyTimer';

const BUBBLE_RADIUS = 16;
const NO_CHATS: Chat[] = [];

function OllieAvatar() {
  return (
    <View className="mt-1 h-8 w-8 overflow-hidden rounded-full bg-surface-container-high" style={{ boxShadow: shadowSm }}>
      <Image source={images.tutorAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

/** The student's own message; a long one (a scanned question, a set of mistakes) collapses to a few lines. */
function UserText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const long = text.length > 320;
  return (
    <View className="gap-1.5">
      <Text variant="body-md" className="text-on-primary" numberOfLines={long && !open ? 6 : undefined}>
        {text}
      </Text>
      {long ? (
        <Pressable accessibilityRole="button" onPress={() => setOpen((v) => !v)} hitSlop={8}>
          <Text variant="label-md" weight="800" className="text-on-primary" style={{ opacity: 0.85 }}>
            {open ? t('tutor.showLess') : t('tutor.showMore')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function TutorScreen() {
  // Time spent here counts towards the student's study time.
  useStudyTimer();
  const router = useRouter();
  const keyboard = useKeyboardHeight();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const mode = useSettingsStore((st) => st.tutorMode);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  /** The id of an answer that has just arrived, so it is revealed progressively once. */
  const [freshId, setFreshId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Shown while the student is scrolled well away from the newest message.
  const [farFromEnd, setFarFromEnd] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyOpenedAt, setHistoryOpenedAt] = useState(0);
  const openHistory = () => {
    setHistoryOpenedAt(Date.now());
    setHistoryOpen(true);
  };
  const containerY = useRef(0);
  /** Counts the questions sent to the tutor; stopping one moves it on, so a late answer to it is dropped. */
  const run = useRef(0);
  const positions = useRef<Record<string, number>>({});
  // Dictation: the spoken question lands in the input box so the student can check it before sending.
  const voice = useVoiceInput((text) => setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)));

  // The tutor always speaks to the student's own academic path and subjects (see buildTutorContext).
  const profile = useAcademicProfile();
  const starters = tutorChipsFor(profile, language);
  // Used only when Professor Ollie did not suggest anything for an answer (an older chat, or a reply without suggestions).
  const genericFollowUps = [
    { label: t('tutor.fu.simpler'), prompt: t('tutor.fu.simplerPrompt') },
    { label: t('tutor.fu.example'), prompt: t('tutor.fu.examplePrompt') },
    { label: t('tutor.fu.quiz'), prompt: t('tutor.fu.quizPrompt') },
  ];

  // One conversation per academic path, kept on the device.
  const thread = useTutorStore((st) => threadOf(st, profile.path));
  const chats = useTutorStore((st) => st.chats[profile.path]) ?? NO_CHATS;
  const activeChatId = useTutorStore((st) => st.activeChat[profile.path]);
  const usage = useTutorStore((st) => st.usage);
  const premium = usePremium();
  const left = questionsLeft(usage, premium);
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
      if (busy || !last || last.role !== 'assistant' || last.error || !scrollToAnswerStart(last.id)) scrollRef.current?.scrollToEnd({ animated: true });
    }, 90);
    return () => clearTimeout(id);
    // Only when a message arrives or the typing state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, busy]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const far = contentSize.height - (contentOffset.y + layoutMeasurement.height) > 360;
    setFarFromEnd((was) => (was === far ? was : far));
  };

  /** Sends the conversation so far (ending with the student's question) and adds Professor Ollie's reply or a friendly error. */
  const ask = async () => {
    const myRun = ++run.current;
    const history = threadOf(useTutorStore.getState(), profile.path);
    setBusy(true);
    try {
      const { reply, followUps } = await askTutor(profile, history, language, { mode });
      if (myRun !== run.current) return; // The student stopped it while it was being answered.
      track('tutor_answered', { path: profile.path, mode, suggested: followUps.length });
      const message = useTutorStore.getState().add(profile.path, { role: 'assistant', text: reply, followUps });
      playSound('reply');
      setFreshId(message.id);
      useTutorStore.getState().consume();
    } catch (e) {
      if (myRun !== run.current) return;
      const text = e instanceof TutorError ? e.message : 'Something went wrong. Please try again.';
      useTutorStore.getState().add(profile.path, { role: 'assistant', text, error: true });
    } finally {
      if (myRun === run.current) setBusy(false);
    }
  };

  /** Stops waiting for an answer: the question stays, with a note and a Try again button. */
  const stop = () => {
    if (!busy) return;
    run.current += 1;
    setBusy(false);
    haptic.tap();
    useTutorStore.getState().add(profile.path, { role: 'assistant', text: t('tutor.stopped'), error: true });
  };

  /** Leaves the chat being shown: stops reading aloud and drops an answer that is still on its way, so it cannot land in another chat. */
  const leaveChat = () => {
    stopSpeaking();
    run.current += 1;
    setBusy(false);
    setFreshId(null);
    positions.current = {};
  };

  const send = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy) return;
    if (left <= 0) {
      Alert.alert(t('tutor.limitTitle'), t('tutor.limitBody'), [
        { text: t('tutor.notNow'), style: 'cancel' },
        { text: t('tutor.seePremium'), onPress: () => router.push('/premium') },
      ]);
      return;
    }
    if (!(await ensureAiConsent())) return;
    stopSpeaking();
    useTutorStore.getState().dropTrailingError(profile.path);
    useTutorStore.getState().add(profile.path, { role: 'user', text });
    setInput('');
    track('tutor_asked', { path: profile.path, viaChip: override !== undefined });
    void ask();
  };

  // A question scanned on the scanner screen arrives here and is sent straight away.
  const pendingScan = useScanStore((st) => st.pending);
  useEffect(() => {
    if (!pendingScan) return;
    const id = setTimeout(() => {
      useScanStore.getState().setPending(null);
      // A scanned question, or a topic Ollie was asked about from another screen, gets a chat of its own.
      if (threadOf(useTutorStore.getState(), profile.path).length) {
        leaveChat();
        useTutorStore.getState().newChat(profile.path);
      }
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

  // The chat being shown stays saved; a new one starts with the next question.
  const newChat = () => {
    if (!thread.length) return;
    haptic.select();
    leaveChat();
    useTutorStore.getState().newChat(profile.path);
  };

  const openChat = (id: string) => {
    setHistoryOpen(false);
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

  const canSend = input.trim().length > 0 && !busy && voice.state === 'idle';
  const recording = voice.state === 'recording';
  const transcribing = voice.state === 'transcribing';

  return (
    <Screen
      scrollRef={scrollRef}
      onScroll={onScroll}
      overlay={<JumpToLatest visible={farFromEnd} onPress={() => scrollRef.current?.scrollToEnd({ animated: true })} />}
      tabBar={false}
      headerPadding={8}
      header={
        <TutorHeader
          subtitle={tutorSubtitle(profile, language)}
          typing={busy}
          hasHistory={chats.length > 0}
          canStartNew={thread.length > 0}
          onHistory={openHistory}
          onNewChat={newChat}
        />
      }
      footerBlur
      footerBackground={glass(0.85)}
      footerShadow="0 -4px 16px rgba(25,25,48,0.06)"
      footerOffset={keyboard}
      footer={
        <View className="pt-2">
          {/* While a question is spoken in an ongoing chat, Ollie listens above the box (the welcome shows it when empty). */}
          {recording && thread.length > 0 ? (
            <Animated.View entering={FadeInUp.duration(200)} className="mb-1 flex-row items-center gap-2 px-space-md" accessibilityLiveRegion="polite">
              <AnimatedOllie move="listening" height={52} />
              <Text variant="label-lg" weight="800" className="text-on-surface">
                {t('tutor.listeningNow')}
              </Text>
            </Animated.View>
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
            <View
              className="flex-row items-end gap-1 rounded-3xl bg-surface-container-lowest p-1.5"
              style={{ boxShadow: `0 3px 0 0 ${recording ? colors.error : colors['outline-variant']}` }}
            >
              {recording ? (
                <RecordingBar getLevel={voice.getLevel} onCancel={voice.cancel} onDone={voice.toggle} />
              ) : (
                <>
                  <Pressable accessibilityRole="button" accessibilityLabel="Scan question" onPress={() => router.push('/scanner')} className="h-10 w-10 items-center justify-center rounded-full">
                    <Icon name="document_scanner" size={20} color={colors['on-surface-variant']} />
                  </Pressable>
                  <MicButton state={voice.state} onPress={voice.toggle} onCancel={voice.cancel} />
                  <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                    value={input}
                    onChangeText={setInput}
                    multiline
                    placeholder={transcribing ? t('tutor.transcribing') : t('tutor.placeholder')}
                    placeholderTextColor={colors.outline}
                    className="min-w-0 flex-1 px-1 text-on-surface"
                    style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15, lineHeight: 20, maxHeight: 112, paddingTop: 10, paddingBottom: 10 }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={busy ? t('tutor.stop') : t('tutor.send')}
                    accessibilityState={{ disabled: !busy && !canSend }}
                    disabled={!busy && !canSend}
                    onPress={busy ? stop : () => void send()}
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{ backgroundColor: busy || canSend ? colors['primary-container'] : colors['surface-container-high'], boxShadow: busy || canSend ? `0 3px 0 0 ${colors.primary}` : undefined }}
                  >
                    <Icon name={busy ? 'stop' : 'arrow_upward'} size={20} color={busy || canSend ? colors['on-primary'] : colors.outline} />
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </View>
      }
    >
      <View
        className="gap-space-md px-space-md pt-space-md"
        onLayout={(e: LayoutChangeEvent) => {
          containerY.current = e.nativeEvent.layout.y;
        }}
      >
        {thread.length === 0 ? (
          <>
            {/* Professor Ollie pops in as the screen slides up, then keeps floating gently. */}
            <View className="items-center gap-1 pt-space-sm">
              <Animated.View entering={ZoomIn.springify().damping(12).stiffness(140).delay(120)}>
                {/* Waving hello; listening while a question is spoken. */}
                <AnimatedOllie move={recording ? 'listening' : 'wave'} height={130} accessibilityLabel={recording ? undefined : 'Professor Ollie, your AI tutor'} />
              </Animated.View>
              <Animated.View entering={FadeIn.delay(260).duration(300)}>
                <Text variant="headline-sm" className="px-space-md text-center">
                  {t('tutor.welcome')}
                </Text>
              </Animated.View>
            </View>

            <StarterGrid starters={starters} onPick={(prompt) => void send(prompt)} />
          </>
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
              <View className="bg-primary-container p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopRightRadius: 4, boxShadow: `0 3px 0 0 ${colors.primary}` }}>
                <UserText text={m.text} />
              </View>
            </Animated.View>
          ) : (
            <Animated.View
              key={m.id}
              entering={FadeInUp.springify().damping(16)}
              className="flex-row items-start gap-space-xs self-start"
              style={{ maxWidth: '96%' }}
              onLayout={(e: LayoutChangeEvent) => {
                positions.current[m.id] = e.nativeEvent.layout.y;
              }}
            >
              <OllieAvatar />
              {m.error ? (
                <View className="min-w-0 shrink gap-1.5">
                  <View className="bg-surface-container-lowest p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: `0 3px 0 0 ${colors['error-container']}` }}>
                    <Text variant="body-md" className="text-on-surface-variant">
                      {m.text}
                    </Text>
                  </View>
                  {i === thread.length - 1 ? (
                    <Pressable accessibilityRole="button" onPress={retry} className="self-start rounded-full bg-surface-container px-3 py-1.5">
                      <Text variant="label-md" weight="800" className="text-primary">
                        {t('tutor.retry')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <ReplyBubble
                  text={m.text}
                  fresh={m.id === freshId}
                  followUps={m.id === lastAssistantId && !busy ? (m.followUps?.length ? m.followUps.map((q) => ({ label: q, prompt: q })) : genericFollowUps) : undefined}
                  onFollowUp={(prompt) => void send(prompt)}
                  onProgress={m.id === freshId ? () => scrollToAnswerStart(m.id) : undefined}
                />
              )}
            </Animated.View>
          ),
        )}

        {busy ? (
          <Animated.View entering={FadeIn.duration(200)} className="flex-row items-end gap-space-xs self-start">
            <AnimatedOllie move="answering" height={56} />
            <View className="mb-1 bg-surface-container-lowest px-space-md py-2.5" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: shadowSm }}>
              <TypingDots />
            </View>
          </Animated.View>
        ) : null}

        <ChatHistorySheet
          visible={historyOpen}
          chats={chats}
          activeId={activeChatId}
          now={historyOpenedAt}
          onClose={() => setHistoryOpen(false)}
          onOpen={openChat}
          onRename={(id, title) => useTutorStore.getState().renameChat(profile.path, id, title)}
          onDelete={deleteChat}
        />
      </View>
    </Screen>
  );
}

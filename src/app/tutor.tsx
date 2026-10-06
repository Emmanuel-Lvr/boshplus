import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';

import { getSubject, pathInfo } from '@/academic';
import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { ReplyBubble } from '@/components/tutor/ReplyBubble';
import { StarterGrid } from '@/components/tutor/StarterGrid';
import { TutorStrip } from '@/components/tutor/TutorStrip';
import { TypingDots } from '@/components/tutor/TypingDots';
import { Icon } from '@/components/ui/Icon';
import { Pulse, Float } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { tutorChipsFor, tutorFocusLine } from '@/data/tutor';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useVoiceInput } from '@/hooks/use-voice-input';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { ensureAiConsent } from '@/lib/consent';
import { stopSpeaking } from '@/lib/speech';
import { askTutor, TutorError } from '@/lib/tutor';
import { useAcademicProfile } from '@/store/academic';
import { useScanStore } from '@/store/scan';
import { useSettingsStore } from '@/store/settings';
import { FREE_TUTOR_QUESTIONS_PER_DAY, questionsLeft, useTutorStore } from '@/store/tutor';
import { useUserStore } from '@/store/user';
import { colors, glass, shadowSm } from '@/theme';

const BUBBLE_RADIUS = 16;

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

const timeOf = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function TutorScreen() {
  const router = useRouter();
  const keyboard = useKeyboardHeight();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const mode = useSettingsStore((st) => st.tutorMode);
  const setMode = useSettingsStore((st) => st.setTutorMode);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  /** The id of an answer that has just arrived, so it is revealed progressively once. */
  const [freshId, setFreshId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const containerY = useRef(0);
  const positions = useRef<Record<string, number>>({});
  // Dictation: the spoken question lands in the input box so the student can check it before sending.
  const voice = useVoiceInput((text) => setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)));

  // The tutor always speaks to the student's own academic path and subjects (see buildTutorContext).
  const profile = useAcademicProfile();
  const level = pathInfo(profile.path);
  const subjects = useMemo(
    () => profile.subjects.flatMap((id) => {
      const s = getSubject(id);
      return s ? [{ id, label: s.name }] : [];
    }),
    [profile.subjects],
  );
  const focusName = focus ? getSubject(focus)?.name : undefined;
  const starters = tutorChipsFor(profile, language, focusName);
  const followUps = [
    { label: t('tutor.fu.simpler'), prompt: t('tutor.fu.simplerPrompt') },
    { label: t('tutor.fu.example'), prompt: t('tutor.fu.examplePrompt') },
    { label: t('tutor.fu.quiz'), prompt: t('tutor.fu.quizPrompt') },
  ];

  // One conversation per academic path, kept on the device.
  const thread = useTutorStore((st) => st.threads[profile.path]) ?? [];
  const usage = useTutorStore((st) => st.usage);
  const premium = useUserStore((st) => st.premium);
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

  /** Sends the conversation so far (ending with the student's question) and adds Professor Ollie's reply or a friendly error. */
  const ask = async () => {
    const history = useTutorStore.getState().threads[profile.path] ?? [];
    setBusy(true);
    try {
      const reply = await askTutor(profile, history, language, { mode, focus: focus ?? undefined });
      track('tutor_answered', { path: profile.path, mode });
      const message = useTutorStore.getState().add(profile.path, { role: 'assistant', text: reply });
      setFreshId(message.id);
      useTutorStore.getState().consume();
    } catch (e) {
      const text = e instanceof TutorError ? e.message : 'Something went wrong. Please try again.';
      useTutorStore.getState().add(profile.path, { role: 'assistant', text, error: true });
    } finally {
      setBusy(false);
    }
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

  const newChat = () =>
    Alert.alert(t('tutor.newChatTitle'), t('tutor.newChatBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('tutor.newChatYes'),
        style: 'destructive',
        onPress: () => {
          stopSpeaking();
          useTutorStore.getState().clear(profile.path);
          setFreshId(null);
          positions.current = {};
        },
      },
    ]);

  const canSend = input.trim().length > 0 && !busy && voice.state === 'idle';
  const recording = voice.state === 'recording';
  const transcribing = voice.state === 'transcribing';

  return (
    <Screen
      scrollRef={scrollRef}
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title={t('tutor.title')} />}
      belowHeader={
        <TutorStrip subjects={subjects} focus={focus} onFocus={setFocus} mode={mode} onMode={setMode} onNewChat={newChat} canClear={thread.length > 0} />
      }
      footerBlur
      footerBackground={glass(0.85)}
      footerShadow="0 -4px 16px rgba(25,25,48,0.06)"
      footerOffset={keyboard}
      footer={
        <View className="pt-2">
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
              <Pressable accessibilityRole="button" accessibilityLabel="Scan question" onPress={() => router.push('/scanner')} className="h-10 w-10 items-center justify-center rounded-full">
                <Icon name="document_scanner" size={20} color={colors['on-surface-variant']} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={recording ? 'Stop recording' : 'Dictate voice note'}
                accessibilityState={{ busy: transcribing }}
                disabled={transcribing}
                onPress={voice.toggle}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={recording ? { backgroundColor: colors.error } : undefined}
              >
                {transcribing ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : recording ? (
                  <Pulse>
                    <Icon name="stop" size={20} color={colors['on-error']} />
                  </Pulse>
                ) : (
                  <Icon name="mic" size={20} color={colors['on-surface-variant']} />
                )}
              </Pressable>
              <TextInput
                value={input}
                onChangeText={setInput}
                multiline
                placeholder={recording ? t('tutor.listening') : transcribing ? t('tutor.transcribing') : t('tutor.placeholder')}
                placeholderTextColor={colors.outline}
                className="min-w-0 flex-1 px-1 text-on-surface"
                style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15, lineHeight: 20, maxHeight: 112, paddingTop: 10, paddingBottom: 10 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tutor.send')}
                accessibilityState={{ disabled: !canSend }}
                disabled={!canSend}
                onPress={() => void send()}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: canSend ? colors['primary-container'] : colors['surface-container-high'], boxShadow: canSend ? `0 3px 0 0 ${colors.primary}` : undefined }}
              >
                <Icon name="arrow_upward" size={20} color={canSend ? colors['on-primary'] : colors.outline} />
              </Pressable>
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
            <View className="items-center">
              <Animated.View entering={ZoomIn.springify().damping(12).stiffness(140).delay(120)}>
                <Float amplitude={5} tilt={1.5} duration={3000}>
                  <Image source={images.tutor} contentFit="contain" style={{ width: 104, height: 125 }} accessibilityLabel="Professor Ollie, your AI tutor" />
                </Float>
              </Animated.View>
              <Animated.View entering={FadeIn.delay(260).duration(300)} className="mt-1 flex-row items-center gap-1.5 self-center rounded-2xl bg-surface-container px-3 py-1.5" style={{ maxWidth: '100%' }}>
                <Icon name={level.icon} size={14} color={colors.primary} />
                <Text variant="label-sm" weight="700" className="text-center text-on-surface-variant" style={{ flexShrink: 1 }}>
                  {tutorFocusLine(profile, language)}
                </Text>
              </Animated.View>
            </View>

            <Animated.View entering={FadeInUp.delay(300).springify().damping(16)} className="flex-row items-start gap-space-xs self-start" style={{ maxWidth: '92%' }}>
              <OllieAvatar />
              <View className="shrink bg-surface-container-lowest p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: shadowSm }}>
                <Text variant="body-md" weight="700">
                  {t('tutor.welcome')}
                </Text>
              </View>
            </Animated.View>

            <StarterGrid starters={starters} onPick={(prompt) => void send(prompt)} />
          </>
        ) : null}

        {thread.map((m, i) =>
          m.role === 'user' ? (
            <Animated.View
              key={m.id}
              entering={FadeInDown.duration(260)}
              className="items-end gap-1 self-end"
              style={{ maxWidth: '85%' }}
              onLayout={(e: LayoutChangeEvent) => {
                positions.current[m.id] = e.nativeEvent.layout.y;
              }}
            >
              <View className="bg-primary-container p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopRightRadius: 4, boxShadow: `0 3px 0 0 ${colors.primary}` }}>
                <UserText text={m.text} />
              </View>
              <Text variant="label-sm" weight="500" className="px-1 text-outline">
                {timeOf(m.at)}
              </Text>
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
                  rating={m.rating}
                  onRate={(r) => useTutorStore.getState().rate(profile.path, m.id, r)}
                  followUps={m.id === lastAssistantId && !busy ? followUps : undefined}
                  onFollowUp={(prompt) => void send(prompt)}
                  onProgress={m.id === freshId ? () => scrollToAnswerStart(m.id) : undefined}
                />
              )}
            </Animated.View>
          ),
        )}

        {busy ? (
          <Animated.View entering={FadeIn.duration(200)} className="flex-row items-start gap-space-xs self-start">
            <OllieAvatar />
            <View className="bg-surface-container-lowest px-space-md py-2.5" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: shadowSm }}>
              <TypingDots />
            </View>
          </Animated.View>
        ) : null}
      </View>
    </Screen>
  );
}

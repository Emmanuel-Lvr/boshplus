import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, TextInput, useWindowDimensions, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp } from 'react-native-reanimated';

import { getSubject } from '@/academic/subjects';
import { pathInfo } from '@/academic/types';
import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { AnswerCard, type AnswerAction } from '@/components/tutor/AnswerCard';
import { Dots, OllieRow } from '@/components/tutor/OllieRow';
import { TutorButton } from '@/components/tutor/TutorButtons';
import { LessonBody, LessonMap, planTargets, planTicks, type BlockHandlers, type LessonLevel } from '@/components/tutor/blocks/LessonBlocks';
import { ChatList } from '@/components/tutor/ChatList';
import { JumpToLatest } from '@/components/tutor/JumpToLatest';
import { MicButton } from '@/components/tutor/MicButton';
import { RecordingBar } from '@/components/tutor/RecordingBar';
import { ContextChips, LimitCard, NEXT_CHIPS, PartShimmer, QuotePin, START_CHIPS, type ContextChip } from '@/components/tutor/TutorBits';
import { TutorHeader, type TutorMood } from '@/components/tutor/TutorHeader';
import { TutorHome } from '@/components/tutor/TutorHome';
import { quiet } from '@/components/tutor/quiet';
import { FeedbackSheet, SubjectSheet } from '@/components/tutor/TutorSheets';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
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
import { useOnline } from '@/lessons/online';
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
import { colors, FONT_SCALE_CAP } from '@/theme';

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
      <Text variant="body-md" style={{ color: quiet().text }} numberOfLines={long && !open ? 6 : undefined}>
        {text}
      </Text>
      {long ? (
        <Pressable accessibilityRole="button" onPress={() => setOpen((v) => !v)} hitSlop={8}>
          <Text variant="label-md" weight="800" style={{ color: quiet().sub }}>
            {open ? t('tutor.showLess') : t('tutor.showMore')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A request that did not finish: what went wrong, in words, and what the student can do. */
function Problem({ text, offline, latest, waiting, kept, onRetry, onEdit }: { text: string; offline: boolean; latest: boolean; waiting: boolean; kept: boolean; onRetry: () => void; onEdit: () => void }) {
  const q = quiet();
  return (
    <View accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 20, borderRadius: 22, borderWidth: 1.5, borderColor: q.line, backgroundColor: q.page }}>
      <Image source={offline ? images.offline : images.oops} contentFit="contain" style={{ width: 96, height: 96 }} accessibilityIgnoresInvertColors />
      <View className="items-center gap-1">
        <Text variant="headline-sm" weight="900" className="text-center" style={{ color: q.text }}>
          {offline ? "You’re offline" : "Ollie couldn’t finish that"}
        </Text>
        <Text variant="body-sm" className="text-center" style={{ color: q.sub }}>
          {offline
            ? waiting
              ? 'I’ll send your question when you’re back. Past lessons, diagrams and quizzes still open.'
              : 'Check your connection and try again. Your question is kept.'
            : `${text || 'Something went wrong while I was writing.'}${kept ? ' What I’d built so far is still here.' : ' Your question is kept.'}`}
        </Text>
      </View>
      {offline && waiting && latest ? (
        <View className="flex-row items-center gap-2 rounded-full px-3 py-1.5" style={{ backgroundColor: q.accentSoft }} accessibilityLiveRegion="polite">
          <Icon name="schedule_send" size={16} color={q.accent} />
          <Text variant="label-md" weight="800" style={{ color: q.accentInk }}>
            1 question waiting to send
          </Text>
        </View>
      ) : null}
      {latest ? (
        <View className="flex-row gap-2 self-stretch">
          <TutorButton main flex label="Try again" icon="refresh" onPress={onRetry} />
          <TutorButton flex label="Edit question" icon="edit" onPress={onEdit} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * What Ollie is really doing, as the stages he has been through: each one is an event the server sends (the syllabus one
 * only when his instructions carry it; "Planning the lesson" is ticked when the lesson's plan arrives). Never a timer.
 */
function Stages({ status, seen, planned, exam }: { status: TutorStatus; seen: TutorStatus[]; planned: boolean; exam: string }) {
  const q = quiet();
  const name: Record<string, string> = { reading: 'Reading your question', syllabus: `Checking your ${exam} syllabus`, planning: 'Planning your lesson', writing: planned ? 'Building your lesson' : 'Writing it for you' };
  const ids: string[] = ['reading', ...(status === 'syllabus' || seen.includes('syllabus') ? ['syllabus'] : []), ...(planned ? ['planning'] : []), 'writing'];
  const stateOf = (id: string): 'done' | 'now' | 'next' => {
    if (id === 'planning') return 'done';
    if (id === status) return 'now';
    return seen.includes(id as TutorStatus) ? 'done' : 'next';
  };
  return (
    <View className="flex-row items-end gap-3.5" accessibilityLiveRegion="polite" accessibilityLabel={STATUS_LABEL[status]}>
      <AnimatedOllie move="thinking" height={104} />
      <View className="min-w-0 flex-1 gap-2.5 pb-1.5">
        {ids.map((id) => {
          const st = stateOf(id);
          return (
            <View key={id} className="flex-row items-center gap-2.5" style={{ opacity: st === 'next' ? 0.55 : 1 }}>
              <ArtIcon name={STAGE_ART[id]} size={28} style={st === 'next' ? { opacity: 0.6 } : undefined} />
              <Text variant="body-sm" weight={st === 'now' ? '800' : '600'} numberOfLines={2} className="min-w-0 flex-1" style={{ color: st === 'now' ? q.accentInk : st === 'done' ? q.sub : q.mute }}>
                {name[id]}
              </Text>
              {st === 'done' ? <Icon name="check" size={18} color={q.good} /> : st === 'now' ? <Dots /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const STAGE_ART: Record<string, ArtName> = { reading: 'stage-starting', syllabus: 'icon-syllabus', planning: 'stage-preparing', writing: 'stage-completed' };

/** The lesson parts of an answer, to keep with the message (nothing when it has none). */
const lessonOf = (a: { blocks?: TutorBlock[]; plan?: PlanItem[] }) => (a.blocks?.length ? { blocks: a.blocks, ...(a.plan ? { plan: a.plan } : {}) } : {});

/** The next part of the lesson that has not arrived yet (a drawn one: explanations are the text as it types in). */
const nextPart = (plan: PlanItem[] | undefined, blocks: number): PlanItem | undefined => {
  if (!plan) return undefined;
  const ticks = planTicks(plan, blocks, false);
  const i = ticks.findIndex((d, k) => !d && plan[k].kind !== 'text');
  return i >= 0 ? plan[i] : undefined;
};

/**
 * The answer on its way: the stages he is really in, the lesson map ticking off, then the text as it is written with
 * a caret, and a shimmer where the next drawn part will appear.
 */
function Streaming({
  status,
  seen,
  text,
  blocks,
  plan,
  exam,
  level,
  rebuilding,
  onMapLayout,
  onJumper,
}: {
  status: TutorStatus;
  seen: TutorStatus[];
  text: string;
  blocks: TutorBlock[];
  plan?: PlanItem[];
  exam: string;
  level: LessonLevel;
  rebuilding: boolean;
  onMapLayout: (y: number, height: number) => void;
  onJumper: (jump: (i: number) => number | undefined) => void;
}) {
  const bodyY = useRef(0);
  const parts = useRef<Record<number, number>>({});
  const next = nextPart(plan, blocks.length);
  // The pinned copy of the map jumps through this: plan line → where its part sits in this view.
  useEffect(() => {
    onJumper((i) => {
      const part = plan ? planTargets(plan, text, blocks)[i] : -1;
      const y = part >= 0 ? parts.current[part] : undefined;
      return y === undefined ? undefined : bodyY.current + y;
    });
  });
  return (
    <Animated.View entering={FadeIn.duration(200)} className={`min-w-0 shrink gap-2.5 ${blocks.length || plan || !text ? 'self-stretch' : 'self-start'}`} style={{ maxWidth: '96%' }}>
      {text || blocks.length ? <OllieRow status={plan ? 'Building your lesson' : 'Writing'} /> : <Stages status={status} seen={seen} planned={!!plan} exam={exam} />}
      {plan ? (
        <View onLayout={(e: LayoutChangeEvent) => onMapLayout(e.nativeEvent.layout.y, e.nativeEvent.layout.height)}>
          <LessonMap plan={plan} blocks={blocks.length} final={false} level={level} rebuilding={rebuilding} />
        </View>
      ) : null}
      {text ? (
        <Animated.View
          entering={FadeIn.duration(200)}
          onLayout={(e: LayoutChangeEvent) => {
            bodyY.current = e.nativeEvent.layout.y;
          }}
          style={{ minWidth: 0, flexShrink: 1, paddingHorizontal: 2 }}
        >
          <LessonBody
            text={text}
            blocks={blocks}
            final={false}
            onPartY={(i, y) => {
              parts.current[i] = y;
            }}
          />
          {next ? (
            <View style={{ marginTop: 14 }}>
              <PartShimmer item={next} />
            </View>
          ) : (
            <View className="mt-1.5 h-3 w-3 rounded-full" style={{ backgroundColor: quiet().accent }} accessibilityElementsHidden />
          )}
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
  const [sheet, setSheet] = useState<'subject' | null>(null);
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
  /** "Ask about this": the part of a lesson the next question is about. */
  const [quote, setQuote] = useState<string | null>(null);
  /** The lesson is being written again at this level. */
  const [rebuilding, setRebuilding] = useState<LessonLevel | null>(null);
  /** The student tried to ask with none of today's free questions left. */
  const [limitHit, setLimitHit] = useState(false);
  /** An offline question is waiting: it is sent by itself when the phone is back online. */
  const [waiting, setWaiting] = useState(false);
  const online = useOnline();
  /** The lesson whose map sticks under the header: where its map and its end are in the chat, and how to jump in it. */
  const lessonGeo = useRef<Record<string, { mapY: number; mapH: number }>>({});
  const lastOffset = useRef(0);
  const viewHeight = useRef(800);
  const heights = useRef<Record<string, number>>({});
  const jumpers = useRef<Record<string, (i: number) => number | undefined>>({});
  const [pinned, setPinned] = useState<string | null>(null);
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

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const far = contentSize.height - (contentOffset.y + layoutMeasurement.height) > 360;
    setFarFromEnd((was) => (was === far ? was : far));
    lastOffset.current = contentOffset.y;
    viewHeight.current = layoutMeasurement.height;
    updatePin();
  };

  /** The lesson map sticks under the header once its own copy has scrolled away, while the lesson still fills half the screen. */
  const updatePin = () => {
    const top = lastOffset.current + containerY.current;
    let pin: string | null = null;
    for (const [id, g] of Object.entries(lessonGeo.current)) {
      // While Ollie answers, only the lesson being written may stick: an older map would point at the wrong lesson.
      if (busy && id !== 'live') continue;
      const start = positions.current[id];
      if (start === undefined) continue;
      const mapBottom = containerY.current + start + g.mapY + g.mapH;
      const end = containerY.current + start + (heights.current[id] ?? 0);
      // The lesson being written has no end yet: it is always the last thing, and its height lags behind the text.
      if (top > mapBottom && (id === 'live' || end - top > viewHeight.current * 0.5)) pin = id;
    }
    setPinned((was) => (was === pin ? was : pin));
  };

  // While the answer streams in, keep the newest text in view unless the student scrolled up to read.
  useEffect(() => {
    if (live?.text && !farFromEnd) scrollRef.current?.scrollToEnd({ animated: false });
    // Once the new part has laid out, check whether the map should stick.
    const id = setTimeout(() => updatePin(), 80);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.text, live?.blocks.length]);

  /** Scrolls so a point in a message (this many points below its top) sits just under the pinned map. */
  const jumpTo = (id: string, y: number) => {
    const start = positions.current[id];
    if (start === undefined) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, start + y - 96), animated: true });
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
      if (offline) setWaiting(true);
      playEvent('action.failed');
      store.add(profile.path, { role: 'assistant', text: offline ? 'offline' : e instanceof TutorError ? e.message : 'Something went wrong. Please try again.', error: true });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLive(null);
        setRebuilding(null);
        delete lessonGeo.current.live;
        delete jumpers.current.live;
        setPinned((p) => (p === 'live' ? null : p));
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
    lessonGeo.current = {};
    heights.current = {};
    jumpers.current = {};
    setPinned(null);
    setQuote(null);
    setLimitHit(false);
  };
  useEffect(() => () => request.current?.abort(), []);

  const send = async (override?: string) => {
    let text = (override ?? input).trim();
    // "Ask about this": the question names the part of the lesson it is about.
    if (override === undefined && quote && text) text = `About ${quote} in your lesson: ${text}`;
    if (!text || busy || sending.current) return;
    if (left <= 0) {
      playEvent('content.locked');
      setLimitHit(true);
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
    if (override === undefined) setQuote(null);
    setWaiting(false);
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
    const store = useTutorStore.getState();
    store.dropTrailingError(profile.path);
    // A part answer kept from the failed try goes too: the question must be the last thing sent, and the new answer is whole.
    const last = threadOf(useTutorStore.getState(), profile.path).at(-1);
    if (last?.role === 'assistant' && last.stopped) store.dropLastReply(profile.path);
    void ask();
  };

  // Back online with a question waiting: it is sent by itself, once.
  useEffect(() => {
    if (!online || !waiting || busy) return undefined;
    const id = setTimeout(() => {
      setWaiting(false);
      const last = threadOf(useTutorStore.getState(), profile.path).at(-1);
      if (last?.error && last.text === 'offline') retry();
    }, 0);
    return () => clearTimeout(id);
    // Only when the connection comes back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  /** The chips above the box: start a question, or take the next step after an answer. */
  const onChip = (chip: ContextChip) => {
    if (chip.prompt) {
      void send(chip.prompt);
      return;
    }
    setInput(chip.prefill ?? '');
    inputRef.current?.focus();
  };

  /** The level switch under a lesson: the chat's level changes and the lesson is written again at it. */
  const changeLevel = (next: LessonLevel) => {
    if (busy) return;
    const store = useTutorStore.getState();
    store.setOptions(profile.path, { level: next });
    stopSpeaking();
    if (store.dropLastReply(profile.path)) {
      setRebuilding(next);
      track('tutor_level_rebuild', { level: next });
      void ask();
    }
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
    onAsk: (about) => {
      setQuote(about);
      inputRef.current?.focus();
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
  const exam = pathInfo(profile.path).label;
  const styleLine = `${subjectName ?? 'All subjects'} · ${mode === 'direct' ? 'Direct' : 'Guided'}`;
  // What Ollie is doing, in the header: his pose, the ring round him and the line under his name.
  const lastMessage = thread.at(-1);
  const mood: TutorMood = recording ? 'listening' : live ? (live.blocks.length || live.plan || live.text ? 'building' : 'thinking') : lastMessage?.error ? 'oops' : 'idle';
  const status = live ? (!live.text && !live.blocks.length && !live.plan ? 'Thinking…' : live.plan || live.blocks.length ? 'Building your lesson…' : 'Writing…') : undefined;
  // The chips above the box: ways to start on the home, the next step after a finished answer.
  const chips = busy || quote || recording || transcribing || input.trim() || limitHit ? null : thread.length === 0 ? START_CHIPS : lastMessage?.role === 'assistant' && !lastMessage.error ? NEXT_CHIPS : null;
  // The lesson whose map is pinned under the header (the one being written, or one being read).
  const pinnedMessage = pinned && pinned !== 'live' ? thread.find((m) => m.id === pinned) : undefined;
  const pinnedMap =
    pinned === 'live' && live?.plan ? (
      <LessonMap pinned plan={live.plan} blocks={live.blocks.length} final={false} level={rebuilding ?? level} rebuilding={!!rebuilding} onJump={(i) => {
        const y = jumpers.current.live?.(i);
        if (y !== undefined) jumpTo('live', y);
      }} />
    ) : pinnedMessage?.plan && pinnedMessage.blocks?.length ? (
      <LessonMap pinned plan={pinnedMessage.plan} blocks={pinnedMessage.blocks.length} final={!pinnedMessage.stopped} stopped={pinnedMessage.stopped} level={level} onJump={(i) => {
        const y = jumpers.current[pinnedMessage.id]?.(i);
        if (y !== undefined) jumpTo(pinnedMessage.id, y);
      }} />
    ) : null;

  const conversation = (
    <Screen
      background={quiet().page}
      scrollRef={scrollRef}
      onScroll={onScroll}
      overlay={<JumpToLatest visible={farFromEnd && thread.length > 0} onPress={() => scrollRef.current?.scrollToEnd({ animated: true })} />}
      pinned={
        pinnedMap ? (
          <Animated.View entering={FadeInUp.duration(180)} style={{ backgroundColor: quiet().page, borderBottomWidth: 1, borderBottomColor: quiet().line }}>
            {pinnedMap}
          </Animated.View>
        ) : undefined
      }
      tabBar={false}
      headerPadding={8}
      header={
        <TutorHeader
          subtitle={styleLine}
          subjectId={options.subject}
          typing={!!status}
          status={status}
          mood={mood}
          onSubtitlePress={() => setSheet('subject')}
          subtitleLabel={`Professor Ollie. Subject: ${subjectName ?? 'all subjects'}. Teaching style: ${mode === 'direct' ? 'Direct' : 'Guided'}${level !== 'standard' ? `, ${level === 'simpler' ? 'Simpler' : 'Challenge'}` : ''}. Change`}
          hasHistory={!wide && chats.length > 0}
          canStartNew={thread.length > 0}
          showAvatar={thread.length > 0}
          onHistory={() => router.push('/tutor-history')}
          onNewChat={newChat}
        />
      }
      footerBackground={quiet().page}
      footerShadow="none"
      footerOffset={keyboard}
      footer={
        <View className="pt-2">
          {/* While a question is spoken in an ongoing chat, Ollie listens above the box (the home shows it when empty). */}
          {recording && thread.length > 0 ? (
            <Animated.View entering={FadeInUp.duration(200)} className="mb-2 items-center gap-1 px-space-md" accessibilityLiveRegion="polite">
              <AnimatedOllie move="listening" height={110} />
              <Text variant="headline-sm" weight="900" className="text-on-surface">
                {t('tutor.listeningNow')}
              </Text>
              <Text variant="body-sm" className="text-center" style={{ color: quiet().sub }}>
                Ask your question out loud. Tap the tick when you are done.
              </Text>
            </Animated.View>
          ) : null}
          {transcribing ? (
            <View className="mb-1 flex-row items-center gap-2 px-space-md" accessibilityLiveRegion="polite">
              <Icon name="graphic_eq" size={18} color={quiet().sub} />
              <Text variant="label-md" weight="700" style={{ color: quiet().sub }}>
                Turning your voice into text…
              </Text>
            </View>
          ) : null}
          {chips ? <ContextChips chips={chips} onChip={onChip} /> : null}
          {quote ? <QuotePin quote={quote} onClear={() => setQuote(null)} /> : null}
          {!premium && left <= 3 ? (
            <View className="mb-1.5 flex-row items-center justify-between px-space-md">
              <View className="min-w-0 shrink flex-row items-center gap-1.5 rounded-full px-2.5 py-1" style={{ backgroundColor: quiet().field }}>
                <Icon name="bolt" size={14} color={left === 0 ? colors.error : quiet().accent} />
                <Text variant="label-sm" numberOfLines={1} className="shrink" style={{ color: quiet().sub }}>
                  {t('tutor.quota', { left, total: FREE_TUTOR_QUESTIONS_PER_DAY })}
                </Text>
              </View>
              <Pressable accessibilityRole="link" onPress={() => router.push('/premium')} className="pl-3">
                <Text variant="label-sm" weight="800" numberOfLines={1} style={{ color: quiet().accentInk }}>
                  {t('tutor.unlimited')}
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View className="px-space-md pb-2">
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, padding: 6, borderRadius: 28, borderWidth: 1.5, borderColor: recording ? '#d6ccff' : quiet().line, backgroundColor: recording ? quiet().accentSoft : quiet().field }}>
              {recording ? (
                <RecordingBar getLevel={voice.getLevel} onCancel={voice.cancel} onDone={voice.toggle} />
              ) : (
                <>
                  <Pressable accessibilityRole="button" accessibilityLabel="Scan a question" onPress={() => router.push('/scanner')} className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: quiet().page, boxShadow: '0 1px 2px rgba(20,20,43,0.08)' }}>
                    <ArtIcon name="ask-scan" size={26} />
                  </Pressable>
                  <MicButton state={voice.state} onPress={voice.toggle} onCancel={voice.cancel} />
                  <TextInput
                    ref={inputRef}
                    maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                    value={input}
                    onChangeText={setInput}
                    multiline
                    placeholder={transcribing ? t('tutor.transcribing') : quote ? 'Ask your question…' : thread.length ? 'Ask a follow-up…' : 'Ask Ollie anything about your studies…'}
                    placeholderTextColor={quiet().mute}
                    className="min-w-0 flex-1 px-1"
                    style={{ color: quiet().text, fontFamily: 'NunitoSans_500Medium', fontSize: 16, lineHeight: 21, maxHeight: 112, paddingTop: 9, paddingBottom: 9 }}
                    accessibilityLabel="Your question"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={busy ? t('tutor.stop') : t('tutor.send')}
                    accessibilityState={{ disabled: !busy && !canSend }}
                    disabled={!busy && !canSend}
                    onPress={busy ? stop : () => void send()}
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{ backgroundColor: busy ? quiet().ink : canSend ? quiet().accent : quiet().line, boxShadow: canSend && !busy ? `0 3px 0 0 ${quiet().accentEdge}` : undefined }}
                  >
                    {busy ? <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: quiet().onInk }} /> : <Icon name="arrow_upward" size={21} color={canSend ? quiet().onAccent : quiet().mute} />}
                  </Pressable>
                </>
              )}
            </View>
            {thread.length === 0 && !recording ? (
              <Text variant="body-sm" className="pt-2 text-center" style={{ color: quiet().sub, fontSize: 11, lineHeight: 15 }}>
                Ollie can make mistakes. Check important answers with your notes.
              </Text>
            ) : null}
          </View>
        </View>
      }
    >
      <View
        className="gap-6 px-space-md pt-space-sm"
        onLayout={(e: LayoutChangeEvent) => {
          containerY.current = e.nativeEvent.layout.y;
        }}
      >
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
              <View style={{ backgroundColor: quiet().bubble, paddingVertical: 10, paddingHorizontal: 15, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 6 }}>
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
                heights.current[m.id] = e.nativeEvent.layout.height;
              }}
            >
              {m.error ? (
                <Problem text={m.text} offline={m.text === 'offline'} latest={i === thread.length - 1 && !busy} waiting={waiting} kept={thread[i - 1]?.role === 'assistant' && !!thread[i - 1]?.stopped} onRetry={retry} onEdit={editLast} />
              ) : (
                <AnswerCard
                  message={m}
                  latest={m.id === lastAssistantId && i === thread.length - 1 && !busy}
                  saving={saving === m.id}
                  saved={!!savedIds[m.id]}
                  onAction={(action) => onAnswer(m.id, action)}
                  onAsk={(prompt) => void send(prompt)}
                  handlers={m.blocks?.length ? blockHandlers(m.id) : undefined}
                  level={level}
                  onLevel={changeLevel}
                  onJump={(y) => jumpTo(m.id, y)}
                  onMapLayout={(y, h) => {
                    lessonGeo.current[m.id] = { mapY: y, mapH: h };
                  }}
                  onJumper={(jump) => {
                    jumpers.current[m.id] = jump;
                  }}
                />
              )}
            </Animated.View>
          ),
        )}

        {live ? (
          <View
            onLayout={(e: LayoutChangeEvent) => {
              positions.current.live = e.nativeEvent.layout.y;
              heights.current.live = e.nativeEvent.layout.height;
            }}
          >
            <Streaming
              status={live.status}
              seen={live.seen}
              text={live.text}
              blocks={live.blocks}
              plan={live.plan}
              exam={exam}
              level={rebuilding ?? level}
              rebuilding={!!rebuilding}
              onMapLayout={(y, h) => {
                lessonGeo.current.live = { mapY: y, mapH: h };
              }}
              onJumper={(jump) => {
                jumpers.current.live = jump;
              }}
            />
          </View>
        ) : null}

        {limitHit && !busy ? <LimitCard total={FREE_TUTOR_QUESTIONS_PER_DAY} onRevise={() => router.push('/revise')} onPremium={() => router.push('/premium')} /> : null}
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
        mode={mode}
        level={level}
        onTeach={(next) => useTutorStore.getState().setOptions(profile.path, next)}
      />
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

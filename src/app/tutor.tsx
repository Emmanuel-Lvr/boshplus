import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';

import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { MONO_FONT } from '@/components/ui/CodeBlock';
import { Icon } from '@/components/ui/Icon';
import { Float, Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { tutorChipsFor, tutorContextFor, tutorDemoFor, tutorFocusLine, type Run } from '@/data/tutor';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { ensureAiConsent } from '@/lib/consent';
import { ReplyActions } from '@/components/tutor/ReplyActions';
import { useSettingsStore } from '@/store/settings';
import { RichText } from '@/components/tutor/RichText';
import { askTutor, TutorError } from '@/lib/tutor';
import { FREE_TUTOR_QUESTIONS_PER_DAY, questionsLeft, useTutorStore } from '@/store/tutor';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useVoiceInput } from '@/hooks/use-voice-input';
import { useAcademicProfile } from '@/store/academic';
import { useScanStore } from '@/store/scan';
import { useUserStore } from '@/store/user';
import { pathInfo } from '@/academic';
import { colors, glass, liftOnDark, shadowSm } from '@/theme';

const BUBBLE_RADIUS = 16;

function OllieAvatar() {
  return (
    <View className="mt-1 h-8 w-8 overflow-hidden rounded-full bg-surface-container-high" style={{ boxShadow: shadowSm }}>
      <Image source={images.tutorAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

const RUN_STYLE: Record<NonNullable<Run['style']>, { weight: '700' | '800' | '600'; className?: string; style?: object }> = {
  primary: { weight: '700', className: 'text-primary' },
  tertiary: { weight: '800', className: 'text-tertiary' },
  underline: { weight: '600', style: { textDecorationLine: 'underline', textDecorationColor: colors['secondary-container'] } },
  error: { weight: '800', className: 'text-error' },
};

function Runs({ runs }: { runs: Run[] }) {
  return (
    <Text variant="body-md" style={{ lineHeight: 24 }}>
      {runs.map((r, i) =>
        r.style ? (
          <Text key={i} variant="body-md" weight={RUN_STYLE[r.style].weight} className={RUN_STYLE[r.style].className} style={RUN_STYLE[r.style].style}>
            {r.text}
          </Text>
        ) : (
          r.text
        ),
      )}
    </Text>
  );
}

// The code block is always dark, so these are fixed light-on-dark values rather than theme tokens.
const TONE_COLOR = { plain: '#f2efff', comment: '#8b8ca3', keyword: '#ffdf9a', fn: '#bbc3ff', string: '#f4bf32' };

export default function TutorScreen() {
  const router = useRouter();
  const keyboard = useKeyboardHeight();
  const [input, setInput] = useState('');
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  // Dictation: the spoken question lands in the input box so the student can check it before sending.
  const voice = useVoiceInput((text) => setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)));
  // The tutor always speaks to the student's own academic path and subjects (see buildTutorContext).
  const profile = useAcademicProfile();
  const context = tutorContextFor(profile);
  const chips = tutorChipsFor(profile, language);
  const level = pathInfo(profile.path);
  const demo = tutorDemoFor(profile.path);

  // One conversation per academic path, kept on the device.
  const thread = useTutorStore((st) => st.threads[profile.path]) ?? [];
  const usage = useTutorStore((st) => st.usage);
  const premium = useUserStore((st) => st.premium);
  const left = questionsLeft(usage, premium);
  const quotaText = premium ? t('tutor.quotaPremium') : t('tutor.quota', { left, total: FREE_TUTOR_QUESTIONS_PER_DAY });

  // Keep the newest message in view as the conversation grows.
  useEffect(() => {
    const id = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(id);
  }, [thread.length, busy]);

  /** Sends the conversation so far (ending with the student's question) and adds Professor Ollie's reply or a friendly error. */
  const ask = async () => {
    const history = useTutorStore.getState().threads[profile.path] ?? [];
    setBusy(true);
    try {
      const reply = await askTutor(profile, history, language);
      track('tutor_answered', { path: profile.path });
      useTutorStore.getState().add(profile.path, { role: 'assistant', text: reply });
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
      send(pendingScan);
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

  const copy = async () => {
    await Clipboard.setStringAsync(demo.code?.text ?? '');
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Screen
      scrollRef={scrollRef}
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title={t('tutor.title')} />}
      belowHeader={
        <View className="flex-row items-center justify-between bg-surface-container-low px-space-md py-space-xs" style={{ boxShadow: shadowSm }}>
          <View className="min-w-0 flex-1 flex-row items-center gap-space-xs">
            <View className="flex-row items-center gap-1 rounded-full bg-surface-container-highest px-2.5 py-1">
              <Icon name="school" size={14} color={colors.tertiary} />
              <Text variant="label-sm" className="text-tertiary">
                {` ${context.course}`}
              </Text>
            </View>
            <Text variant="label-sm" className="text-on-surface-variant">
              •
            </Text>
            <Text variant="label-sm" numberOfLines={1} className="shrink text-on-surface-variant" style={{ maxWidth: 120 }}>
              {context.topic}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container px-2 py-0.5">
            <Pulse>
              <View className="h-2 w-2 rounded-full bg-secondary-container" />
            </Pulse>
            <Text variant="label-sm" className="text-on-surface-variant">
              {context.mode}
            </Text>
          </View>
        </View>
      }
      footerBlur
      footerBackground={glass(0.8)}
      footerShadow="0 -4px 16px rgba(25,25,48,0.06)"
      footerOffset={keyboard}
      footer={
        <View className="pt-2">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
            {chips.map((c) => (
              <Pressable
                key={c.label}
                accessibilityRole="button"
                onPress={() => setInput(c.prompt)}
                className="flex-row items-center gap-1.5 rounded-full bg-surface-container-lowest px-3 py-1.5"
                style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
              >
                <Icon name={c.icon} size={15} color={liftOnDark(c.color)} />
                <Text variant="label-sm">{c.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <View className="mb-1.5 flex-row items-center justify-between px-space-md">
            <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container px-2 py-0.5">
              <Icon name="bolt" size={14} color={colors['secondary-container']} />
              <Text variant="label-sm" className="text-on-surface-variant">
                {quotaText}
              </Text>
            </View>
            <Pressable accessibilityRole="link" onPress={() => router.push('/premium')}>
              <Text variant="label-sm" weight="700" className="text-primary">
                {t('tutor.unlimited')}
              </Text>
            </Pressable>
          </View>

          <View className="px-space-md pb-2">
            <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container-lowest p-1.5" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Scan question" onPress={() => router.push('/scanner')} className="h-10 w-10 items-center justify-center rounded-full">
                <Icon name="document_scanner" size={20} color={colors['on-surface-variant']} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={voice.state === 'recording' ? 'Stop recording' : 'Dictate voice note'}
                accessibilityState={{ busy: voice.state === 'transcribing' }}
                disabled={voice.state === 'transcribing'}
                onPress={voice.toggle}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={voice.state === 'recording' ? { backgroundColor: colors.error } : undefined}
              >
                {voice.state === 'transcribing' ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : voice.state === 'recording' ? (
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
                onSubmitEditing={() => void send()}
                returnKeyType="send"
                placeholder={voice.state === 'recording' ? t('tutor.listening') : voice.state === 'transcribing' ? t('tutor.transcribing') : t('tutor.placeholder')}
                placeholderTextColor={colors.outline}
                className="min-w-0 flex-1 px-1 py-2 text-on-surface"
                style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send query"
                onPress={() => void send()}
                className="h-10 w-10 items-center justify-center rounded-full bg-primary-container"
                style={{ boxShadow: `0 3px 0 0 ${colors.primary}` }}
              >
                <Icon name="arrow_upward" size={20} color={colors['on-primary']} />
              </Pressable>
            </View>
          </View>
        </View>
      }
    >
      <View className="gap-space-md px-space-md pt-space-md">
        {/* Professor Ollie: pops in as the screen slides up, then keeps floating gently. */}
        <View className="items-center">
          <Animated.View entering={ZoomIn.springify().damping(12).stiffness(140).delay(120)}>
            <Float amplitude={5} tilt={1.5} duration={3000}>
              <Image source={images.tutor} contentFit="contain" style={{ width: 104, height: 125 }} accessibilityLabel="Professor Ollie, your AI tutor" />
            </Float>
          </Animated.View>
          <Animated.View entering={FadeIn.delay(260).duration(300)} className="mt-1 flex-row items-center gap-1 rounded-full bg-surface-container px-3 py-1">
            <Icon name={level.icon} size={14} color={colors.primary} />
            <Text variant="label-sm" weight="700" className="text-on-surface-variant" numberOfLines={1} style={{ flexShrink: 1 }}>
              {tutorFocusLine(profile, language)}
            </Text>
          </Animated.View>
        </View>

        {/* Professor Ollie: welcome */}
        <Animated.View entering={FadeInUp.delay(300).springify().damping(16)} className="flex-row items-start gap-space-xs self-start" style={{ maxWidth: '90%' }}>
          <OllieAvatar />
          <View className="gap-1 shrink">
            <View className="bg-surface-container-lowest p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: shadowSm }}>
              <Text variant="body-md" weight="700">
                {t('tutor.welcome')}
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* Sample exchange: only until the student asks their first real question */}
        {thread.length === 0 ? (
        <>
        <View className="items-center">
          <View className="rounded-full bg-surface-container px-3 py-1">
            <Text variant="label-sm" className="text-on-surface-variant">
              {t('tutor.example')}
            </Text>
          </View>
        </View>

        {/* User */}
        <View className="items-end gap-1 self-end" style={{ maxWidth: '85%' }}>
          <View className="bg-primary-container p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopRightRadius: 4, boxShadow: `0 3px 0 0 ${colors.primary}` }}>
            <Text variant="body-md" className="text-on-primary">
              {demo.question}
            </Text>
          </View>
        </View>

        {/* Professor Ollie: explanation */}
        <View className="flex-row items-start gap-space-xs self-start" style={{ maxWidth: '96%' }}>
          <OllieAvatar />
          <View className="min-w-0 flex-1 gap-2">
            <View className="gap-3 bg-surface-container-lowest p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-1 rounded-md bg-tertiary-fixed px-2 py-0.5">
                  <Icon name="psychology" size={13} color={colors['on-tertiary-fixed']} />
                  <Text variant="label-sm" className="text-on-tertiary-fixed">
                    {demo.analogy}
                  </Text>
                </View>
              </View>

              {demo.paragraphs.map((runs, i) => (
                <Runs key={i} runs={runs} />
              ))}

              {demo.code ? (
              <View className="overflow-hidden rounded-xl bg-inverse-surface">
                <View className="flex-row items-center justify-between px-3 py-1.5" style={{ backgroundColor: '#191928' }}>
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2.5 w-2.5 rounded-full bg-error" />
                    <View className="h-2.5 w-2.5 rounded-full bg-secondary-container" />
                    <View className="h-2.5 w-2.5 rounded-full bg-primary-container" />
                    <Text variant="label-sm" weight="500" style={{ fontFamily: MONO_FONT, fontSize: 12, letterSpacing: 0, color: colors['outline-variant'] }}>
                      {demo.code?.file}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Copy code" onPress={copy} className="flex-row items-center gap-1">
                    <Icon name={copied ? 'done' : 'content_copy'} size={14} color={colors['on-tertiary-container']} />
                    <Text variant="label-sm" weight="500" style={{ fontSize: 11, letterSpacing: 0, color: colors['on-tertiary-container'] }}>
                      {copied ? 'Copied!' : 'Copy'}
                    </Text>
                  </Pressable>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12 }}>
                  <View>
                    {demo.code?.lines.map((line, i) => (
                      <Text key={i} variant="body-sm" style={{ fontFamily: MONO_FONT, fontSize: 12, lineHeight: 20, paddingLeft: line.indent * 16 }}>
                        {line.segments.map((seg, j) => (
                          <Text
                            key={j}
                            variant="body-sm"
                            style={{ fontFamily: MONO_FONT, fontSize: 12, lineHeight: 20, color: TONE_COLOR[seg.tone ?? 'plain'], fontStyle: seg.tone === 'comment' ? 'italic' : 'normal' }}
                          >
                            {seg.text}
                          </Text>
                        ))}
                      </Text>
                    ))}
                  </View>
                </ScrollView>
              </View>
              ) : null}

              <View className="flex-row items-start gap-2 rounded-xl bg-secondary-fixed/30 p-2.5">
                <View className="mt-0.5">
                  <Icon name="lightbulb" size={18} color={colors.secondary} />
                </View>
                <Text variant="body-sm" className="flex-1 text-on-secondary-fixed" style={{ lineHeight: 18 }}>
                  <Text variant="body-sm" weight="800" className="text-on-secondary-fixed">
                    Key Takeaway:
                  </Text>{' '}
                  {demo.takeaway}
                </Text>
              </View>
            </View>

          </View>
        </View>

        </>
        ) : null}

        {/* The real conversation */}
        {thread.map((m, i) =>
          m.role === 'user' ? (
            <Animated.View key={m.id} entering={FadeInDown.duration(260)} className="items-end gap-1 self-end" style={{ maxWidth: '85%' }}>
              <View className="bg-primary-container p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopRightRadius: 4, boxShadow: `0 3px 0 0 ${colors.primary}` }}>
                <Text variant="body-md" className="text-on-primary">
                  {m.text}
                </Text>
              </View>
              <View className="flex-row items-center gap-1 px-1">
                <Text variant="label-sm" weight="500" className="text-outline">
                  {new Date(m.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                </Text>
                <Icon name="done_all" size={13} color={colors.primary} />
              </View>
            </Animated.View>
          ) : (
            <Animated.View key={m.id} entering={FadeInUp.springify().damping(16)} className="flex-row items-start gap-space-xs self-start" style={{ maxWidth: '96%' }}>
              <OllieAvatar />
              <View className="min-w-0 shrink gap-1.5">
                <View className="bg-surface-container-lowest p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: m.error ? `0 3px 0 0 ${colors['error-container']}` : `0 3px 0 0 ${colors['outline-variant']}` }}>
                  {m.error ? (
                    <Text variant="body-md" className="text-on-surface-variant">
                      {m.text}
                    </Text>
                  ) : (
                    <RichText text={m.text} />
                  )}
                </View>
                {!m.error ? <ReplyActions text={m.text} rating={m.rating} onRate={(r) => useTutorStore.getState().rate(profile.path, m.id, r)} /> : null}
                {m.error && i === thread.length - 1 ? (
                  <Pressable accessibilityRole="button" onPress={retry} className="self-start rounded-full bg-surface-container px-3 py-1.5">
                    <Text variant="label-md" weight="800" className="text-primary">
                      {t('tutor.retry')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Animated.View>
          ),
        )}

        {busy ? (
          <Animated.View entering={FadeIn.duration(200)} className="flex-row items-start gap-space-xs self-start">
            <OllieAvatar />
            <Pulse>
              <View className="bg-surface-container-lowest px-space-md py-3" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: shadowSm }}>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {t('tutor.thinking')}
                </Text>
              </View>
            </Pulse>
          </Animated.View>
        ) : null}
      </View>
    </Screen>
  );
}

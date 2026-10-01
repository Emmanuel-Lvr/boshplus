import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { MONO_FONT } from '@/components/ui/CodeBlock';
import { Icon } from '@/components/ui/Icon';
import { Pulse } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { tutorChips, tutorCode, tutorCodeText, tutorContext, tutorQuota } from '@/data/tutor';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { colors, shadowSm } from '@/theme';

type UserMessage = { id: string; text: string; time: string };

const BUBBLE_RADIUS = 16;
const now = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function OllieAvatar() {
  return (
    <View className="mt-1 h-8 w-8 overflow-hidden rounded-full bg-surface-container-high" style={{ boxShadow: shadowSm }}>
      <Image source={images.tutorAvatar} contentFit="cover" style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

const TONE_COLOR = { plain: '#f2efff', comment: colors['outline-variant'], keyword: colors['secondary-fixed'], fn: colors['primary-fixed-dim'], string: colors['secondary-fixed-dim'] };

export default function TutorScreen() {
  const router = useRouter();
  const keyboard = useKeyboardHeight();
  const [input, setInput] = useState('');
  const [helpful, setHelpful] = useState(false);
  const [confusing, setConfusing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState<UserMessage[]>([]);

  const send = () => {
    const text = input.trim();
    if (!text) return;
    setSent((m) => [...m, { id: String(Date.now()), text, time: now() }]);
    setInput('');
  };

  const copy = async () => {
    await Clipboard.setStringAsync(tutorCodeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title="AI Tutor" />}
      belowHeader={
        <View className="flex-row items-center justify-between bg-surface-container-low px-space-md py-space-xs" style={{ boxShadow: shadowSm }}>
          <View className="min-w-0 flex-1 flex-row items-center gap-space-xs">
            <View className="flex-row items-center gap-1 rounded-full bg-surface-container-highest px-2.5 py-1">
              <Icon name="school" size={14} color={colors.tertiary} />
              <Text variant="label-sm" className="text-tertiary">
                {` ${tutorContext.course}`}
              </Text>
            </View>
            <Text variant="label-sm" className="text-on-surface-variant">
              •
            </Text>
            <Text variant="label-sm" numberOfLines={1} className="shrink text-on-surface-variant" style={{ maxWidth: 120 }}>
              {tutorContext.topic}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container px-2 py-0.5">
            <Pulse>
              <View className="h-2 w-2 rounded-full bg-secondary-container" />
            </Pulse>
            <Text variant="label-sm" className="text-on-surface-variant">
              {tutorContext.mode}
            </Text>
          </View>
        </View>
      }
      footerBlur
      footerBackground="rgba(252,248,255,0.8)"
      footerShadow="0 -4px 16px rgba(25,25,48,0.06)"
      footerOffset={keyboard}
      footer={
        <View className="pt-2">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
            {tutorChips.map((c) => (
              <Pressable
                key={c.label}
                accessibilityRole="button"
                onPress={() => setInput(c.prompt)}
                className="flex-row items-center gap-1.5 rounded-full bg-surface-container-lowest px-3 py-1.5"
                style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
              >
                <Icon name={c.icon} size={15} color={c.color} />
                <Text variant="label-sm">{c.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <View className="mb-1.5 flex-row items-center justify-between px-space-md">
            <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container px-2 py-0.5">
              <Icon name="bolt" size={14} color={colors['secondary-container']} />
              <Text variant="label-sm" className="text-on-surface-variant">
                {tutorQuota}
              </Text>
            </View>
            <Pressable accessibilityRole="link" onPress={() => router.push('/premium')}>
              <Text variant="label-sm" weight="700" className="text-primary">
                Go Unlimited
              </Text>
            </Pressable>
          </View>

          <View className="px-space-md pb-2">
            <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container-lowest p-1.5" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Scan question" onPress={() => router.push('/scanner')} className="h-10 w-10 items-center justify-center rounded-full">
                <Icon name="document_scanner" size={20} color={colors['on-surface-variant']} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Dictate voice note" className="h-10 w-10 items-center justify-center rounded-full">
                <Icon name="mic" size={20} color={colors['on-surface-variant']} />
              </Pressable>
              <TextInput
                value={input}
                onChangeText={setInput}
                onSubmitEditing={send}
                returnKeyType="send"
                placeholder="Ask Professor Ollie anything..."
                placeholderTextColor={colors.outline}
                className="min-w-0 flex-1 px-1 py-2 text-on-surface"
                style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send query"
                onPress={send}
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
        <View className="my-space-xs items-center">
          <View className="rounded-full bg-surface-container px-3 py-1">
            <Text variant="label-sm" className="text-on-surface-variant">
              Today · Revision Session
            </Text>
          </View>
        </View>

        {/* Ollie: greeting */}
        <View className="flex-row items-start gap-space-xs self-start" style={{ maxWidth: '90%' }}>
          <OllieAvatar />
          <View className="gap-1 shrink">
            <View className="bg-surface-container-lowest p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: shadowSm }}>
              <Text variant="body-md">
                Hello Emmanuel! 👋 Working on Computer Science or Math today? Ask me any concept, past exam question, or code challenge.
              </Text>
            </View>
            <Text variant="label-sm" weight="500" className="px-1 text-outline">
              10:14 AM
            </Text>
          </View>
        </View>

        {/* User */}
        <View className="items-end gap-1 self-end" style={{ maxWidth: '85%' }}>
          <View className="bg-primary-container p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopRightRadius: 4, boxShadow: `0 3px 0 0 ${colors.primary}` }}>
            <Text variant="body-md" className="text-on-primary">
              Explain recursion like I&apos;m a beginner. I always get confused by the base case!
            </Text>
          </View>
          <View className="flex-row items-center gap-1 px-1">
            <Text variant="label-sm" weight="500" className="text-outline">
              10:15 AM
            </Text>
            <Icon name="done_all" size={13} color={colors.primary} />
          </View>
        </View>

        {/* Ollie: explanation */}
        <View className="flex-row items-start gap-space-xs self-start" style={{ maxWidth: '96%' }}>
          <OllieAvatar />
          <View className="min-w-0 flex-1 gap-2">
            <View className="gap-3 bg-surface-container-lowest p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-1 rounded-md bg-tertiary-fixed px-2 py-0.5">
                  <Icon name="psychology" size={13} color={colors['on-tertiary-fixed']} />
                  <Text variant="label-sm" className="text-on-tertiary-fixed">
                    {' Analogy Breakdown'}
                  </Text>
                </View>
                <Text variant="label-sm" weight="500" className="text-outline">
                  10:15 AM
                </Text>
              </View>

              <Text variant="body-md" style={{ lineHeight: 24 }}>
                Think of recursion like opening{' '}
                <Text variant="body-md" weight="700" className="text-primary">
                  Russian nesting dolls (Matryoshka)
                </Text>{' '}
                🪆. Each doll contains a smaller doll nestled inside it.
              </Text>
              <Text variant="body-md" style={{ lineHeight: 24 }}>
                The{' '}
                <Text variant="body-md" weight="800" className="text-tertiary">
                  Base Case
                </Text>{' '}
                is the tiniest, solid wooden doll at the very center that{' '}
                <Text variant="body-md" weight="600" style={{ textDecorationLine: 'underline', textDecorationColor: colors['secondary-container'] }}>
                  cannot
                </Text>{' '}
                be opened. If you didn&apos;t have that tiny solid doll, you would keep searching for smaller dolls forever — in computing, that triggers an infinite loop or a{' '}
                <Text variant="body-md" weight="800" className="text-error">
                  Stack Overflow
                </Text>
                !
              </Text>

              <View className="overflow-hidden rounded-xl bg-inverse-surface">
                <View className="flex-row items-center justify-between px-3 py-1.5" style={{ backgroundColor: '#191928' }}>
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2.5 w-2.5 rounded-full bg-error" />
                    <View className="h-2.5 w-2.5 rounded-full bg-secondary-container" />
                    <View className="h-2.5 w-2.5 rounded-full bg-primary-container" />
                    <Text variant="label-sm" weight="500" style={{ fontFamily: MONO_FONT, fontSize: 12, letterSpacing: 0, color: colors['outline-variant'] }}>
                      {' python · matryoshka.py'}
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
                    {tutorCode.map((line, i) => (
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

              <View className="flex-row items-start gap-2 rounded-xl bg-secondary-fixed/30 p-2.5">
                <View className="mt-0.5">
                  <Icon name="lightbulb" size={18} color={colors.secondary} />
                </View>
                <Text variant="body-sm" className="flex-1 text-on-secondary-fixed" style={{ lineHeight: 18 }}>
                  <Text variant="body-sm" weight="800" className="text-on-secondary-fixed">
                    Key Takeaway:
                  </Text>{' '}
                  The base case halts recursion and triggers the return of stack frames so your program resolves cleanly.
                </Text>
              </View>
            </View>

            <View className="flex-row items-center justify-between px-1">
              <View className="flex-row items-center gap-1.5">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setHelpful((v) => !v)}
                  className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
                  style={{ backgroundColor: helpful ? colors['primary-fixed'] : colors['surface-container'] }}
                >
                  <Text style={{ fontSize: 12 }}>👍</Text>
                  <Text variant="label-sm" style={{ color: helpful ? colors.primary : colors['on-surface'] }}>
                    Helpful
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setConfusing((v) => !v)}
                  className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
                  style={{ backgroundColor: confusing ? colors['error-container'] : colors['surface-container'] }}
                >
                  <Text style={{ fontSize: 12 }}>👎</Text>
                  <Text variant="label-sm">Confusing</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Listen to explanation" className="rounded-full p-1">
                  <Icon name="volume_up" size={18} color={colors.outline} />
                </Pressable>
              </View>
              <Text variant="label-sm" weight="500" className="text-outline-variant">
                BoshPlus Tutor v2
              </Text>
            </View>
          </View>
        </View>

        {/* Messages sent in this session */}
        {sent.map((m) => (
          <View key={m.id} className="gap-space-md">
            <View className="items-end gap-1 self-end" style={{ maxWidth: '85%' }}>
              <View className="bg-primary-container p-space-md" style={{ borderRadius: BUBBLE_RADIUS, borderTopRightRadius: 4, boxShadow: `0 3px 0 0 ${colors.primary}` }}>
                <Text variant="body-md" className="text-on-primary">
                  {m.text}
                </Text>
              </View>
              <View className="flex-row items-center gap-1 px-1">
                <Text variant="label-sm" weight="500" className="text-outline">
                  {m.time}
                </Text>
                <Icon name="done_all" size={13} color={colors.primary} />
              </View>
            </View>
            <View className="flex-row items-start gap-space-xs self-start">
              <OllieAvatar />
              <Pulse>
                <View className="bg-surface-container-lowest px-space-md py-3" style={{ borderRadius: BUBBLE_RADIUS, borderTopLeftRadius: 4, boxShadow: shadowSm }}>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    Ollie is thinking…
                  </Text>
                </View>
              </Pulse>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

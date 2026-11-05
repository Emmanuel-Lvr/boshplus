import { ActivityIndicator, Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { SwapIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { plainMaths } from '@/lib/maths-text';
import type { ChatMessage } from '@/store/tutor';
import { colors } from '@/theme';

import { AnswerView } from './AnswerView';
import { IconButton, ReplyActions } from './ReplyActions';

export type AnswerAction = 'up' | 'down' | 'again' | 'save' | 'continue' | 'restart';

/** The "keep learning" requests under the newest answer: each one is a real question to Ollie. */
export const KEEP_LEARNING: { label: string; icon: string; prompt: string }[] = [
  { label: 'Explain simpler', icon: 'child_care', prompt: 'Explain that again more simply, with an everyday example.' },
  { label: 'Similar question', icon: 'content_copy', prompt: 'Give me one similar question to try on my own, without the answer.' },
  { label: 'Test me', icon: 'fact_check', prompt: 'Ask me one quick question to check I understood. Wait for my answer.' },
  { label: 'Short summary', icon: 'summarize', prompt: 'Summarise that in 3 short bullet points I can revise from.' },
];

/**
 * One of Ollie's finished answers: the text (maths drawn), then Listen, Copy, Helpful, Not helpful, Try again and Save
 * card. The newest answer also offers ways to keep learning and the three questions Ollie suggested for it. A stopped
 * answer keeps what arrived and offers to continue or start again.
 */
export function AnswerCard({
  message,
  latest,
  saving,
  saved,
  onAction,
  onAsk,
}: {
  message: ChatMessage;
  latest: boolean;
  saving: boolean;
  saved: boolean;
  onAction: (action: AnswerAction) => void;
  onAsk: (prompt: string) => void;
}) {
  return (
    <View className="min-w-0 shrink gap-2">
      <View className="bg-surface-container-lowest p-space-md" style={{ borderRadius: 16, borderTopLeftRadius: 4, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
        <AnswerView text={message.text} final />
      </View>

      {message.stopped ? (
        <View className="gap-2 rounded-2xl bg-surface-container px-3.5 py-3" accessibilityLiveRegion="polite">
          <View className="flex-row items-center gap-2">
            <Icon name="stop_circle" size={20} color={colors['on-surface-variant']} />
            <Text variant="body-md" weight="900" className="flex-1 text-on-surface">
              Answer stopped. What you see is kept.
            </Text>
          </View>
          {latest ? (
            <View className="flex-row gap-2">
              <Pressable accessibilityRole="button" onPress={() => onAction('continue')} className="h-11 flex-1 items-center justify-center rounded-xl bg-primary-container" style={{ boxShadow: `0 3px 0 0 ${colors.primary}` }}>
                <Text variant="label-lg" weight="900" style={{ color: '#ffffff' }}>
                  Continue answer
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => onAction('restart')} className="h-11 flex-1 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-lowest">
                <Text variant="label-lg" weight="900" className="text-on-surface">
                  Start again
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      <ReplyActions
        text={message.text}
        extra={
          <>
            <IconButton icon="thumb_up" label={message.rating === 'up' ? 'Marked helpful' : 'Helpful'} active={message.rating === 'up'} tint="#15803d" onPress={() => onAction('up')} />
            <IconButton icon="thumb_down" label={message.rating === 'down' ? 'Marked not helpful' : 'Not helpful'} active={message.rating === 'down'} onPress={() => onAction('down')} />
            {latest ? <IconButton icon="refresh" label="Answer again" onPress={() => onAction('again')} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={saved ? 'Saved to revision cards' : 'Save as a revision card'}
              accessibilityState={{ disabled: saving || saved, busy: saving }}
              disabled={saving || saved}
              onPress={() => onAction('save')}
              className="ml-auto h-11 flex-row items-center gap-1 rounded-full border border-outline-variant px-3"
            >
              {saving ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name={saved ? 'task_alt' : 'style'} size={18} color={saved ? '#15803d' : colors.primary} />}
              <Text variant="label-md" weight="900" style={{ color: saved ? '#15803d' : colors.primary }}>
                {saved ? 'Saved' : 'Save card'}
              </Text>
            </Pressable>
          </>
        }
      />

      {latest && !message.stopped ? (
        <SwapIn className="gap-2">
          <View className="flex-row flex-wrap gap-2">
            {KEEP_LEARNING.map((k) => (
              <Pressable key={k.label} accessibilityRole="button" onPress={() => onAsk(k.prompt)} className="h-10 flex-row items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3">
                <Icon name={k.icon} size={18} color={colors.tertiary} />
                <Text variant="label-md" weight="800" className="text-on-surface">
                  {k.label}
                </Text>
              </Pressable>
            ))}
          </View>
          {message.followUps?.length ? (
            <View className="gap-2">
              {message.followUps.map((q) => (
                <Pressable key={q} accessibilityRole="button" onPress={() => onAsk(q)} className="min-h-11 justify-center rounded-2xl bg-surface-container px-3 py-2">
                  <Text variant="body-md" weight="700" className="text-primary">
                    {plainMaths(q)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </SwapIn>
      ) : null}
    </View>
  );
}

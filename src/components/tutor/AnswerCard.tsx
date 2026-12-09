import { ScrollView, View } from 'react-native';

import { Btn, Chip, Col, K, KCard, KPill, Ms, Row, T, kp } from '@/components/kit';
import { SwapIn } from '@/components/ui/motion';
import { plainMaths } from '@/lib/maths-text';
import { answerAsText } from '@/lib/tutor-blocks';
import type { ChatMessage } from '@/store/tutor';

import { LessonBody, type BlockHandlers } from './blocks/LessonBlocks';
import { IconButton, ReplyActions } from './ReplyActions';

export type AnswerAction = 'up' | 'down' | 'again' | 'save' | 'continue' | 'restart';

/** The "keep learning" requests under the newest answer: each one is a real question to Ollie. */
export const KEEP_LEARNING: { label: string; icon: string; prompt: string }[] = [
  { label: 'Explain simpler', icon: 'child_care', prompt: 'Explain that again more simply, with an everyday example.' },
  { label: 'Test me', icon: 'fact_check', prompt: 'Ask me one quick question to check I understood. Wait for my answer.' },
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
  handlers,
}: {
  message: ChatMessage;
  latest: boolean;
  saving: boolean;
  saved: boolean;
  onAction: (action: AnswerAction) => void;
  onAsk: (prompt: string) => void;
  /** What the lesson blocks do when the student uses them (quiz answered, cards saved). */
  handlers?: BlockHandlers;
}) {
  const p = kp();
  return (
    <View style={{ minWidth: 0, flexShrink: 1, gap: 10 }}>
      <KCard borderColor={K.violet} lipColor={K.violet} style={{ gap: 12 }}>
        <Row gap={8}>
          <KPill tone="violet" icon="auto_awesome" label="OLLIE" />
          {message.blocks?.length ? <KPill tone="gold" icon="school" label="LESSON" /> : null}
        </Row>
        <LessonBody text={message.text} blocks={message.blocks} blockState={message.blockState} handlers={handlers} final />
      </KCard>

      {message.stopped ? (
        <KCard tight flat style={{ gap: 8 }} accessibilityLabel="Answer stopped. What you see is kept.">
          <Row gap={8}>
            <Ms name="stop_circle" color={p.sub} />
            <T w="800" style={{ flex: 1 }}>
              Answer stopped. What you see is kept.
            </T>
          </Row>
          {latest ? (
            <Row gap={8}>
              <View style={{ flex: 1 }}>
                <Btn sm label="Continue answer" onPress={() => onAction('continue')} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn sm tone="soft" label="Start again" onPress={() => onAction('restart')} />
              </View>
            </Row>
          ) : null}
        </KCard>
      ) : null}

      <ReplyActions
        text={answerAsText(message.text, message.blocks)}
        extra={
          <>
            <IconButton icon="thumb_up" label={message.rating === 'up' ? 'Marked helpful' : 'Helpful'} active={message.rating === 'up'} tint="#15803d" onPress={() => onAction('up')} />
            <IconButton icon="thumb_down" label={message.rating === 'down' ? 'Marked not helpful' : 'Not helpful'} active={message.rating === 'down'} onPress={() => onAction('down')} />
            {latest ? <IconButton icon="refresh" label="Answer again" onPress={() => onAction('again')} /> : null}
            <IconButton icon={saved ? 'task_alt' : 'style'} label={saved ? 'Saved to revision cards' : saving ? 'Saving' : 'Save as a revision card'} active={saved} busy={saving} tint="#15803d" onPress={() => (saving || saved ? undefined : onAction('save'))} />
          </>
        }
      />

      {latest && !message.stopped ? (
        <SwapIn>
          <Col gap={8}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {KEEP_LEARNING.map((k) => (
                <Chip key={k.label} icon={k.icon} label={k.label} onPress={() => onAsk(k.prompt)} />
              ))}
              {message.followUps?.slice(0, 2).map((q) => (
                <Chip key={q} label={plainMaths(q)} onPress={() => onAsk(q)} />
              ))}
            </ScrollView>
          </Col>
        </SwapIn>
      ) : null}
    </View>
  );
}

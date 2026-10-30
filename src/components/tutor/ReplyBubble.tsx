import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { prefetchSpeech } from '@/lib/speech';
import { colors } from '@/theme';
import { ReplyActions } from './ReplyActions';
import { RichText } from './RichText';

/** Closes any bold, code or fenced block cut off by the reveal, so half-typed markdown never shows its symbols. */
function closeOpen(partial: string): string {
  let out = partial;
  if ((out.match(/```/g)?.length ?? 0) % 2 === 1) out += '\n```';
  else if ((out.match(/\*\*/g)?.length ?? 0) % 2 === 1) out += '**';
  else if ((out.match(/`/g)?.length ?? 0) % 2 === 1) out += '`';
  return out;
}

/** Reveals `text` progressively over about a second or two; tap to show it all. Returns the text to render. */
function useReveal(text: string, animate: boolean): { shown: string; done: boolean; skip: () => void } {
  const [count, setCount] = useState(animate ? 0 : text.length);

  useEffect(() => {
    if (!animate || count >= text.length) return;
    const step = Math.max(6, Math.ceil(text.length / 45));
    const id = setInterval(() => setCount((c) => Math.min(text.length, c + step)), 40);
    return () => clearInterval(id);
  }, [animate, count, text.length]);

  if (count >= text.length) return { shown: text, done: true, skip: () => {} };
  const nextSpace = text.indexOf(' ', count);
  const cut = nextSpace === -1 ? text.length : nextSpace;
  return { shown: closeOpen(text.slice(0, cut)), done: false, skip: () => setCount(text.length) };
}

export interface FollowUp {
  label: string;
  prompt: string;
}

/**
 * One of Professor Ollie's answers: the text (revealed progressively when it has just arrived), then listen and copy
 * buttons, then quick follow-up questions on the newest answer.
 */
export function ReplyBubble({
  text,
  fresh,
  followUps,
  onFollowUp,
  onRevealed,
  onProgress,
}: {
  text: string;
  fresh: boolean;
  followUps?: FollowUp[];
  onFollowUp: (prompt: string) => void;
  onRevealed?: () => void;
  /** Called each time the reveal adds text, so the screen can keep the start of the answer in view as it grows. */
  onProgress?: () => void;
}) {
  const { shown, done, skip } = useReveal(text, fresh);

  // A new answer: start making the opening of its spoken version now, while it is being read.
  useEffect(() => {
    if (fresh) void prefetchSpeech(text);
  }, [fresh, text]);

  useEffect(() => {
    if (done) onRevealed?.();
    // Only when the reveal finishes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  useEffect(() => {
    if (!done) onProgress?.();
    // Each step of the reveal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.length]);

  return (
    <View className="min-w-0 shrink gap-1">
      <Pressable
        accessibilityRole="text"
        accessible={false}
        onPress={skip}
        className="bg-surface-container-lowest p-space-md"
        style={{ borderRadius: 16, borderTopLeftRadius: 4, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
      >
        <RichText text={shown} />
      </Pressable>
      {done ? (
        <>
          <ReplyActions text={text} />
          {followUps?.length ? <FollowUpChips items={followUps} onPick={onFollowUp} /> : null}
        </>
      ) : null}
    </View>
  );
}

function FollowUpChips({ items, onPick }: { items: FollowUp[]; onPick: (prompt: string) => void }) {
  const t = useT();
  return (
    <View className="flex-row flex-wrap gap-2 pt-0.5" accessibilityLabel={t('tutor.starters')}>
      {items.map((f) => (
        <Pressable
          key={f.label}
          accessibilityRole="button"
          onPress={() => onPick(f.prompt)}
          className="rounded-2xl bg-surface-container-lowest px-3 py-1.5"
          // Questions written for the answer can be long: they wrap inside the chip instead of running off the screen.
          style={{ maxWidth: '100%', boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
        >
          <Text variant="label-md" weight="700" className="text-primary">
            {f.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

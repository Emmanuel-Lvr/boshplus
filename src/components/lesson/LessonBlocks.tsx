import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { LessonBlock } from '@/content';
import { colors, shadowSm } from '@/theme';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

/** `**bold**` markup inside plain text. */
export function RichText({ text, className = '', style }: { text: string; className?: string; style?: object }) {
  const parts = text.split('**');
  return (
    <Text variant="body-md" className={className} style={[{ lineHeight: 24 }, style]}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <Text key={i} variant="body-md" weight="800" className="text-on-surface">
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

function Check({ block }: { block: Extract<LessonBlock, { type: 'check' }> }) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const right = answered && picked === block.correct;

  return (
    <View className="gap-space-md rounded-xl bg-surface-container-low p-space-md" style={{ boxShadow: shadowSm }}>
      <View className="flex-row items-center gap-space-xs">
        <View className="h-6 w-6 items-center justify-center rounded-full bg-primary-container">
          <Icon name="bolt" size={16} color={colors['on-primary']} />
        </View>
        <Text variant="headline-sm">Quick Comprehension Check</Text>
      </View>
      <RichText text={block.prompt} />
      <View className="gap-space-sm">
        {block.options.map((opt, i) => {
          const isPicked = picked === i;
          const isRight = i === block.correct;
          // After answering, always show the right answer so a wrong guess still teaches.
          const edge = !answered ? colors['outline-variant'] : isRight ? '#183ce6' : isPicked ? colors.error : undefined;
          const bg = !answered ? colors['surface-container-lowest'] : isRight ? colors['surface-container-high'] : isPicked ? colors['error-container'] : colors['surface-container-lowest'];
          return (
            <Pressable key={i} disabled={answered} onPress={() => setPicked(i)} accessibilityRole="button" accessibilityLabel={`Answer ${LETTERS[i]}: ${opt}`}>
              {({ pressed }) => (
                <View
                  className="flex-row items-center justify-between rounded-xl p-space-md"
                  style={{ backgroundColor: bg, transform: [{ translateY: pressed ? 4 : 0 }], boxShadow: edge && !pressed ? `0 4px 0 0 ${edge}` : undefined }}
                >
                  <View className="flex-1 flex-row items-center gap-space-sm">
                    <View className="h-8 w-8 items-center justify-center rounded-lg bg-surface-container">
                      <Text variant="label-md">{LETTERS[i]}</Text>
                    </View>
                    <Text variant="body-md" weight="700" className="flex-1">
                      {opt}
                    </Text>
                  </View>
                  {answered && (isRight || isPicked) ? <Icon name={isRight ? 'check_circle' : 'cancel'} size={24} color={isRight ? colors.primary : colors.error} /> : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {answered ? (
        <View className="flex-row items-center gap-space-xs rounded-lg p-space-sm" style={{ backgroundColor: right ? colors['surface-container-high'] : colors['error-container'] }}>
          <Icon name={right ? 'verified' : 'error'} size={18} color={right ? colors.primary : colors.error} />
          <Text variant="body-sm" className="flex-1" style={{ color: right ? colors['on-surface'] : colors['on-error-container'] }}>
            {right ? block.right : block.wrong}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Renders one lesson block in the Stitch lesson style. */
export function Block({ block }: { block: LessonBlock }) {
  switch (block.type) {
    case 'text':
      return (
        <View className="rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm }}>
          <RichText text={block.text} />
        </View>
      );

    case 'definition':
      return (
        <View className="gap-1 rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm, borderLeftWidth: 4, borderLeftColor: colors.primary }}>
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary">
            Definition · {block.term}
          </Text>
          <RichText text={block.text} className="text-on-surface-variant" />
        </View>
      );

    case 'formula':
      return (
        <View className="gap-space-sm rounded-xl bg-surface-container-low p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="flex-row items-center gap-1.5">
            <Icon name="function" size={20} color={colors.primary} />
            <Text variant="label-lg">{block.title}</Text>
          </View>
          <View className="gap-1.5 rounded-lg bg-inverse-surface p-space-sm">
            {block.lines.map((line, i) => (
              <Text key={i} variant="body-md" weight="700" className="text-inverse-on-surface" style={{ lineHeight: 24 }}>
                {line}
              </Text>
            ))}
          </View>
        </View>
      );

    case 'example':
      return (
        <View className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="flex-row items-center gap-1.5">
            <Icon name="edit_note" size={20} color={colors.tertiary} />
            <Text variant="label-lg" className="text-tertiary">
              {block.title}
            </Text>
          </View>
          <RichText text={block.question} style={{ fontFamily: undefined }} className="text-on-surface" />
          <View className="gap-1.5 rounded-lg bg-surface-container-low p-space-sm">
            {block.steps.map((step, i) => (
              <View key={i} className="flex-row gap-2">
                <View className="mt-0.5 h-5 w-5 items-center justify-center rounded-full bg-tertiary-fixed">
                  <Text variant="label-sm" weight="900" className="text-on-tertiary-fixed" style={{ fontSize: 10, letterSpacing: 0 }}>
                    {i + 1}
                  </Text>
                </View>
                <Text variant="body-md" className="flex-1 text-on-surface-variant" style={{ lineHeight: 22 }}>
                  {step}
                </Text>
              </View>
            ))}
          </View>
          <View className="flex-row items-center gap-2 rounded-lg bg-secondary-fixed px-space-sm py-2">
            <Icon name="check_circle" size={18} color={colors['on-secondary-fixed']} />
            <Text variant="label-md" weight="800" className="flex-1 text-on-secondary-fixed">
              Answer: {block.answer}
            </Text>
          </View>
        </View>
      );

    case 'takeaway':
      return (
        <View className="flex-row items-start gap-space-sm rounded-xl bg-surface-container-high p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-secondary-container">
            <Icon name="lightbulb" size={20} color={colors['on-secondary-container']} />
          </View>
          <View className="flex-1 gap-1">
            <Text variant="label-lg">Key Takeaway</Text>
            <RichText text={block.text} />
          </View>
        </View>
      );

    case 'check':
      return <Check block={block} />;
  }
}

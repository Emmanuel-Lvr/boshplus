import { ScrollView, View } from 'react-native';

import { MONO_FONT } from '@/components/ui/CodeBlock';
import { Text } from '@/components/ui/Text';
import { toBlocks } from '@/lib/reply-blocks';
import { colors } from '@/theme';

/** `**bold**`, `*italic*` and `inline code` inside one line of text. */
function Inline({ text }: { text: string }) {
  const pieces = text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g).filter(Boolean);
  return (
    <Text variant="body-md" style={{ lineHeight: 24 }}>
      {pieces.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <Text key={i} variant="body-md" weight="800">
            {p.slice(2, -2)}
          </Text>
        ) : p.length > 2 && p.startsWith('*') && p.endsWith('*') ? (
          <Text key={i} variant="body-md" style={{ fontStyle: 'italic' }}>
            {p.slice(1, -1)}
          </Text>
        ) : p.startsWith('`') && p.endsWith('`') ? (
          <Text key={i} variant="body-md" style={{ fontFamily: MONO_FONT, fontSize: 13, backgroundColor: colors['surface-container'] }}>
            {` ${p.slice(1, -1)} `}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

/** Renders Ollie's reply: paragraphs, numbered steps, bullets, formulas, bold, inline code and code blocks. */
export function RichText({ text }: { text: string }) {
  return (
    <View className="gap-2.5">
      {toBlocks(text).map((b, i) =>
        b.kind === 'code' ? (
          <View key={i} className="overflow-hidden rounded-xl bg-inverse-surface">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12 }}>
              <Text variant="body-sm" style={{ fontFamily: MONO_FONT, fontSize: 12, lineHeight: 20, color: '#f2efff' }}>
                {b.text}
              </Text>
            </ScrollView>
          </View>
        ) : b.kind === 'heading' ? (
          <Text key={i} variant="label-lg" weight="800" className="pt-1 text-primary">
            {b.text}
          </Text>
        ) : b.kind === 'formula' ? (
          <View key={i} className="my-0.5 rounded-xl bg-surface-container">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 }}>
              <Text variant="body-md" weight="700" selectable style={{ fontSize: 17, lineHeight: 26, textAlign: 'center' }}>
                {b.text}
              </Text>
            </ScrollView>
          </View>
        ) : b.kind === 'rule' ? (
          <View key={i} className="my-0.5 h-px bg-outline-variant" />
        ) : b.kind === 'bullet' && b.step ? (
          <View key={i} className="flex-row items-start gap-2.5">
            <View className="mt-0.5 h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: colors['primary-fixed'] }}>
              <Text variant="label-sm" weight="800" className="text-primary">
                {b.marker}
              </Text>
            </View>
            <View className="min-w-0 flex-1">
              <Inline text={b.text} />
            </View>
          </View>
        ) : b.kind === 'bullet' ? (
          <View key={i} className="flex-row gap-2 pl-1">
            <Text variant="body-md" weight="800" className="text-primary" style={{ lineHeight: 24 }}>
              {b.marker}
            </Text>
            <View className="min-w-0 flex-1">
              <Inline text={b.text} />
            </View>
          </View>
        ) : (
          <Inline key={i} text={b.text} />
        ),
      )}
    </View>
  );
}

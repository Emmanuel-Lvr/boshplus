import { ScrollView, View } from 'react-native';

import { MONO_FONT } from '@/components/ui/CodeBlock';
import { Text } from '@/components/ui/Text';
import { plainMaths } from '@/lib/maths-text';
import { colors } from '@/theme';

type Block =
  | { kind: 'code'; text: string }
  | { kind: 'bullet'; text: string; marker: string }
  | { kind: 'heading'; text: string }
  | { kind: 'rule' }
  | { kind: 'para'; text: string };

/** Splits the tutor's reply into code blocks, headings, dividers, bullet lines and paragraphs. Anything it does not understand stays plain text. */
function toBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const parts = source.replace(/\r\n/g, '\n').split(/```[^\n]*\n?/);
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const code = part.replace(/\n+$/, '');
      if (code.trim()) blocks.push({ kind: 'code', text: code });
      return;
    }
    for (const chunk of part.split(/\n{2,}/)) {
      const lines = chunk.split('\n').filter((l) => l.trim());
      let para: string[] = [];
      const flush = () => {
        if (para.length) blocks.push({ kind: 'para', text: para.join('\n') });
        para = [];
      };
      for (const line of lines) {
        const heading = line.match(/^\s*#{1,6}\s+(.*)$/);
        if (heading) {
          flush();
          blocks.push({ kind: 'heading', text: heading[1].replace(/\*\*/g, '') });
          continue;
        }
        if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
          flush();
          blocks.push({ kind: 'rule' });
          continue;
        }
        const bullet = line.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/);
        if (bullet) {
          flush();
          // Numbered lists keep their numbers; everything else gets a dot.
          blocks.push({ kind: 'bullet', text: bullet[2], marker: /\d/.test(bullet[1]) ? bullet[1] : '•' });
        } else para.push(line.trim());
      }
      flush();
    }
  });
  return blocks;
}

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

/** Renders Ollie's reply: paragraphs, bullets, bold, inline code and code blocks. */
export function RichText({ text }: { text: string }) {
  return (
    <View className="gap-2.5">
      {toBlocks(plainMaths(text)).map((b, i) =>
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
        ) : b.kind === 'rule' ? (
          <View key={i} className="my-0.5 h-px bg-outline-variant" />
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

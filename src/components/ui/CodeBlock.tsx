import { Platform, ScrollView, View } from 'react-native';

import { Text } from './Text';

export type CodeTone = 'plain' | 'comment' | 'keyword' | 'class' | 'fn' | 'parent' | 'builtin';
export type CodeSegment = { text: string; tone?: CodeTone };
/** One source line: `indent` is in 4-space steps; an empty `segments` array renders a blank line. */
export type CodeLine = { indent?: number; segments: CodeSegment[] };

/** Stitch syntax palette on `inverse-surface` (#2e2e46). */
const TONE: Record<CodeTone, { color: string; italic?: boolean; bold?: boolean }> = {
  plain: { color: '#f2efff' },
  comment: { color: '#c5c5d9', italic: true },
  keyword: { color: '#ffdf9a' },
  class: { color: '#dee0ff' },
  fn: { color: '#bbc3ff' },
  parent: { color: '#e8deff' },
  builtin: { color: '#ffdf9a', bold: true },
};

export const MONO_FONT = Platform.select({ ios: 'Menlo', default: 'monospace' });

export function CodeBlock({ lines }: { lines: CodeLine[] }) {
  return (
    <View
      className="overflow-hidden rounded-xl bg-inverse-surface"
      style={{ boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 16 }}>
        <View>
          {lines.map((line, i) => (
            <Text
              key={i}
              variant="body-sm"
              className="text-inverse-on-surface"
              style={{ fontFamily: MONO_FONT, fontSize: 13, lineHeight: 21, paddingLeft: (line.indent ?? 0) * 16 }}
            >
              {line.segments.length === 0
                ? ' '
                : line.segments.map((seg, j) => {
                    const t = TONE[seg.tone ?? 'plain'];
                    return (
                      <Text
                        key={j}
                        variant="body-sm"
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 13,
                          lineHeight: 21,
                          color: t.color,
                          fontStyle: t.italic ? 'italic' : 'normal',
                          fontWeight: t.bold ? '700' : '400',
                        }}
                      >
                        {seg.text}
                      </Text>
                    );
                  })}
            </Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

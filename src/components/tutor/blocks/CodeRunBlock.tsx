import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { CodeText, grammarOf } from '@/components/code/CodeText';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { Ms, Row, T } from '@/components/kit';
import { MONO_FONT } from '@/components/ui/CodeBlock';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import type { TutorBlock } from '@/lib/tutor-blocks';
import type { OutputLine } from '@/studytools/code/runner';

import { Arrive } from './shared';

type Code = Extract<TutorBlock, { kind: 'code' }>;

const INK = '#e8e6ff';
const BAR = '#3d3d5c';

/**
 * Ollie's code, highlighted, with Copy and Run. Run uses the Code Playground's own sandbox (no network, a time limit),
 * which is only started the first time the student taps Run. Nothing runs by itself.
 */
export function CodeRunBlock({ block }: { block: Code }) {
  const [wanted, setWanted] = useState(false);
  const runner = useCodeRunner(block.lang, wanted);
  const [lines, setLines] = useState<OutputLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [runs, setRuns] = useState(0);
  const pending = useRef(false);

  const go = async () => {
    pending.current = false;
    setRunning(true);
    setError(null);
    try {
      const result = await runner.run({ code: block.source, stdin: '' });
      setLines(result.lines);
      setRuns((n) => n + 1);
      if (result.error) setError(`${result.error.name}: ${result.error.message}`);
      else if (result.timedOut) setError('Stopped: it ran for too long.');
      playEvent(result.ok ? 'task.check' : 'action.failed');
    } catch {
      setError('The code could not run. Try again.');
    } finally {
      setRunning(false);
    }
  };

  // The first Run starts the sandbox; the code runs as soon as it is ready.
  useEffect(() => {
    if (pending.current && runner.status === 'ready') void go();
    if (pending.current && runner.status === 'failed') {
      pending.current = false;
      setRunning(false);
      setError(runner.message || 'The code runner could not start. Check your connection the first time.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner.status, wanted]);

  const run = () => {
    haptic.tap();
    if (running) return;
    if (!wanted || runner.status !== 'ready') {
      pending.current = true;
      setWanted(true);
      setRunning(true);
      return;
    }
    void go();
  };

  return (
    <View
      style={{
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: '#2e2e46',
      }}
    >
      {wanted ? runner.host : null}
      <Row
        between
        style={{
          paddingLeft: 14,
          paddingRight: 8,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: BAR,
        }}
      >
        <T k="tag" color="#c9ceff">
          {block.lang.toUpperCase()}
        </T>
        <Row gap={6}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copied ? 'Copied' : 'Copy the code'}
            onPress={() => {
              void Clipboard.setStringAsync(block.source);
              setCopied(true);
              haptic.tap();
              playEvent('clipboard.copy');
            }}
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: BAR,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ms name={copied ? 'check' : 'content_copy'} size={18} color={copied ? '#6ee7b7' : INK} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={running ? 'Running' : 'Run the code'}
            onPress={run}
            style={{
              height: 40,
              paddingHorizontal: 14,
              borderRadius: 12,
              backgroundColor: '#22c55e',
              boxShadow: '0 3px 0 0 #16a34a',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
            }}
          >
            {running ? <ActivityIndicator size="small" color="#052e16" /> : <Ms name="play_arrow" size={20} color="#052e16" fill />}
            <T k="lbl" w="900" color="#052e16">
              Run
            </T>
          </Pressable>
        </Row>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 14 }}>
        <CodeText code={block.source} grammar={grammarOf(block.lang)} size={13} lineHeight={21} selectable />
      </ScrollView>
      {lines || error ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            borderTopWidth: 1,
            borderTopColor: BAR,
            paddingHorizontal: 14,
            paddingVertical: 10,
            gap: 2,
          }}
        >
          <T k="tag" color="#9a9cb5">
            OUTPUT
          </T>
          {(lines ?? []).slice(0, 40).map((l, i) => (
            <Arrive key={`${runs}-${i}`} delay={Math.min(i, 10) * 120}>
              <T size={13} lh={20} color={l.stream === 'err' ? '#ff9db0' : '#6ee7b7'} style={{ fontFamily: MONO_FONT }}>
                {l.text || ' '}
              </T>
            </Arrive>
          ))}
          {lines && !lines.length && !error ? (
            <T size={13} lh={20} color="#9a9cb5" style={{ fontFamily: MONO_FONT }}>
              (nothing printed)
            </T>
          ) : null}
          {error ? (
            <T size={13} lh={20} color="#ff9db0" style={{ fontFamily: MONO_FONT }}>
              {error}
            </T>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

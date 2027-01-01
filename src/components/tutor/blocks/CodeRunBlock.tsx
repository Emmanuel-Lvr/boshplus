import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { CodeText, grammarOf } from '@/components/code/CodeText';
import { useCodeRunner } from '@/components/code/useCodeRunner';
import { Ms, Row, T } from '@/components/kit';
import { MONO_FONT } from '@/components/ui/CodeBlock';
import { parseTrace, tracedPython, type TraceStep } from '@/lib/code-trace';
import { useT } from '@/i18n';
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
  const t = useT();
  const [wanted, setWanted] = useState(false);
  const runner = useCodeRunner(block.lang, wanted);
  const [lines, setLines] = useState<OutputLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [runs, setRuns] = useState(0);
  /** A step-by-step run: its steps and the one on screen. */
  const [trace, setTrace] = useState<{ steps: TraceStep[]; cut: boolean } | null>(null);
  const [at, setAt] = useState(0);
  /** What to do once the sandbox is ready (the first tap starts it). */
  const pending = useRef<'run' | 'step' | null>(null);

  const go = async (mode: 'run' | 'step') => {
    pending.current = null;
    setRunning(true);
    setError(null);
    try {
      const result = await runner.run({ code: mode === 'step' ? tracedPython(block.source) : block.source, stdin: '' });
      if (mode === 'step') {
        setTrace(parseTrace(result.lines));
        setAt(0);
        setLines(null);
      } else {
        setTrace(null);
        setLines(result.lines);
      }
      setRuns((n) => n + 1);
      if (result.error) setError(`${result.error.name}: ${result.error.message}`);
      else if (result.timedOut) setError(t('tc.cd.tooLong'));
      playEvent(result.ok ? 'task.check' : 'action.failed');
    } catch {
      setError(t('tc.cd.failed'));
    } finally {
      setRunning(false);
    }
  };

  // The first Run starts the sandbox; the code runs as soon as it is ready.
  useEffect(() => {
    if (pending.current && runner.status === 'ready') void go(pending.current);
    if (pending.current && runner.status === 'failed') {
      pending.current = null;
      setRunning(false);
      setError(runner.message || t('tc.cd.noRunner'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner.status, wanted]);

  const start = (mode: 'run' | 'step') => {
    haptic.tap();
    if (running) return;
    if (!wanted || runner.status !== 'ready') {
      pending.current = mode;
      setWanted(true);
      setRunning(true);
      return;
    }
    void go(mode);
  };
  const run = () => start('run');
  const step = trace ? trace.steps[Math.min(at, trace.steps.length - 1)] : null;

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
            accessibilityLabel={copied ? t('tutor.copied') : t('tc.cd.copy')}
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
          {block.lang === 'python' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tc.cd.byLine')}
              onPress={() => start('step')}
              style={{ height: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: BAR, flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Ms name="step_into" size={18} color={INK} />
              <T k="lbl" w="900" color={INK}>
                {t('tc.cd.step')}
              </T>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={running ? t('tc.cd.running') : t('tc.cd.runA11y')}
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
              {t('tc.cd.run')}
            </T>
          </Pressable>
        </Row>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 14 }}>
        <View>
          {step && step.line > 0 ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: -14, right: -14, top: (step.line - 1) * 21, height: 21, backgroundColor: 'rgba(124,77,255,0.38)', borderLeftWidth: 3, borderLeftColor: '#b49cff' }} />
          ) : null}
          <CodeText code={block.source} grammar={grammarOf(block.lang)} size={13} lineHeight={21} selectable />
        </View>
      </ScrollView>
      {trace && step ? <Stepper step={step} index={Math.min(at, trace.steps.length - 1)} total={trace.steps.length} cut={trace.cut} error={error} onMove={(i) => setAt(i)} onClose={() => setTrace(null)} /> : null}
      {!trace && (lines || error) ? (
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
            {t('tc.cd.output')}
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
              {t('tc.cd.nothing')}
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

/** The step-by-step panel: which line runs next, the variables now, what has been printed so far, and Back / Next. */
function Stepper({ step, index, total, cut, error, onMove, onClose }: { step: TraceStep; index: number; total: number; cut: boolean; error: string | null; onMove: (i: number) => void; onClose: () => void }) {
  const t = useT();
  const done = step.line === 0;
  return (
    <View accessibilityLiveRegion="polite" style={{ borderTopWidth: 1, borderTopColor: BAR, paddingHorizontal: 14, paddingVertical: 10, gap: 8 }}>
      <Row between>
        <T k="tag" color="#c9ceff">
          {done ? t('tc.cd.finished', { n: total - 1 }) : t(step.fn ? 'tc.cd.atIn' : 'tc.cd.at', { n: index + 1, total: total - 1, line: step.line, fn: step.fn ?? '' })}
        </T>
        <Pressable accessibilityRole="button" accessibilityLabel={t('tc.cd.close')} hitSlop={8} onPress={onClose}>
          <Ms name="close" size={18} color="#9a9cb5" />
        </Pressable>
      </Row>
      {step.vars.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {step.vars.map(([k, v]) => (
            <View key={k} style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: BAR }}>
              <T size={12} lh={18} color={INK} style={{ fontFamily: MONO_FONT }}>{`${k} = ${v}`}</T>
            </View>
          ))}
        </View>
      ) : (
        <T k="sm" color="#9a9cb5">
          {t('tc.cd.noVars')}
        </T>
      )}
      <View style={{ gap: 1 }}>
        <T k="tag" color="#9a9cb5">
          {t('tc.cd.printed')}
        </T>
        {step.out.length ? (
          step.out.slice(-8).map((l, i) => (
            <T key={i} size={13} lh={20} color={l.stream === 'err' ? '#ff9db0' : '#6ee7b7'} style={{ fontFamily: MONO_FONT }}>
              {l.text || ' '}
            </T>
          ))
        ) : (
          <T size={13} lh={20} color="#9a9cb5" style={{ fontFamily: MONO_FONT }}>
            {t('tc.cd.nothingYet')}
          </T>
        )}
        {done && error ? (
          <T size={13} lh={20} color="#ff9db0" style={{ fontFamily: MONO_FONT }}>
            {error}
          </T>
        ) : null}
        {done && cut ? (
          <T k="sm" color="#9a9cb5">
            {t('tc.cd.cut')}
          </T>
        ) : null}
      </View>
      <Row gap={8}>
        <StepButton icon="skip_previous" label={t('tc.cd.back')} disabled={index === 0} onPress={() => onMove(index - 1)} />
        <StepButton icon="skip_next" label={done ? t('tc.an.restart') : t('tc.cd.nextLine')} primary onPress={() => onMove(done ? 0 : index + 1)} />
      </Row>
    </View>
  );
}

function StepButton({ icon, label, disabled, primary, onPress }: { icon: string; label: string; disabled?: boolean; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ flex: primary ? 2 : 1, height: 40, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: primary ? '#7c4dff' : BAR, opacity: disabled ? 0.45 : 1 }}
    >
      <Ms name={icon} size={18} color="#ffffff" />
      <T k="lbl" w="900" color="#ffffff">
        {label}
      </T>
    </Pressable>
  );
}

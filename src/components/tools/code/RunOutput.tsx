import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, Text as RNText, TextInput, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { images } from '@/assets';
import { MONO } from '@/components/code/CodeEditor';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { OllieSays, Quiet, toolInk } from '@/components/tools/ToolKit';
import { PopIn, Reveal } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { playEvent } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import type { Explained } from '@/studytools/code/explain';
import type { LanguageId } from '@/studytools/code/languages';
import type { RunResult, TableResult } from '@/studytools/code/runner';
import { languageName } from '@/studytools/code/words';
import { FONT_SCALE_CAP } from '@/theme';

import { OutputCard, SoftBtn, Stamp } from './parts';

type TextLanguage = Exclude<LanguageId, 'web'>;

const PRINT_WORD: Record<TextLanguage, string> = { python: 'print()', javascript: 'console.log()', c: 'printf()', cpp: 'cout', sql: 'SELECT' };

/** The lines a program printed, arriving one after another. */
export function Printed({ lines, play = true }: { lines: RunResult['lines']; play?: boolean }) {
  const calm = useReducedMotion() || !play;
  // Quick for a long program: nobody should wait for fifty lines to walk in.
  const step = Math.min(160, 1100 / Math.max(1, lines.length));
  return (
    <View>
      {lines.map((l, i) => (
        <Animated.View key={i} entering={calm || i > 40 ? undefined : FadeIn.delay(i * step).duration(20)}>
          <RNText selectable maxFontSizeMultiplier={1.3} style={{ fontFamily: MONO, fontWeight: '700', fontSize: 16, lineHeight: 25, color: l.stream === 'err' ? kp().roseInk : kp().text }}>
            {l.text === '' ? ' ' : l.text}
          </RNText>
        </Animated.View>
      ))}
    </View>
  );
}

/** The rows a SELECT returned, sliding sideways when they are wider than the card. */
export function ResultTable({ table }: { table: TableResult }) {
  const t = useT();
  const p = kp();
  const widths = table.columns.map((c, i) => Math.min(24, Math.max(c.length, ...table.rows.map((r) => String(r[i] ?? 'NULL').length), 3)) * 9 + 22);
  const cell = (text: string, i: number, head: boolean, shaded: boolean) => (
    <View key={i} style={{ width: widths[i], paddingHorizontal: 11, paddingVertical: 8, backgroundColor: head ? '#7c4dff' : shaded ? soft().wash : 'transparent' }}>
      <RNText numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontFamily: MONO, fontSize: 14, lineHeight: 19, fontWeight: '700', color: head ? '#ffffff' : text === 'NULL' ? p.sub : p.text }}>
        {text}
      </RNText>
    </View>
  );
  return (
    <View style={{ gap: 6 }}>
      <View style={{ borderRadius: 14, overflow: 'hidden', alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: soft().track }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <Row>{table.columns.map((c, i) => cell(c, i, true, false))}</Row>
            {table.rows.map((r, ri) => (
              <Row key={ri} style={{ backgroundColor: p.card }}>
                {table.columns.map((_, ci) => cell(r[ci] === null || r[ci] === undefined ? 'NULL' : String(r[ci]), ci, false, ri % 2 === 1))}
              </Row>
            ))}
          </View>
        </ScrollView>
      </View>
      <T size={14} lh={19} w="700" color={p.sub}>
        {table.truncated ? t('tl.code.rowsCut', { n: table.rows.length, total: table.total }) : table.total === 1 ? t('tl.code.rows1') : t('tl.code.rows', { n: table.total })}
      </T>
    </View>
  );
}

/** One quiet line saying how the program was run here; a tap gives the details (C and C++). */
function HowItRan({ notes }: { notes: string[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (notes.length === 0) return null;
  return (
    <View style={{ marginTop: 6 }}>
      <Quiet label={t('tl.code.howRan')} icon={open ? 'expand_less' : 'expand_more'} onPress={() => setOpen((v) => !v)} />
      {open
        ? notes.map((n) => (
            <T key={n} size={14} lh={20} w="700" color={kp().sub} style={{ marginBottom: 6 }}>
              {n}
            </T>
          ))
        : null}
    </View>
  );
}

export type OutputState = 'before' | 'getting' | 'running' | 'done' | 'failed';

/** The white card under the code: what the program printed, or what it is waiting for. */
export function ProgramOutput({ language, state, progress, result, notes, limits, onSlow, slowing }: { language: TextLanguage; state: OutputState; /** How much of the language is downloaded, 0 to 1. */ progress: number | null; result: RunResult | null; notes: string[]; limits?: string; /** Offered once a program that can be slowed down has finished. */ onSlow?: () => void; /** The slow run is being made. */ slowing?: boolean }) {
  const t = useT();
  const p = kp();
  const c = toolInk();
  const lang = useSettingsStore((s) => s.language);
  const [copied, setCopied] = useState(false);
  const name = languageName(language, lang);
  const said = (text: string) => (
    <T size={15} lh={22} w="700" color={p.sub} accessibilityLiveRegion="polite" style={{ paddingVertical: 6 }}>
      {text}
    </T>
  );
  const tables = result?.tables ?? [];
  const lines = result?.lines ?? [];
  const nothing = state === 'done' && result?.ok && lines.length === 0 && tables.length === 0;
  const stopped = result?.timedOut || result?.error?.name === 'Stopped';
  const corner =
    state === 'running' ? <Stamp label={t('tl.code.running')} color={p.sub} /> : state === 'done' && result?.ok ? <PopIn delay={Math.min(900, lines.length * 160)}><Stamp icon="check_circle" label={t('tl.code.finished')} color={c.ok} /></PopIn> : state === 'done' && stopped ? <Stamp label={t('tl.code.stopped')} color={p.sub} /> : null;
  return (
    <>
      <OutputCard title={t('tl.code.output')} right={corner} style={{ marginTop: 16, minHeight: state === 'done' && !nothing ? 0 : 108 }}>
        {state === 'before' ? (
          <>
            {said(t('tl.code.before'))}
            {limits ? said(limits) : null}
          </>
        ) : null}
        {state === 'getting' ? said(progress === null ? t('tl.code.getting', { name }) : t('tl.code.gettingPct', { name, n: Math.round(progress * 100) })) : null}
        {state === 'failed' ? (
          <T size={15} lh={22} w="700" color={c.no} accessibilityRole="alert" style={{ paddingVertical: 6 }}>
            {t('tl.code.noStart', { name })}
          </T>
        ) : null}
        {state === 'done' && result ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
            {tables.map((table, i) => (
              <ResultTable key={i} table={table} />
            ))}
            {lines.length > 0 ? <Printed key={result.ms} lines={lines} /> : null}
            {nothing ? said(language === 'sql' ? t('tl.code.nothingSql') : t('tl.code.nothing', { word: PRINT_WORD[language] })) : null}
          </View>
        ) : null}
        {state === 'done' ? <HowItRan notes={notes} /> : null}
      </OutputCard>
      {state === 'done' && (onSlow || lines.length > 0) ? (
        <Row gap={12} style={{ marginTop: 14 }}>
          {onSlow ? <SoftBtn icon="slow_motion_video" label={t('tl.code.slowBtn')} onPress={onSlow} disabled={slowing} /> : null}
          {lines.length > 0 ? (
            <SoftBtn
              icon={copied ? 'check' : 'content_copy'}
              label={t(copied ? 'tl.code.copied' : 'tl.code.copy')}
              onPress={() => {
                void Clipboard.setStringAsync(lines.map((l) => l.text).join('\n'));
                playEvent('clipboard.copy');
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            />
          ) : null}
        </Row>
      ) : null}
    </>
  );
}

/** What the bug on the line means, in plain words, and the way to it. */
export function BugCard({ line, explained, cantRun, onFix, onAsk }: { line?: number; explained: Explained; cantRun?: boolean; onFix?: () => void; onAsk: () => void }) {
  const t = useT();
  const c = toolInk();
  return (
    <Reveal style={{ marginTop: 16 }}>
      <View accessibilityRole="alert" style={{ borderRadius: 20, padding: 16, backgroundColor: c.noBg, marginBottom: 4, boxShadow: `0 4px 0 0 ${c.noLip}` }}>
        <T size={20} lh={26} w="900" color={c.no} accessibilityRole="header">
          {cantRun ? t('tl.code.cantHere') : line ? t('tl.code.bugOn', { n: line }) : t('tl.code.bug')}
        </T>
        <T size={16} lh={23} w="700" color={c.no} style={{ marginTop: 4 }}>
          {explained.text}
        </T>
        {explained.raw && explained.raw !== explained.text ? (
          <RNText selectable maxFontSizeMultiplier={1.2} style={{ marginTop: 8, fontFamily: MONO, fontSize: 14, lineHeight: 20, color: c.no }}>
            {explained.raw}
          </RNText>
        ) : null}
        <Row gap={10} style={{ marginTop: 14 }}>
          {onFix && line ? <Btn flex tone="wrong" label={t('tl.code.fixLine', { n: line })} onPress={onFix} /> : null}
          <Btn flex tone="white" label={t('tl.code.askBug')} onPress={onAsk} />
        </Row>
      </View>
    </Reveal>
  );
}

/** Ollie, after stopping a loop that would never have ended. */
export function EndlessCard({ seconds, name }: { seconds: number; name: string | null }) {
  const t = useT();
  const c = toolInk();
  return (
    <Reveal style={{ marginTop: 20 }}>
      <View accessibilityRole="alert" style={{ borderRadius: 20, padding: 16, gap: 4, backgroundColor: c.goldBg, marginBottom: 4, boxShadow: `0 4px 0 0 ${c.goldLip}` }}>
        <Row gap={14}>
          <Image source={images.oops} contentFit="contain" style={{ width: 76, height: 90 }} accessible={false} accessibilityIgnoresInvertColors />
          <View style={{ flex: 1, gap: 4 }}>
            <T size={20} lh={26} w="900" color={c.goldInk} accessibilityRole="header">
              {t('tl.code.endless')}
            </T>
            <T size={16} lh={22} w="700" color={c.goldInk}>
              {name ? t('tl.code.endlessWhy', { s: seconds, name }) : t('tl.code.endlessAny', { s: seconds })}
            </T>
          </View>
        </Row>
      </View>
    </Reveal>
  );
}

/** Said once the bug a student was chasing has jumped off. */
export const BugGone = () => {
  const t = useT();
  return (
    <Reveal style={{ marginTop: 20 }}>
      <OllieSays picture={images.celebrate} text={t('tl.code.bugGone')} />
    </Reveal>
  );
};

/** The answers a program asks for, one on each line. Shown only when the code asks a question. */
export function AnswersCard({ language, value, onChange, onFocus, onBlur }: { language: TextLanguage; value: string; onChange: (text: string) => void; onFocus: () => void; onBlur: () => void }) {
  const t = useT();
  const p = kp();
  const word = language === 'python' ? 'input()' : language === 'javascript' ? 'prompt()' : language === 'c' ? 'scanf()' : 'cin';
  return (
    <View style={{ marginTop: 16, borderRadius: 20, padding: 14, gap: 6, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
      <T size={16} lh={21} w="900">
        {t('tl.code.asks', { word })}
      </T>
      <T size={14} lh={20} w="700" color={p.sub}>
        {t('tl.code.asksNote')}
      </T>
      <TextInput
        maxFontSizeMultiplier={FONT_SCALE_CAP.input}
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        multiline
        placeholder={t('tl.code.answers')}
        placeholderTextColor={p.sub}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        accessibilityLabel={t('tl.code.answersA11y')}
        style={{ fontFamily: MONO, fontSize: 16, lineHeight: 23, minHeight: 50, maxHeight: 110, color: p.text, backgroundColor: soft().page, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: 'top' }}
      />
    </View>
  );
}

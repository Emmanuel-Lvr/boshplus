import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { Reveal, SheetIn } from '@/components/ui/motion';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pagesLabel, type ScanDoc, type ScanQuestion, type ScanStep } from '@/smartscan/api';
import { colors } from '@/theme';

import { MathText } from './MathText';

/* ------------------------------------------------------------------------------------------------ reader modes */

export type ReaderMode = 'original' | 'questions' | 'ask';

const MODES: { id: ReaderMode; label: string; icon: string }[] = [
  { id: 'original', label: 'Original', icon: 'picture_as_pdf' },
  { id: 'questions', label: 'Questions', icon: 'format_list_numbered' },
  { id: 'ask', label: 'Ask AI', icon: 'auto_awesome' },
];

export function ModeSwitch({ value, onChange }: { value: ReaderMode; onChange: (m: ReaderMode) => void }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel="Reader mode" className="flex-row gap-1 rounded-2xl bg-surface-container p-1">
      {MODES.map((m) => {
        const on = m.id === value;
        const tint = on ? (m.id === 'ask' ? colors.tertiary : colors.primary) : colors['on-surface-variant'];
        return (
          <Pressable
            key={m.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={m.label}
            onPress={() => onChange(m.id)}
            className={`h-10 flex-1 flex-row items-center justify-center gap-1 rounded-xl ${on ? 'bg-surface-container-lowest' : ''}`}
            style={on ? { boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : undefined}
          >
            <Icon name={m.icon} size={18} color={tint} />
            <Text variant="label-md" weight={on ? '900' : '800'} style={{ color: tint }}>
              {m.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ the introduction */

function Point({ icon, tint, bg, title, body }: { icon: string; tint: string; bg: string; title: string; body: string }) {
  return (
    <View className="flex-row items-start gap-3">
      <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: bg }}>
        <Icon name={icon} size={22} color={tint} />
      </View>
      <View className="flex-1">
        <Text variant="body-md" weight="900" className="text-on-surface">
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {body}
        </Text>
      </View>
    </View>
  );
}

/** The first time a student taps "Extract all questions": what SmartScan does, and that the PDF stays the source. */
export function IntroSheet({ visible, onStart, onClose, busy }: { visible: boolean; onStart: () => void; onClose: () => void; busy: boolean }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} className="flex-1 justify-end" style={{ backgroundColor: 'rgba(25,25,48,0.55)' }}>
        <SheetIn>
          <Pressable accessibilityRole="none" onPress={() => {}} className="gap-3.5 rounded-t-[28px] bg-surface px-4 pb-8 pt-5">
            <View className="h-[5px] w-10 self-center rounded-full bg-outline-variant" />
            <View className="flex-row items-center gap-3" accessibilityRole="header">
              <Image source={images.tutorAvatar} style={{ width: 56, height: 56, borderRadius: 28 }} contentFit="cover" />
              <View className="flex-1">
                <Text variant="label-md" weight="900" className="tracking-widest text-primary">
                  NEW · SMARTSCAN
                </Text>
                <Text variant="headline-md" className="text-on-surface">
                  Turn this paper into questions
                </Text>
              </View>
            </View>
            <Point icon="document_scanner" tint={colors.primary} bg={colors['primary-fixed']} title="Reads typed and scanned pages" body="Including maths, tables and diagrams." />
            <Point icon="format_list_numbered" tint={colors.tertiary} bg={colors['tertiary-fixed']} title="Splits it into numbered questions" body="Sections, parts (a), (b), marks and pages, word for word." />
            <Point icon="link" tint={colors.secondary} bg={colors['secondary-fixed']} title="Every question links to its page" body="The original PDF stays the source. Nothing is rewritten." />
            <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container px-3 py-2.5">
              <Icon name="bolt" size={20} color={colors.primary} />
              <Text variant="body-sm" className="flex-1 text-on-surface">
                Each paper is scanned once for everyone. If another student already did it, the questions open straight away.
              </Text>
            </View>
            <TactileButton label={busy ? 'Starting…' : 'Extract all questions'} leadingIcon="document_scanner" onPress={onStart} disabled={busy} fullWidth />
            <Pressable accessibilityRole="button" onPress={onClose} className="h-12 items-center justify-center">
              <Text variant="label-lg" weight="900" className="text-on-surface-variant">
                Not now
              </Text>
            </Pressable>
          </Pressable>
        </SheetIn>
      </Pressable>
    </Modal>
  );
}

/* ------------------------------------------------------------------------------------------------ progress */

const STEPS: { id: ScanStep | 'done'; label: string }[] = [
  { id: 'analysing', label: 'Analysing PDF' },
  { id: 'text', label: 'Extracting text' },
  { id: 'ocr', label: 'Recognising scanned pages' },
  { id: 'questions', label: 'Detecting questions' },
  { id: 'diagrams', label: 'Identifying diagrams' },
  { id: 'structuring', label: 'Structuring the questions' },
  { id: 'saving', label: 'Saving' },
];

/** How far along the scan is, 0..100: reading pages is most of the work; finding questions is the last fifth. */
export function scanPercent(doc: ScanDoc): number {
  if (doc.status === 'queued') return 2;
  const total = doc.pagesTotal ?? 0;
  const read = total ? Math.min(1, (doc.pagesDone + doc.pagesFailed.length) / total) : 0;
  if (doc.status === 'reading') return Math.round(5 + read * 70);
  if (doc.status === 'structuring') return ({ questions: 80, diagrams: 86, structuring: 90, saving: 97 } as Record<string, number>)[doc.step ?? 'structuring'] ?? 88;
  return 100;
}

function stepIndex(doc: ScanDoc): number {
  if (doc.status === 'queued') return -1;
  if (doc.status === 'reading') return doc.step === 'ocr' ? 2 : doc.step === 'text' ? 1 : 0;
  const i = STEPS.findIndex((s) => s.id === doc.step);
  return i >= 3 ? i : 3;
}

export function ScanProgress({ doc, onKeepReading }: { doc: ScanDoc; onKeepReading: () => void }) {
  const at = stepIndex(doc);
  const pct = scanPercent(doc);
  const typed = doc.pagesTotal !== null ? Math.max(0, doc.pagesTotal - doc.pagesScanned) : null;
  return (
    <View className="flex-1 gap-3.5 px-4 pb-6 pt-2">
      <View className="items-center gap-1.5">
        <AnimatedOllie move="reading" height={120} accessibilityLabel="Professor Ollie reading the paper" />
        <Text variant="headline-md" className="text-center text-on-surface" accessibilityRole="header">
          {doc.status === 'queued' ? 'Waiting for a reader' : 'Reading your paper'}
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          {doc.status === 'queued'
            ? 'Your paper is next in line. This usually starts within a few minutes.'
            : doc.pagesTotal
              ? `${doc.pagesTotal} pages${doc.pagesScanned ? `: ${typed} typed, ${doc.pagesScanned} scanned` : ''}. Typed pages are read directly; only scans go through OCR.`
              : 'Typed pages are read directly; only scanned pages go through OCR.'}
        </Text>
      </View>
      <View accessibilityRole="progressbar" accessibilityLabel="Extracting questions" accessibilityValue={{ min: 0, max: 100, now: pct }} className="gap-1.5">
        <View className="flex-row justify-between">
          <Text variant="label-lg" weight="900" className="text-on-surface">
            {pct}%
          </Text>
          {doc.status === 'reading' && doc.pagesTotal ? (
            <Text variant="label-md" className="text-on-surface-variant">
              {doc.pagesDone + doc.pagesFailed.length} of {doc.pagesTotal} pages
            </Text>
          ) : null}
        </View>
        <ProgressBar value={pct} height={12} color={colors['primary-container']} trackColor={colors['surface-container-high']} />
      </View>
      <View className="overflow-hidden rounded-[20px] border border-outline-variant bg-surface-container-lowest">
        {STEPS.map((s, i) => {
          const done = i < at;
          const now = i === at;
          return (
            <View key={s.id} className={`min-h-11 flex-row items-center gap-2.5 px-3.5 py-1.5 ${i < STEPS.length - 1 ? 'border-b border-surface-container' : ''} ${now ? 'bg-surface-container-low' : ''}`}>
              <Icon name={done ? 'check_circle' : now ? 'progress_activity' : 'radio_button_unchecked'} size={22} color={done ? '#15803d' : now ? colors['primary-container'] : colors.outline} />
              <Text variant="body-md" weight={now ? '900' : '800'} className={`flex-1 ${done || now ? 'text-on-surface' : 'text-on-surface-variant'}`}>
                {s.label}
              </Text>
              {now && s.id === 'ocr' && doc.pagesTotal ? (
                <Text variant="label-md" className="text-primary">
                  page {Math.min(doc.pagesDone + doc.pagesFailed.length + 1, doc.pagesTotal)} of {doc.pagesTotal}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
      <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container px-3 py-2.5">
        <Icon name="schedule" size={20} color={colors.primary} />
        <Text variant="body-sm" className="flex-1 text-on-surface">
          You can keep reading. This screen updates by itself, and the questions stay saved for next time.
        </Text>
      </View>
      <View className="flex-1" />
      <TactileButton label="Keep reading the PDF" tone="soft" leadingIcon="picture_as_pdf" onPress={onKeepReading} fullWidth />
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ questions */

export function StatusLine({ status }: { status: ScanQuestion['status'] }) {
  if (status === 'checked') {
    return (
      <View className="flex-row items-center gap-1">
        <Icon name="verified" size={16} color="#15803d" />
        <Text variant="label-md" weight="800" style={{ color: '#15803d' }}>
          Checked by BoshPlus
        </Text>
      </View>
    );
  }
  return (
    <View className="flex-row items-center gap-1">
      <Icon name="pending" size={16} color={colors.secondary} />
      <Text variant="label-md" weight="800" style={{ color: colors.secondary }}>
        Not checked yet · compare with the page if something looks off
      </Text>
    </View>
  );
}

export function NumberChip({ number }: { number: string | null }) {
  return (
    <View className="h-8 min-w-8 items-center justify-center rounded-[10px] bg-primary-fixed px-2">
      <Text variant="label-lg" weight="900" style={{ color: colors['on-primary-fixed'] }}>
        {number ?? '?'}
      </Text>
    </View>
  );
}

export function marksLabel(marks: number | null): string {
  return marks === null ? 'Marks not shown' : `${marks} mark${marks === 1 ? '' : 's'}`;
}

/** One question in the list: number, marks, page, text, parts, diagrams and whether it was checked. */
export function QuestionCard({ question, onOpen, onPage, index = 0 }: { question: ScanQuestion; onOpen: () => void; onPage: (page: number) => void; index?: number }) {
  const ink = colors['on-surface'];
  return (
    <Reveal index={Math.min(index, 8)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Question ${question.number ?? ''}, ${marksLabel(question.marks)}. Open the details`}
        onPress={onOpen}
        className="gap-2 rounded-[18px] border border-outline-variant bg-surface-container-lowest p-3.5 active:opacity-90"
      >
        <View className="flex-row items-center gap-2">
          <NumberChip number={question.number} />
          <View className="flex-1" />
          <Text variant="label-md" className="text-on-surface-variant">
            {marksLabel(question.marks)}
          </Text>
          <Pressable accessibilityRole="link" accessibilityLabel={`Open page ${question.pageStart}`} hitSlop={10} onPress={() => onPage(question.pageStart)} className="flex-row items-center gap-0.5">
            <Icon name="description" size={16} color={colors.primary} />
            <Text variant="label-md" weight="800" className="text-primary">
              {pagesLabel(question)}
            </Text>
          </Pressable>
        </View>
        <MathText text={question.text} math={question.hasMath} variant="body-lg" color={ink} />
        {question.parts.length ? (
          <View className="gap-1.5 border-l-[3px] border-primary-fixed pl-2.5">
            {question.parts.map((p) => (
              <View key={p.label} className="flex-row gap-2">
                <Text variant="body-md" weight="900" className="text-primary">
                  ({p.label})
                </Text>
                <View className="flex-1">
                  <MathText text={p.text} math={question.hasMath} variant="body-md" color={ink} />
                </View>
                {p.marks !== null ? (
                  <Text variant="label-md" className="text-on-surface-variant">
                    {p.marks}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
        {question.assets.length ? (
          <View className="flex-row items-center gap-2.5 rounded-xl bg-surface-container-low p-2">
            <View className="h-10 w-14 items-center justify-center overflow-hidden rounded-md border border-outline-variant bg-surface-container-lowest">
              {question.assets[0].url ? <Image source={{ uri: question.assets[0].url }} style={{ width: 56, height: 40 }} contentFit="cover" /> : <Icon name={question.assets[0].kind === 'table' ? 'table_chart' : 'image'} size={22} color={colors['on-surface-variant']} />}
            </View>
            <Text variant="label-md" weight="800" className="flex-1 text-on-surface">
              {question.assets[0].caption ?? (question.assets[0].kind === 'table' ? 'Table' : 'Diagram')} · page {question.assets[0].page}
              {question.assets.length > 1 ? ` · +${question.assets.length - 1} more` : ''}
            </Text>
            <Icon name="open_in_full" size={20} color={colors.primary} />
          </View>
        ) : null}
        <StatusLine status={question.status} />
      </Pressable>
    </Reveal>
  );
}

/* ------------------------------------------------------------------------------------------------ states */

export function ScanState({ image, title, body, children }: { image: number; title: string; body: string; children?: ReactNode }) {
  return (
    <View className="flex-1 gap-3.5 px-4 pb-6 pt-4" accessibilityLiveRegion="polite">
      <View className="items-center gap-1.5">
        <Image source={image} style={{ width: 112, height: 112 }} contentFit="contain" />
        <Text variant="headline-md" className="text-center text-on-surface" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          {body}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** Which pages were read and which could not be: green and red tiles. */
export function PageTiles({ total, failed }: { total: number; failed: number[] }) {
  return (
    <View className="flex-row flex-wrap gap-1.5" accessibilityLabel={`${total - failed.length} of ${total} pages read. Not read: ${failed.join(', ')}`}>
      {Array.from({ length: total }, (_, i) => i + 1).map((p) => {
        const bad = failed.includes(p);
        return (
          <View key={p} className="h-11 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: bad ? colors['error-container'] : '#dcfce7', borderWidth: bad ? 2 : 0, borderColor: colors.error }}>
            <Text variant="label-md" weight="900" style={{ color: bad ? colors['on-error-container'] : '#15803d' }}>
              {p}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export const listPages = (pages: number[]) => (pages.length === 1 ? `page ${pages[0]}` : `pages ${pages.slice(0, -1).join(', ')} and ${pages[pages.length - 1]}`);

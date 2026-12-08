import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { MascotImage } from '@/components/ollie/MascotImage';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { Bar, Btn, Col, Ico, K, KCard, KPill, List, Ms, Note, Rise, Row, RowI, Seg, T, kp, type Tone } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { SheetIn } from '@/components/ui/motion';
import { useSheetSound } from '@/hooks/use-sound';
import { pagesLabel, type ScanDoc, type ScanQuestion, type ScanStep } from '@/smartscan/api';

import { MathText } from './MathText';

/* ------------------------------------------------------------------------------------------------ reader modes */

export type ReaderMode = 'original' | 'questions' | 'ask';

const MODES: { id: ReaderMode; label: string; icon: string }[] = [
  { id: 'original', label: 'Original', icon: 'picture_as_pdf' },
  { id: 'questions', label: 'Questions', icon: 'format_list_numbered' },
  { id: 'ask', label: 'Ask AI', icon: 'auto_awesome' },
];

export function ModeSwitch({ value, onChange }: { value: ReaderMode; onChange: (m: ReaderMode) => void }) {
  return <Seg accessibilityLabel="Reader mode" items={MODES.map((m) => ({ key: m.id, label: m.label, icon: m.icon }))} value={value} onChange={onChange} />;
}

/* ------------------------------------------------------------------------------------------------ the introduction */

function Point({ icon, art, tone, title, body }: { icon: string; art?: ArtName; tone: Tone; title: string; body: string }) {
  return (
    <Row gap={12} top>
      {art ? <ArtIcon name={art} size={44} /> : <Ico tone={tone} icon={icon} />}
      <Col f1>
        <T w="800">{title}</T>
        <T k="sm" color={kp().sub}>
          {body}
        </T>
      </Col>
    </Row>
  );
}

/** The first time a student taps "Extract all questions": what SmartScan does, and that the PDF stays the source. */
export function IntroSheet({ visible, onStart, onClose, busy }: { visible: boolean; onStart: () => void; onClose: () => void; busy: boolean }) {
  useSheetSound(visible);
  const p = kp();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: p.scrim }}>
        <SheetIn>
          <Pressable accessibilityRole="none" onPress={() => {}} style={{ gap: 14, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, paddingHorizontal: 20, paddingBottom: 32, paddingTop: 10 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.field }} />
            <Row gap={12} accessibilityRole="header">
              <Image source={images.tutorAvatar} style={{ width: 56, height: 56, borderRadius: 28 }} contentFit="cover" />
              <Col f1>
                <T k="tag" color={p.violetInk}>
                  NEW · SMARTSCAN
                </T>
                <T k="h2">Turn this paper into questions</T>
              </Col>
            </Row>
            <Point icon="document_scanner" art="scan-multiple" tone="blue" title="Reads typed and scanned pages" body="Including maths, tables and diagrams." />
            <Point icon="format_list_numbered" art="scan-notes" tone="violet" title="Splits it into numbered questions" body="Sections, parts (a), (b), marks and pages, word for word." />
            <Point icon="link" art="ask-related" tone="gold" title="Every question links to its page" body="The original PDF stays the source. Nothing is rewritten." />
            <Note icon="bolt" iconColor={p.primary}>
              Each paper is scanned once for everyone. If another student already did it, the questions open straight away.
            </Note>
            <Btn label={busy ? 'Starting…' : 'Extract all questions'} icon="document_scanner" onPress={onStart} disabled={busy} />
            <Btn tone="ghost" label="Not now" onPress={onClose} />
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
  const p = kp();
  const at = stepIndex(doc);
  const pct = scanPercent(doc);
  const typed = doc.pagesTotal !== null ? Math.max(0, doc.pagesTotal - doc.pagesScanned) : null;
  return (
    <View style={{ flex: 1, gap: 14, paddingHorizontal: 16, paddingBottom: 24, paddingTop: 8 }}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <AnimatedOllie move="reading" height={120} accessibilityLabel="Professor Ollie reading the paper" />
        <T k="h2" center accessibilityRole="header">
          {doc.status === 'queued' ? 'Waiting for a reader' : 'Reading your paper'}
        </T>
        <T center color={p.sub}>
          {doc.status === 'queued'
            ? 'Your paper is next in line. This usually starts within a few minutes.'
            : doc.pagesTotal
              ? `${doc.pagesTotal} pages${doc.pagesScanned ? `: ${typed} typed, ${doc.pagesScanned} scanned` : ''}. Typed pages are read directly; only scans go through OCR.`
              : 'Typed pages are read directly; only scanned pages go through OCR.'}
        </T>
      </View>
      <View accessibilityRole="progressbar" accessibilityLabel="Extracting questions" accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ gap: 6 }}>
        <Row between>
          <T k="num">{pct}%</T>
          {doc.status === 'reading' && doc.pagesTotal ? (
            <T k="lbl" color={p.sub}>
              {doc.pagesDone + doc.pagesFailed.length} of {doc.pagesTotal} pages
            </T>
          ) : null}
        </Row>
        <Bar thick value={pct} />
      </View>
      <List>
        {STEPS.map((s, i) => {
          const done = i < at;
          const now = i === at;
          return (
            <RowI key={s.id} last={i === STEPS.length - 1} minHeight={44} bg={now ? p.tint : undefined}>
              <Ms name={done ? 'check_circle' : now ? 'progress_activity' : 'radio_button_unchecked'} fill={done} size={22} color={done ? K.mint : now ? K.blue : p.mute} />
              <T w={now ? '900' : '800'} color={done || now ? p.text : p.sub} style={{ flex: 1 }}>
                {s.label}
              </T>
              {now && s.id === 'ocr' && doc.pagesTotal ? (
                <T k="lbl" color={p.primary}>
                  page {Math.min(doc.pagesDone + doc.pagesFailed.length + 1, doc.pagesTotal)} of {doc.pagesTotal}
                </T>
              ) : null}
            </RowI>
          );
        })}
      </List>
      <Note icon="schedule" iconColor={p.primary}>
        You can keep reading. This screen updates by itself, and the questions stay saved for next time.
      </Note>
      <View style={{ flex: 1 }} />
      <Btn label="Keep reading the PDF" tone="soft" icon="picture_as_pdf" onPress={onKeepReading} />
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ questions */

export function StatusLine({ status }: { status: ScanQuestion['status'] }) {
  if (status === 'checked') return <KPill tone="mint" icon="verified" label="Checked by BoshPlus" style={{ alignSelf: 'flex-start' }} />;
  return (
    <Row gap={4} top>
      <Ms name="pending" size={16} color={kp().goldInk} />
      <T k="lbl" color={kp().goldInk} style={{ flex: 1 }}>
        Not checked yet · compare with the page if something looks off
      </T>
    </Row>
  );
}

export function NumberChip({ number }: { number: string | null }) {
  return (
    <Ico size="sm" tone="violet">
      <T k="lbl" color={kp().violetInk}>
        {number ?? '?'}
      </T>
    </Ico>
  );
}

export function marksLabel(marks: number | null): string {
  return marks === null ? 'Marks not shown' : `${marks} mark${marks === 1 ? '' : 's'}`;
}

/** One question in the list: number, marks, page, text, parts, diagrams and whether it was checked. */
export function QuestionCard({ question, onOpen, onPage, index = 0 }: { question: ScanQuestion; onOpen: () => void; onPage: (page: number) => void; index?: number }) {
  const p = kp();
  const ink = p.text;
  return (
    <Rise delay={Math.min(index, 8) * 40}>
      <KCard onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Question ${question.number ?? ''}, ${marksLabel(question.marks)}. Open the details`} style={{ gap: 10 }}>
        <Row gap={8}>
          <NumberChip number={question.number} />
          <View style={{ flex: 1 }} />
          <KPill tone="grey" label={marksLabel(question.marks)} />
          <Pressable accessibilityRole="link" accessibilityLabel={`Open page ${question.pageStart}`} hitSlop={10} onPress={() => onPage(question.pageStart)} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Ms name="picture_as_pdf" size={16} color={p.primary} />
            <T k="lbl" color={p.primary}>
              {pagesLabel(question)}
            </T>
          </Pressable>
        </Row>
        <MathText text={question.text} math={question.hasMath} variant="body-lg" color={ink} />
        {question.parts.length ? (
          <View style={{ gap: 6, borderLeftWidth: 3, borderLeftColor: p.violetBg, paddingLeft: 10 }}>
            {question.parts.map((part) => (
              <Row key={part.label} gap={8} top>
                <T w="900" color={p.violetInk}>
                  ({part.label})
                </T>
                <View style={{ flex: 1 }}>
                  <MathText text={part.text} math={question.hasMath} variant="body-md" color={ink} />
                </View>
                {part.marks !== null ? (
                  <T k="lbl" color={p.sub}>
                    {part.marks}
                  </T>
                ) : null}
              </Row>
            ))}
          </View>
        ) : null}
        {question.assets.length ? (
          <Row gap={10} style={{ borderRadius: 14, backgroundColor: p.halo, padding: 8 }}>
            <View style={{ width: 56, height: 40, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 8, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card }}>
              {question.assets[0].url ? <Image source={{ uri: question.assets[0].url }} style={{ width: 56, height: 40 }} contentFit="cover" /> : <Ms name={question.assets[0].kind === 'table' ? 'table_chart' : 'image'} size={22} color={p.sub} />}
            </View>
            <T k="lbl" style={{ flex: 1 }}>
              {question.assets[0].caption ?? (question.assets[0].kind === 'table' ? 'Table' : 'Diagram')} · page {question.assets[0].page}
              {question.assets.length > 1 ? ` · +${question.assets.length - 1} more` : ''}
            </T>
            <Ms name="open_in_full" size={20} color={p.primary} />
          </Row>
        ) : null}
        <StatusLine status={question.status} />
      </KCard>
    </Rise>
  );
}

/* ------------------------------------------------------------------------------------------------ states */

export function ScanState({ image, title, body, children }: { image: number; title: string; body: string; children?: ReactNode }) {
  return (
    <View style={{ flex: 1, gap: 14, paddingHorizontal: 16, paddingBottom: 24, paddingTop: 16 }} accessibilityLiveRegion="polite">
      <View style={{ alignItems: 'center', gap: 6 }}>
        <MascotImage source={image} style={{ width: 112, height: 112 }} contentFit="contain" />
        <T k="h2" center accessibilityRole="header">
          {title}
        </T>
        <T center color={kp().sub}>
          {body}
        </T>
      </View>
      {children}
    </View>
  );
}

/** Which pages were read and which could not be: green and red tiles. */
export function PageTiles({ total, failed }: { total: number; failed: number[] }) {
  const p = kp();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityLabel={`${total - failed.length} of ${total} pages read. Not read: ${failed.join(', ')}`}>
      {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
        const bad = failed.includes(n);
        return (
          <View key={n} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: bad ? p.roseBg : p.mintBg, borderWidth: bad ? 2 : 0, borderColor: K.rose }}>
            <T k="lbl" color={bad ? p.roseInk : p.mintInk}>
              {n}
            </T>
          </View>
        );
      })}
    </View>
  );
}

export const listPages = (pages: number[]) => (pages.length === 1 ? `page ${pages[0]}` : `pages ${pages.slice(0, -1).join(', ')} and ${pages[pages.length - 1]}`);

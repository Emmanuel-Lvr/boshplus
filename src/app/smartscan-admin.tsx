import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MathText } from '@/components/smartscan/MathText';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { questionTitle, smartScanAdminApi, SmartScanError, type AdminDoc, type AdminDocDetail, type AdminQuestion, type ScanPaper, type ScanPart } from '@/smartscan/api';
import { colors, FONT_SCALE_CAP } from '@/theme';

/**
 * The owner's SmartScan review (ADMIN_USER_IDS only; the server refuses everyone else). Every scanned paper and where it
 * stands; for one paper, the original page on one side with the question highlighted, and the extracted question on the
 * other, to correct, mark checked (shown to students as checked), or remove. Pages that could not be read can be read
 * again on their own. Corrections change the extracted question only, never the PDF.
 */

const FLAGS: Record<string, string> = {
  not_in_source: 'Some words are not on the page: the AI may have added them',
  merged: 'May be two questions run together',
  incomplete: 'Looks incomplete',
  missing_number: 'No question number was found',
  unreadable_symbols: 'Symbols that could not be read',
  missing_figure: 'Mentions a figure that was not found',
  numbering_gap: 'The numbering jumps here',
  marks_missing: 'Marks not found on the page',
  missing_parts: 'Parts may be missing (a), (b)…',
  low_ocr: 'Read from a faint or blurred scan',
  vision: 'Read by the AI from the page image (Tesseract was unsure)',
  reported_wrong_text: 'A student says the words or maths are wrong',
  reported_wrong_figure: 'A student says the diagram is wrong or cut off',
  reported_missing_part: 'A student says a part is missing',
};

const STATUS: Record<AdminDoc['status'], { label: string; icon: string; color: string }> = {
  queued: { label: 'Waiting for the worker', icon: 'schedule', color: colors.primary },
  reading: { label: 'Reading pages', icon: 'progress_activity', color: colors.primary },
  structuring: { label: 'Finding questions', icon: 'progress_activity', color: colors.primary },
  ready: { label: 'Ready', icon: 'check_circle', color: '#15803d' },
  partial: { label: 'Some pages unread', icon: 'error', color: colors.error },
  empty: { label: 'No questions', icon: 'fact_check', color: colors['on-surface-variant'] },
  failed: { label: 'Failed', icon: 'error', color: colors.error },
};

function confirm(title: string, body: string, action: string, run: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${body}`)) run();
    return;
  }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: run }]);
}

function tell(title: string, body: string) {
  if (Platform.OS === 'web') globalThis.alert?.(`${title}\n\n${body}`);
  else Alert.alert(title, body);
}

const messageOf = (e: unknown) => (e instanceof SmartScanError ? e.message : 'Something went wrong. Please try again.');

function Field({ label, value, onChange, placeholder, mono, multiline, width }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean; multiline?: boolean; width?: number }) {
  return (
    <View className="gap-1" style={width ? { width } : { flex: 1 }}>
      <Text variant="label-md" className="text-on-surface-variant">
        {label}
      </Text>
      <TextInput
        maxFontSizeMultiplier={FONT_SCALE_CAP.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.outline}
        multiline={multiline}
        accessibilityLabel={label}
        className="rounded-xl border border-outline-variant bg-surface-container-lowest px-2.5 text-on-surface"
        style={{ minHeight: 44, fontSize: mono ? 13 : 15, fontFamily: mono ? (Platform.OS === 'ios' ? 'Menlo' : 'monospace') : undefined, paddingTop: multiline ? 10 : 0, paddingBottom: multiline ? 10 : 0, textAlignVertical: multiline ? 'top' : 'center' }}
      />
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ the list of documents */

function DocList({ docs, selected, onSelect, onChanged }: { docs: AdminDoc[]; selected: number | null; onSelect: (id: number) => void; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [unscanned, setUnscanned] = useState<ScanPaper[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => smartScanAdminApi.unscanned(q).then((p) => live && setUnscanned(p), () => live && setUnscanned([])), 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, docs]);

  const queue = async (paper: ScanPaper) => {
    setBusy(paper.id);
    try {
      await smartScanAdminApi.queue(paper.id);
      onChanged();
    } catch (e) {
      tell("Couldn't queue it", messageOf(e));
    } finally {
      setBusy(null);
    }
  };

  const retry = async (doc: AdminDoc) => {
    setBusy(String(doc.id));
    try {
      const n = await smartScanAdminApi.retry(doc.id);
      tell('Back in the queue', n ? `${n} page${n === 1 ? '' : 's'} will be read again the next time the worker runs.` : 'The paper goes through the worker again.');
      onChanged();
    } catch (e) {
      tell("Couldn't do that", messageOf(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScrollView contentContainerClassName="gap-1.5 p-3">
      <Text variant="label-md" weight="900" className="px-1.5 py-1 tracking-widest text-on-surface-variant">
        SCANNED PAPERS
      </Text>
      {!docs.length ? (
        <Text variant="body-sm" className="px-1.5 text-on-surface-variant">
          None yet.
        </Text>
      ) : null}
      {docs.map((d) => {
        const st = STATUS[d.status];
        const on = d.id === selected;
        return (
          <Pressable key={d.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onSelect(d.id)} className={`gap-1 rounded-xl p-2.5 ${on ? 'bg-surface-container' : ''}`}>
            <Text variant="body-md" weight="900" className="text-on-surface" numberOfLines={2}>
              {d.paper.title}
            </Text>
            <View className="flex-row items-center gap-1">
              <Icon name={d.held || d.reported ? 'rate_review' : st.icon} size={16} color={d.held || d.reported ? colors.secondary : st.color} />
              <Text variant="label-md" weight="800" style={{ color: d.held || d.reported ? colors.secondary : st.color }} numberOfLines={1}>
                {d.held || d.reported ? `To check · ${d.held + d.reported}` : st.label}
                {d.status === 'reading' && d.pagesTotal ? ` · ${d.pagesDone}/${d.pagesTotal}` : ''}
                {d.status === 'ready' || d.status === 'partial' ? ` · ${d.questions} shown` : ''}
              </Text>
            </View>
            {!d.current ? (
              <Text variant="body-sm" className="text-on-surface-variant">
                For an older copy of the file
              </Text>
            ) : null}
            {d.status === 'failed' || d.status === 'partial' ? (
              <View>
                <Text variant="body-sm" className="text-error" numberOfLines={2}>
                  {d.pagesFailed.length ? `Pages not read: ${d.pagesFailed.join(', ')}` : (d.lastError ?? '')}
                </Text>
                <Pressable accessibilityRole="button" onPress={() => void retry(d)} disabled={busy === String(d.id)} className="mt-1.5 h-9 self-start justify-center rounded-lg bg-error-container px-3">
                  <Text variant="label-md" weight="900" style={{ color: colors['on-error-container'] }}>
                    {busy === String(d.id) ? 'Queuing…' : 'Retry failed pages'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </Pressable>
        );
      })}

      <Text variant="label-md" weight="900" className="mt-3 px-1.5 py-1 tracking-widest text-on-surface-variant">
        SCAN A LIBRARY PAPER
      </Text>
      <View className="px-1.5">
        <Field label="Find a paper" value={q} onChange={setQ} placeholder="Title or subject" />
      </View>
      {unscanned === null ? <ActivityIndicator color={colors.primary} /> : null}
      {unscanned?.length === 0 ? (
        <Text variant="body-sm" className="px-1.5 text-on-surface-variant">
          {q ? 'No unscanned paper matches.' : 'Every library paper is scanned. New uploads come in with the import tool (scripts/papers/import.mjs).'}
        </Text>
      ) : null}
      {unscanned?.map((p) => (
        <View key={p.id} className="flex-row items-center gap-2 rounded-xl p-2">
          <Text variant="body-sm" weight="800" className="flex-1 text-on-surface" numberOfLines={2}>
            {p.title}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Scan ${p.title}`} onPress={() => void queue(p)} disabled={busy === p.id} className="h-9 justify-center rounded-lg bg-primary-container px-3">
            <Text variant="label-md" weight="900" style={{ color: '#ffffff' }}>
              {busy === p.id ? '…' : 'Scan'}
            </Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

/* ------------------------------------------------------------------------------------------------ the original page */

function PageView({ detail, page, setPage, highlight }: { detail: AdminDocDetail; page: number; setPage: (p: number) => void; highlight: AdminQuestion | null }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [ratio, setRatio] = useState(0.707);
  const info = detail.pages.find((p) => p.page === page);
  const total = detail.pages.length;
  // The page drawn as large as fits, keeping its shape; the highlight is placed in the same coordinates (0..1).
  const fit = box.w && box.h ? (box.w / box.h > ratio ? { w: box.h * ratio, h: box.h } : { w: box.w, h: box.w / ratio }) : null;
  const b = highlight?.bbox && highlight.bbox.page === page ? highlight.bbox.b : null;
  return (
    <View className="flex-1 gap-2.5 rounded-[20px] p-3.5" style={{ backgroundColor: '#3a3a4a', minHeight: 420 }}>
      <View className="flex-row items-center gap-2">
        <Text variant="label-md" weight="900" className="flex-1 tracking-widest" style={{ color: '#ffffff' }} numberOfLines={1}>
          ORIGINAL · PAGE {page} OF {total || '?'}
          {info?.kind ? ` · ${info.kind.toUpperCase()}` : ''}
          {info?.source === 'tesseract' && info.confidence !== null ? ` · OCR ${Math.round(info.confidence)}%` : ''}
          {info?.source === 'vision' ? ' · READ BY AI' : ''}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous page" disabled={page <= 1} onPress={() => setPage(page - 1)} className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: 'rgba(255,255,255,0.12)', opacity: page <= 1 ? 0.4 : 1 }}>
          <Icon name="chevron_left" size={20} color="#ffffff" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Next page" disabled={page >= total} onPress={() => setPage(page + 1)} className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: 'rgba(255,255,255,0.12)', opacity: page >= total ? 0.4 : 1 }}>
          <Icon name="chevron_right" size={20} color="#ffffff" />
        </Pressable>
      </View>
      <View className="flex-1 items-center justify-center" onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {info?.imageUrl && fit ? (
          <View style={{ width: fit.w, height: fit.h }}>
            <Image source={{ uri: info.imageUrl }} style={{ width: fit.w, height: fit.h, backgroundColor: '#ffffff', borderRadius: 4 }} contentFit="fill" onLoad={(e) => e.source.width && e.source.height && setRatio(e.source.width / e.source.height)} accessibilityLabel={`Page ${page} as scanned`} />
            {b ? (
              <View
                pointerEvents="none"
                style={{ position: 'absolute', left: b[0] * fit.w - 4, top: b[1] * fit.h - 4, width: (b[2] - b[0]) * fit.w + 8, height: (b[3] - b[1]) * fit.h + 8, borderWidth: 3, borderColor: colors['primary-container'], backgroundColor: 'rgba(61,90,254,0.08)', borderRadius: 3 }}
              >
                <View style={{ position: 'absolute', top: -26, left: -3, backgroundColor: colors['primary-container'], borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text variant="label-md" weight="900" style={{ color: '#ffffff' }}>
                    {questionTitle(highlight!)}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : (
          <Text variant="body-sm" className="text-center" style={{ color: '#c5c5d9' }}>
            {info?.status === 'failed' ? `This page could not be read: ${info.error ?? 'unknown error'}` : info?.status === 'pending' ? 'This page has not been read yet.' : 'No picture of this page was saved.'}
          </Text>
        )}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ the editor */

function Editor({ question, docId, onSaved, onNext, position }: { question: AdminQuestion; docId: number; onSaved: (goNext: boolean) => void; onNext: (dir: 1 | -1) => void; position: string }) {
  const [number, setNumber] = useState(question.number ?? '');
  const [section, setSection] = useState(question.section ?? '');
  const [marks, setMarks] = useState(question.marks === null ? '' : String(question.marks));
  const [text, setText] = useState(question.text);
  const [hasMath, setHasMath] = useState(question.hasMath);
  const [parts, setParts] = useState<ScanPart[]>(question.parts);
  const [busy, setBusy] = useState(false);

  const patch = () => {
    const m = marks.trim() === '' ? null : Number(marks);
    const p: Record<string, unknown> = {};
    if ((number.trim() || null) !== question.number) p.number = number.trim() || null;
    if ((section.trim() || null) !== question.section) p.section = section.trim() || null;
    if (m !== question.marks) p.marks = m;
    if (text !== question.text) p.text = text;
    if (hasMath !== question.hasMath) p.hasMath = hasMath;
    if (JSON.stringify(parts) !== JSON.stringify(question.parts)) p.parts = parts.map((x) => ({ ...x, marks: x.marks === null || Number.isNaN(x.marks) ? null : x.marks }));
    return p;
  };

  const save = async (check: boolean) => {
    const m = marks.trim() === '' ? null : Number(marks);
    if (m !== null && !(Number.isInteger(m) && m >= 0 && m <= 200)) return tell('Check the marks', 'Marks are a whole number from 0 to 200, or empty when the paper does not show them.');
    if (!text.trim()) return tell('Check the question', 'The question text cannot be empty.');
    if (parts.some((p) => !p.label.trim() || !p.text.trim())) return tell('Check the parts', 'Every part needs a label and its text, or remove it.');
    setBusy(true);
    try {
      await smartScanAdminApi.save(question.id, patch(), check);
      onSaved(check);
    } catch (e) {
      tell("Couldn't save", messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    confirm('Not a question?', 'It is hidden from students and stays hidden if the paper is read again. The PDF is not changed.', 'Hide it', async () => {
      setBusy(true);
      try {
        await smartScanAdminApi.remove(question.id);
        onSaved(true);
      } catch (e) {
        tell("Couldn't do that", messageOf(e));
      } finally {
        setBusy(false);
      }
    });

  const reread = async () => {
    setBusy(true);
    try {
      await smartScanAdminApi.retry(docId, [question.pageStart]);
      tell('Back in the queue', `Page ${question.pageStart} will be read again the next time the worker runs. Checked and corrected questions are kept.`);
      onSaved(false);
    } catch (e) {
      tell("Couldn't do that", messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const level = question.confidence >= 90 ? { label: 'High', bg: '#dcfce7', fg: '#15803d' } : question.confidence >= 70 ? { label: 'Medium', bg: colors['primary-fixed'], fg: colors['on-primary-fixed'] } : { label: 'Needs review', bg: '#FFF1C9', fg: '#4a3800' };
  const statusLabel = { review: 'Held back from students', auto: 'Shown, not checked', checked: 'Checked', removed: 'Hidden' }[question.status];

  return (
    <ScrollView contentContainerClassName="gap-3 p-4" keyboardShouldPersistTaps="handled">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text variant="headline-sm" className="flex-1 text-on-surface">
          {questionTitle(question, true)}
        </Text>
        <View className="h-8 flex-row items-center gap-1 rounded-full px-2.5" style={{ backgroundColor: level.bg }}>
          <Icon name="speed" size={16} color={level.fg} />
          <Text variant="label-md" weight="900" style={{ color: level.fg }}>
            {question.confidence}% · {level.label}
          </Text>
        </View>
      </View>
      <Text variant="body-sm" className="text-on-surface-variant">
        {statusLabel}
        {question.checkedBy ? ` · checked by ${question.checkedBy}` : ''}
        {question.reports ? ` · reported ${question.reports} time${question.reports === 1 ? '' : 's'}` : ''} · {question.pageEnd > question.pageStart ? `pages ${question.pageStart}–${question.pageEnd}` : `page ${question.pageStart}`}
      </Text>
      <View className="flex-row gap-2">
        <Field label="Number" value={number} onChange={setNumber} />
        <Field label="Section" value={section} onChange={setSection} />
        <Field label="Marks" value={marks} onChange={(v) => setMarks(v.replace(/[^0-9]/g, '').slice(0, 3))} placeholder="Not shown" />
      </View>
      <Field label="Question text (as printed; LaTeX between $ signs)" value={text} onChange={setText} mono multiline />
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: hasMath }} onPress={() => setHasMath((v) => !v)} className="flex-row items-center gap-2">
        <Icon name={hasMath ? 'check_circle' : 'radio_button_unchecked'} size={22} color={hasMath ? colors.primary : colors.outline} />
        <Text variant="body-md" weight="800" className="text-on-surface">
          Draw the maths ($...$) for students
        </Text>
      </Pressable>

      <View className="gap-2">
        <Text variant="label-md" weight="900" className="text-on-surface-variant">
          PARTS
        </Text>
        {parts.map((p, i) => (
          <View key={i} className="flex-row items-start gap-2">
            <Field label="Label" value={p.label} onChange={(v) => setParts((ps) => ps.map((x, j) => (j === i ? { ...x, label: v.slice(0, 12) } : x)))} width={64} />
            <Field label="Text" value={p.text} onChange={(v) => setParts((ps) => ps.map((x, j) => (j === i ? { ...x, text: v } : x)))} multiline />
            <Field label="Marks" value={p.marks === null ? '' : String(p.marks)} onChange={(v) => setParts((ps) => ps.map((x, j) => (j === i ? { ...x, marks: v.trim() === '' ? null : Number(v.replace(/[^0-9]/g, '').slice(0, 3)) } : x)))} width={64} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove part ${p.label}`} onPress={() => setParts((ps) => ps.filter((_, j) => j !== i))} className="mt-5 h-11 w-11 items-center justify-center rounded-xl bg-error-container">
              <Icon name="delete" size={20} color={colors['on-error-container']} />
            </Pressable>
          </View>
        ))}
        <Pressable accessibilityRole="button" onPress={() => setParts((ps) => [...ps, { label: String.fromCharCode(97 + ps.length), text: '', marks: null }])} className="h-10 flex-row items-center gap-1 self-start rounded-xl bg-surface-container px-3">
          <Icon name="add" size={18} color={colors.primary} />
          <Text variant="label-md" weight="900" className="text-primary">
            Add a part
          </Text>
        </Pressable>
      </View>

      <View className="gap-1 rounded-xl bg-surface-container-low px-3 py-2.5">
        <Text variant="label-md" weight="900" className="text-on-surface-variant">
          Preview for students
        </Text>
        <MathText text={text || ' '} math={hasMath} variant="body-md" color={colors['on-surface']} />
        {parts.map((p, i) => (
          <MathText key={i} text={`(${p.label}) ${p.text}`} math={hasMath} variant="body-md" color={colors['on-surface']} />
        ))}
      </View>

      {question.flags.length ? (
        <View className="gap-1.5">
          <Text variant="label-md" weight="900" className="text-on-surface-variant">
            FLAGS
          </Text>
          {question.flags.map((f) => (
            <View key={f} className="flex-row items-start gap-1.5">
              <Icon name={f.startsWith('reported') ? 'flag' : 'info'} size={18} color={f.startsWith('reported') || f === 'not_in_source' ? colors.error : colors.secondary} />
              <Text variant="body-sm" className="flex-1 text-on-surface">
                {FLAGS[f] ?? f}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {question.assets.length ? (
        <View className="flex-row flex-wrap gap-2">
          {question.assets.map((a) => (
            <View key={a.id} className="items-center gap-1">
              {a.url ? <Image source={{ uri: a.url }} style={{ width: 120, height: 80, borderRadius: 8, backgroundColor: '#ffffff' }} contentFit="contain" /> : null}
              <Text variant="body-sm" className="text-on-surface-variant">
                {a.caption ?? a.kind} · p. {a.page}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <View className="flex-row items-center gap-2 rounded-xl border border-dashed border-outline-variant p-2.5">
          <Icon name="hide_image" size={22} color={colors['on-surface-variant']} />
          <Text variant="body-sm" className="flex-1 text-on-surface-variant">
            No diagram attached. If one is missing, re-read the page.
          </Text>
        </View>
      )}

      <View className="flex-row flex-wrap gap-2">
        <View className="min-w-[160px] flex-1">
          <TactileButton label={busy ? 'Saving…' : 'Save and mark checked'} tone="success" leadingIcon="verified" onPress={() => void save(true)} disabled={busy} size="md" fullWidth />
        </View>
        <TactileButton label="Save" tone="outline" onPress={() => void save(false)} disabled={busy} size="md" />
      </View>
      <View className="flex-row gap-2">
        <Pressable accessibilityRole="button" onPress={() => void reread()} disabled={busy} className="h-11 flex-1 flex-row items-center justify-center gap-1 rounded-xl bg-surface-container">
          <Icon name="refresh" size={18} color={colors.primary} />
          <Text variant="label-md" weight="900" className="text-primary">
            Re-read page {question.pageStart}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={remove} disabled={busy} className="h-11 flex-1 flex-row items-center justify-center gap-1 rounded-xl bg-error-container">
          <Icon name="delete" size={18} color={colors['on-error-container']} />
          <Text variant="label-md" weight="900" style={{ color: colors['on-error-container'] }}>
            Not a question
          </Text>
        </Pressable>
      </View>
      <View className="flex-row items-center gap-2 border-t border-surface-container pt-2.5">
        <Pressable accessibilityRole="button" accessibilityLabel="Previous question" onPress={() => onNext(-1)} className="h-11 w-11 items-center justify-center rounded-xl bg-surface-container">
          <Icon name="chevron_left" size={22} color={colors['on-surface']} />
        </Pressable>
        <Text variant="label-lg" weight="900" className="flex-1 text-center text-on-surface">
          {position}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next question" onPress={() => onNext(1)} className="h-11 w-11 items-center justify-center rounded-xl bg-surface-container">
          <Icon name="chevron_right" size={22} color={colors['on-surface']} />
        </Pressable>
      </View>
    </ScrollView>
  );
}

/* ------------------------------------------------------------------------------------------------ the screen */

export default function SmartScanAdminScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const [docs, setDocs] = useState<AdminDoc[] | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [docId, setDocId] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<AdminDocDetail | null>(null);
  // Bumped on every load, so the editor starts again from what was saved.
  const [loads, setLoads] = useState(0);
  const [qid, setQid] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    smartScanAdminApi.docs().then(
      (d) => live && (setDocs(d), setError(null)),
      (e) => live && setError({ status: e instanceof SmartScanError ? e.status : 0, message: messageOf(e) }),
    );
    return () => {
      live = false;
    };
  }, [round]);

  const loadDetail = useCallback(async (id: number, keep?: number | null) => {
    try {
      const d = await smartScanAdminApi.doc(id);
      setLoaded(d);
      setLoads((n) => n + 1);
      const q = d.questions.find((x) => x.id === keep) ?? (wide ? d.questions[0] : undefined);
      setQid(q?.id ?? null);
      setPage(q?.pageStart ?? 1);
    } catch (e) {
      tell("Couldn't open it", messageOf(e));
    }
  }, [wide]);

  const openDoc = (id: number) => {
    setDocId(id);
    void loadDetail(id);
  };
  const detail = loaded && loaded.doc.id === docId ? loaded : null;

  const question = useMemo(() => detail?.questions.find((q) => q.id === qid) ?? null, [detail, qid]);
  const index = detail && question ? detail.questions.indexOf(question) : -1;
  const pick = (q: AdminQuestion) => {
    setQid(q.id);
    setPage(q.bbox?.page ?? q.pageStart);
  };
  const step = (dir: 1 | -1) => {
    if (!detail?.questions.length) return;
    const next = detail.questions[(index + dir + detail.questions.length) % detail.questions.length];
    pick(next);
  };
  const toReview = detail ? detail.questions.filter((q) => q.status === 'review' || q.reports > 0).length : 0;

  const back = () => {
    if (!wide && qid !== null) return setQid(null);
    if (!wide && docId !== null) return setDocId(null);
    return router.canGoBack() ? router.back() : router.navigate('/moderation');
  };

  const reprocess = () =>
    detail &&
    confirm('Read the whole paper again?', 'Every page is read again from the start. Questions you checked or corrected are kept; the rest are found again.', 'Read again', async () => {
      try {
        await smartScanAdminApi.reprocess(detail.doc.id);
        setRound((r) => r + 1);
        void loadDetail(detail.doc.id);
      } catch (e) {
        tell("Couldn't do that", messageOf(e));
      }
    });

  const questionList = detail ? (
    <ScrollView contentContainerClassName="gap-2 p-3">
      <View className="gap-1 px-1">
        <Text variant="headline-sm" className="text-on-surface">
          {detail.paper.title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {STATUS[detail.doc.status].label} · {detail.doc.questions} shown · {detail.doc.held} held · {toReview} to check
          {detail.doc.pagesFailed.length ? ` · pages not read: ${detail.doc.pagesFailed.join(', ')}` : ''}
        </Text>
        <Pressable accessibilityRole="button" onPress={reprocess} className="mt-1 h-9 flex-row items-center gap-1 self-start rounded-lg bg-surface-container px-3">
          <Icon name="refresh" size={16} color={colors.primary} />
          <Text variant="label-md" weight="900" className="text-primary">
            Read the whole paper again
          </Text>
        </Pressable>
      </View>
      {detail.questions.map((q) => {
        const on = q.id === qid;
        const tone = q.status === 'review' || q.reports ? colors.secondary : q.status === 'checked' ? '#15803d' : colors['on-surface-variant'];
        return (
          <Pressable key={q.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => pick(q)} className="gap-1 rounded-xl border p-2.5" style={{ borderColor: on ? colors.primary : colors['outline-variant'], backgroundColor: colors['surface-container-lowest'] }}>
            <View className="flex-row items-center gap-1.5">
              <Text variant="label-md" weight="900" className="flex-1 text-on-surface">
                {questionTitle(q, true)}
              </Text>
              <Text variant="label-md" weight="900" style={{ color: tone }}>
                {q.status === 'review' ? `${q.confidence}% · held` : q.reports ? `reported ${q.reports}×` : q.status === 'checked' ? 'checked' : `${q.confidence}%`}
              </Text>
            </View>
            <Text variant="body-sm" className="text-on-surface" numberOfLines={2}>
              {q.text}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  ) : (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator color={colors.primary} />
    </View>
  );

  const editor =
    detail && question ? (
      <Editor
        key={`${question.id}:${loads}`}
        question={question}
        docId={detail.doc.id}
        position={`${index + 1} of ${detail.questions.length}${toReview ? ` · ${toReview} to check` : ''}`}
        onNext={step}
        onSaved={(goNext) => {
          setRound((r) => r + 1);
          void loadDetail(detail.doc.id, goNext ? (detail.questions[index + 1]?.id ?? null) : question.id);
        }}
      />
    ) : null;

  const content = () => {
    if (error) {
      return (
        <View className="flex-1 items-center justify-center gap-3 px-6">
          <Icon name="lock" size={36} color={colors['on-surface-variant']} />
          <Text variant="body-md" className="text-center text-on-surface-variant">
            {error.status === 403 ? 'Only the owner can open the SmartScan review.' : error.message}
          </Text>
          <TactileButton label="Try again" tone="soft" size="sm" onPress={() => setRound((r) => r + 1)} />
        </View>
      );
    }
    if (!docs) {
      return (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.primary} />
        </View>
      );
    }
    if (wide) {
      return (
        <View className="flex-1 flex-row gap-4 p-4">
          <View className="w-[280px] overflow-hidden rounded-[20px] border border-outline-variant bg-surface-container-lowest">
            {docId !== null && detail ? (
              <>
                <Pressable accessibilityRole="button" onPress={() => setDocId(null)} className="flex-row items-center gap-1 px-3 pt-3">
                  <Icon name="chevron_left" size={18} color={colors.primary} />
                  <Text variant="label-md" weight="900" className="text-primary">
                    All papers
                  </Text>
                </Pressable>
                {questionList}
              </>
            ) : (
              <DocList docs={docs} selected={docId} onSelect={openDoc} onChanged={() => setRound((r) => r + 1)} />
            )}
          </View>
          {detail ? (
            <>
              <PageView detail={detail} page={page} setPage={setPage} highlight={question} />
              <View className="w-[440px] overflow-hidden rounded-[20px] border border-outline-variant bg-surface-container-lowest">
                {editor ?? (
                  <View className="flex-1 items-center justify-center p-6">
                    <Text variant="body-md" className="text-center text-on-surface-variant">
                      {detail.questions.length ? 'Choose a question.' : 'No questions were found in this paper.'}
                    </Text>
                  </View>
                )}
              </View>
            </>
          ) : (
            <View className="flex-1 items-center justify-center">
              <Text variant="body-md" className="text-on-surface-variant">
                Choose a scanned paper to review it.
              </Text>
            </View>
          )}
        </View>
      );
    }
    if (docId === null) return <DocList docs={docs} selected={null} onSelect={openDoc} onChanged={() => setRound((r) => r + 1)} />;
    if (!detail) return questionList;
    if (!question) return questionList;
    return (
      <ScrollView contentContainerClassName="gap-3 pb-8">
        <View className="h-[420px] px-3 pt-1">
          <PageView detail={detail} page={page} setPage={setPage} highlight={question} />
        </View>
        {editor}
      </ScrollView>
    );
  };

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} className="h-11 w-11 items-center justify-center rounded-2xl bg-surface-container">
          <Icon name="arrow_back_ios_new" size={20} color={colors['on-surface']} />
        </Pressable>
        <View className="h-11 w-11 items-center justify-center rounded-2xl bg-hero">
          <Icon name="document_scanner" size={24} color="#fdc73a" />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-md" weight="900" className="tracking-widest text-on-surface-variant">
            ADMIN · SMARTSCAN
          </Text>
          <Text variant="headline-sm" className="text-on-surface" numberOfLines={1} accessibilityRole="header">
            {detail?.paper.title ?? 'Review extracted questions'}
          </Text>
        </View>
      </View>
      {content()}
    </View>
  );
}

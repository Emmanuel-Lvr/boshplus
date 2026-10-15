import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { HndError, hndApi, paperTitle, type HndFacets, type HndFilters, type HndPaperDetail, type HndQuestion, type PaperSummary, type PdfRequest } from '@/hnd/api';
import { haptic } from '@/lib/haptics';
import { plainMaths } from '@/lib/maths-text';
import { colors } from '@/theme';

/**
 * HND past papers from the reviewed question bank (real papers, approved by an admin; see services/hnd-bank).
 * Filter by specialty, subject and year; open a paper to read it; download it as the original paper, or tick questions
 * across papers and download them as a revision compilation or a selection (both clearly marked as not official).
 */

const MAX = 100;

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      className={`mr-2 rounded-full px-3.5 py-2 ${on ? 'bg-primary' : 'bg-surface-container-high'}`}
    >
      <Text variant="label-md" weight="700" className={on ? 'text-on-primary' : 'text-on-surface'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function ChipRow<T>({ title, items, label, selected, onSelect }: { title: string; items: T[]; label: (t: T) => string; selected: string | number | undefined; onSelect: (v: string | number | undefined) => void }) {
  if (!items.length) return null;
  return (
    <View className="gap-1.5">
      <Text variant="label-sm" className="px-margin uppercase text-on-surface-variant">
        {title}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }}>
        <Chip label="All" on={selected === undefined} onPress={() => onSelect(undefined)} />
        {items.map((it) => {
          const v = label(it);
          return <Chip key={v} label={v} on={String(selected) === v} onPress={() => onSelect(selected !== undefined && String(selected) === v ? undefined : v)} />;
        })}
      </ScrollView>
    </View>
  );
}

function Part({ q, depth, checked, onToggle }: { q: HndQuestion | HndQuestion['parts'][number]; depth: number; checked?: boolean; onToggle?: () => void }) {
  return (
    <View style={{ marginLeft: depth * 14 }} className="gap-1">
      <View className="flex-row items-start gap-2">
        {onToggle ? (
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={`Choose question ${q.label}`} onPress={onToggle} hitSlop={8} className="pt-0.5">
            <Icon name={checked ? 'check_box' : 'check_box_outline_blank'} size={22} color={checked ? colors.primary : colors['on-surface-variant']} />
          </Pressable>
        ) : null}
        <Text variant="body-md" className="min-w-0 flex-1">
          <Text variant="body-md" weight="800">
            {q.label}{' '}
          </Text>
          {plainMaths(q.text)}
          {q.marksText || q.marks != null ? (
            <Text variant="body-sm" weight="700" className="text-on-surface-variant">
              {'  '}
              {q.marksText ?? `(${q.marks} marks)`}
            </Text>
          ) : null}
        </Text>
      </View>
      {q.options.map((o, i) => (
        <Text key={i} variant="body-sm" className="text-on-surface-variant" style={{ marginLeft: onToggle ? 44 : 14 }}>
          {o.label}. {plainMaths(o.text)}
        </Text>
      ))}
      {q.figures || q.tables.length ? (
        <Text variant="body-sm" className="italic text-on-surface-variant" style={{ marginLeft: onToggle ? 30 : 0 }}>
          {[q.figures ? `${q.figures} figure${q.figures > 1 ? 's' : ''}` : null, q.tables.length ? `${q.tables.length} table${q.tables.length > 1 ? 's' : ''}` : null].filter(Boolean).join(' and ')} in the PDF
        </Text>
      ) : null}
      {q.parts.map((p) => (
        <Part key={p.id} q={p} depth={depth + 1} />
      ))}
    </View>
  );
}

export default function HndPapersScreen() {
  const router = useRouter();
  const [facets, setFacets] = useState<HndFacets | null>(null);
  const [filters, setFilters] = useState<HndFilters>({});
  const [papers, setPapers] = useState<PaperSummary[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, HndPaperDetail>>({});
  const [chosen, setChosen] = useState<Map<string, HndQuestion>>(new Map());
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof HndError && e.code === 'premium_required') {
        Alert.alert('Premium', e.message, [
          { text: 'Not now', style: 'cancel' },
          { text: 'See Premium', onPress: () => router.push('/premium') },
        ]);
        return;
      }
      Alert.alert('HND past papers', e instanceof Error ? e.message : 'Something went wrong.');
    },
    [router],
  );

  useEffect(() => {
    hndApi.facets().then(setFacets, (e) => setError(e instanceof Error ? e.message : 'Could not load.'));
  }, []);

  useEffect(() => {
    let live = true;
    hndApi.papers(filters).then(
      (page) => {
        if (!live) return;
        setPapers(page.items);
        setNext(page.next);
        setLoading(false);
      },
      (e) => {
        if (!live) return;
        setError(e instanceof Error ? e.message : 'Could not load.');
        setLoading(false);
      },
    );
    return () => {
      live = false;
    };
  }, [filters]);

  const more = async () => {
    if (!next || loading) return;
    setLoading(true);
    try {
      const page = await hndApi.papers(filters, next);
      setPapers((p) => [...p, ...page.items]);
      setNext(page.next);
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  };

  const toggleOpen = async (id: string) => {
    haptic.select();
    if (open === id) return setOpen(null);
    setOpen(id);
    if (!details[id]) {
      try {
        const d = await hndApi.paper(id);
        setDetails((all) => ({ ...all, [id]: d }));
      } catch (e) {
        fail(e);
      }
    }
  };

  const toggleQuestion = (q: HndQuestion) => {
    haptic.select();
    setChosen((m) => {
      const n = new Map(m);
      if (n.has(q.id)) n.delete(q.id);
      else if (n.size < MAX) n.set(q.id, q);
      else Alert.alert('HND past papers', `At most ${MAX} questions in one PDF.`);
      return n;
    });
  };

  const download = async (request: PdfRequest, key: string) => {
    setBusy(key);
    try {
      const link = await hndApi.pdf(request);
      await WebBrowser.openBrowserAsync(link.url);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const fromPapers = useMemo(() => new Set([...chosen.values()].map((q) => q.examId)).size, [chosen]);
  // Changing a filter (or retrying) starts a new first page; the effect above fetches it.
  const reload = (change: (f: HndFilters) => HndFilters) => {
    setLoading(true);
    setError(null);
    setFilters(change);
  };
  const set = (k: keyof HndFilters) => (v: string | number | undefined) => reload((f) => ({ ...f, [k]: v === undefined ? undefined : k === 'year' ? Number(v) : String(v) }));

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={
        <View className="flex-row items-center gap-2">
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} className="h-11 w-11 items-center justify-center rounded-full">
            <Icon name="arrow_back" size={24} color={colors['on-surface']} />
          </Pressable>
          <Text variant="headline-sm" className="flex-1" numberOfLines={1}>
            HND past papers
          </Text>
        </View>
      }
      footer={
        chosen.size ? (
          <View className="gap-2 px-margin pb-2 pt-3">
            <Text variant="label-md" weight="700">
              {chosen.size} question{chosen.size > 1 ? 's' : ''} chosen{fromPapers > 1 ? ` from ${fromPapers} papers` : ''}
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              maxLength={80}
              placeholder="Title for your PDF (optional)"
              placeholderTextColor={colors['on-surface-variant']}
              className="rounded-xl bg-surface-container-high px-3 py-2.5 text-on-surface"
            />
            <View className="flex-row gap-2">
              <View className="flex-1">
                <TactileButton
                  label={busy === 'selection' ? 'Making PDF…' : 'Selected (PDF)'}
                  tone="outline"
                  size="sm"
                  disabled={!!busy}
                  onPress={() => download({ kind: 'selection', questionIds: [...chosen.keys()], ...(title.trim() ? { title: title.trim() } : {}) }, 'selection')}
                />
              </View>
              <View className="flex-1">
                <TactileButton
                  label={busy === 'compilation' ? 'Making PDF…' : 'Revision PDF'}
                  size="sm"
                  disabled={!!busy}
                  onPress={() => download({ kind: 'compilation', questionIds: [...chosen.keys()], ...(title.trim() ? { title: title.trim() } : {}) }, 'compilation')}
                />
              </View>
            </View>
          </View>
        ) : undefined
      }
      bottomPad={24}
    >
      <View className="gap-space-md pb-space-md pt-space-sm">
        <Text variant="body-md" className="px-margin text-on-surface-variant">
          Real HND papers, checked by our team against the scanned originals. Download a whole paper, or tick questions to build your own revision PDF.
        </Text>
        {facets ? (
          <View className="gap-space-sm">
            <ChipRow title="Specialty" items={facets.specialties} label={(s) => (s.name.length > 32 && s.codes[0] ? s.codes.join(', ').slice(0, 32) : s.name)} selected={filters.specialty} onSelect={set('specialty')} />
            <ChipRow title="Subject" items={facets.subjects} label={(s) => s.name} selected={filters.subject} onSelect={set('subject')} />
            <ChipRow title="Year" items={facets.years} label={(y) => String(y)} selected={filters.year} onSelect={set('year')} />
          </View>
        ) : null}

        <View className="gap-space-sm px-margin">
          {error ? (
            <Surface elevation="sm" className="gap-2 rounded-2xl bg-surface-container-lowest p-space-md">
              <Text variant="body-md">{error}</Text>
              <TactileButton label="Try again" size="sm" tone="outline" onPress={() => reload((f) => ({ ...f }))} />
            </Surface>
          ) : null}
          {!loading && !error && papers.length === 0 ? (
            <Text variant="body-md" className="py-space-lg text-center text-on-surface-variant">
              No approved papers match these filters yet.
            </Text>
          ) : null}
          {papers.map((p) => {
            const d = details[p.id];
            const isOpen = open === p.id;
            return (
              <Surface key={p.id} elevation="sm" className="rounded-2xl bg-surface-container-lowest p-space-md">
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => toggleOpen(p.id)} className="flex-row items-center gap-3">
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text variant="body-lg" weight="800" numberOfLines={2}>
                      {paperTitle(p)}
                    </Text>
                    <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={2}>
                      {[p.specialty, `${p.questionCount} questions`, p.duration].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Icon name={isOpen ? 'expand_less' : 'expand_more'} size={24} color={colors['on-surface-variant']} />
                </Pressable>
                {isOpen ? (
                  <View className="mt-space-sm gap-space-sm">
                    <TactileButton
                      label={busy === p.id ? 'Making PDF…' : 'Download original paper (PDF)'}
                      leadingIcon="download"
                      size="sm"
                      disabled={!!busy}
                      onPress={() => download({ kind: 'original', examId: p.id }, p.id)}
                    />
                    {!d ? (
                      <ActivityIndicator color={colors.primary} />
                    ) : (
                      <View className="gap-space-sm">
                        {d.paper.instructions.map((ins, i) => (
                          <Text key={i} variant="body-sm" className="italic text-on-surface-variant">
                            {ins}
                          </Text>
                        ))}
                        {d.questions.map((q) => {
                          const sec = d.paper.sections.find((s) => s.id === q.sectionId);
                          const first = d.questions.find((x) => x.sectionId === q.sectionId) === q;
                          return (
                            <View key={q.id} className="gap-1">
                              {sec && first ? (
                                <Text variant="label-md" weight="800" className="mt-1 uppercase">
                                  {sec.label}
                                  {sec.title ? `: ${sec.title}` : ''}
                                </Text>
                              ) : null}
                              <Part q={q} depth={0} checked={chosen.has(q.id)} onToggle={() => toggleQuestion(q)} />
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </View>
                ) : null}
              </Surface>
            );
          })}
          {loading ? <ActivityIndicator color={colors.primary} /> : null}
          {next && !loading ? <TactileButton label="More papers" tone="outline" size="sm" onPress={more} /> : null}
        </View>
      </View>
    </Screen>
  );
}

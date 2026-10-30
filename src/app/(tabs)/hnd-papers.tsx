import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { images } from '@/assets';
import { Chip, ChipRow, HndHeader, PaperCard, QuestionCard, SelectionBar, SkeletonCards, StateCard } from '@/components/hnd/HndUi';
import { PdfSheet, type SheetMode } from '@/components/hnd/PdfSheet';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { hndApi, type HndFacets, type HndFilters, type HndQuestion, type PaperSummary } from '@/hnd/api';
import { paperCount, toChosen, useHndSelection } from '@/hnd/selection';
import { haptic } from '@/lib/haptics';
import { colors, FONT_SCALE_CAP } from '@/theme';

/**
 * HND past papers: browse and search (Stitch "HND Past Papers — Browse & Search" + "Loading, Empty & Offline States").
 * Real papers from the reviewed bank (services/hnd-bank, /api/hnd). A hidden tab, so the app's tab bar stays (Papers).
 * Left out of the Stitch design on purpose: the ministry/"Verified Index" label and the "Latest"/"High Weight" badges.
 */

interface Loaded<T> {
  key: string;
  items: T[];
  next: string | null;
  error: string | null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Could not load.');

export default function HndPapersScreen() {
  const router = useRouter();
  const [facets, setFacets] = useState<HndFacets | null>(null);
  const [subject, setSubject] = useState<string | undefined>();
  const [year, setYear] = useState<number | undefined>();
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [papers, setPapers] = useState<Loaded<PaperSummary>>({ key: '', items: [], next: null, error: null });
  const [found, setFound] = useState<Loaded<HndQuestion>>({ key: '', items: [], next: null, error: null });
  const [moreBusy, setMoreBusy] = useState(false);
  const [sheet, setSheet] = useState<{ mode: SheetMode; n: number } | null>(null);
  const chosen = useHndSelection((s) => s.chosen);
  const toggle = useHndSelection((s) => s.toggle);
  const clear = useHndSelection((s) => s.clear);

  const filters: HndFilters = useMemo(() => ({ subject, year }), [subject, year]);
  const paperKey = `${JSON.stringify(filters)}#${retry}`;
  const searchKey = `${search}|${JSON.stringify(filters)}#${retry}`;
  const searching = search.length >= 2;

  useEffect(() => {
    hndApi.facets().then(setFacets, () => setFacets(null));
  }, [retry]);

  useEffect(() => {
    let live = true;
    hndApi.papers(filters).then(
      (page) => live && setPapers({ key: paperKey, items: page.items, next: page.next, error: null }),
      (e) => live && setPapers({ key: paperKey, items: [], next: null, error: message(e) }),
    );
    return () => {
      live = false;
    };
  }, [filters, paperKey]);

  // Typing settles for 400 ms before a search is sent.
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 400);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (search.length < 2) return;
    let live = true;
    hndApi.questions({ ...filters, q: search }).then(
      (page) => live && setFound({ key: searchKey, items: page.items, next: page.next, error: null }),
      (e) => live && setFound({ key: searchKey, items: [], next: null, error: message(e) }),
    );
    return () => {
      live = false;
    };
  }, [search, filters, searchKey]);

  const loading = searching ? found.key !== searchKey : papers.key !== paperKey;
  const error = searching ? found.error : papers.error;

  const more = async () => {
    setMoreBusy(true);
    try {
      if (searching && found.next) {
        const page = await hndApi.questions({ ...filters, q: search }, found.next);
        setFound((f) => ({ ...f, items: [...f.items, ...page.items], next: page.next }));
      } else if (papers.next) {
        const page = await hndApi.papers(filters, papers.next);
        setPapers((p) => ({ ...p, items: [...p.items, ...page.items], next: page.next }));
      }
    } catch (e) {
      Alert.alert('HND past papers', message(e));
    } finally {
      setMoreBusy(false);
    }
  };

  const tick = (q: HndQuestion) => {
    haptic.select();
    if (!toggle(toChosen(q, { subject: q.paper?.subject ?? null, year: q.paper?.year ?? null }))) Alert.alert('HND past papers', 'At most 100 questions in one PDF.');
  };

  const total = facets ? facets.subjects.reduce((n, s) => n + s.papers, 0) : 0;
  const years = facets?.years ?? [];
  const list = searching ? found : papers;

  return (
    <Screen
      headerPadding={16}
      header={<HndHeader title="HND past papers" subtitle="National exams · Cameroon" onBack={() => (router.canGoBack() ? router.back() : router.navigate('/past-questions'))} />}
      overlay={chosen.length ? <SelectionBar count={chosen.length} papers={paperCount(chosen)} onClear={clear} onMake={() => setSheet({ mode: { kind: 'builder' }, n: Date.now() })} /> : undefined}
      bottomPad={chosen.length ? 110 : 24}
    >
      <View className="gap-space-md pb-space-md pt-space-sm">
        <View className="mx-margin rounded-2xl bg-surface-container-low p-space-md" style={{ boxShadow: '0 4px 0 0 #e2dfff' }}>
          <View className="flex-row items-center gap-space-md">
            <View className="h-16 w-16 items-center justify-center rounded-2xl bg-surface-container-highest" style={{ boxShadow: '0 3px 0 0 #c5c5d9' }}>
              <Icon name="school" size={36} color={colors.tertiary} />
              <View className="absolute -right-1 -top-1 h-6 w-6 items-center justify-center rounded-full bg-secondary-container">
                <Icon name="verified" size={14} color={colors['on-secondary-container']} />
              </View>
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="body-md" weight="700" className="text-on-surface">
                Real HND papers, typed up from the scanned originals.
              </Text>
              {total ? (
                <View className="mt-1 flex-row items-center gap-1.5">
                  <Icon name="check_circle" size={16} color={colors.primary} />
                  <Text variant="body-sm" weight="600" className="text-on-surface-variant" numberOfLines={1}>
                    {total} papers{years.length ? ` · ${Math.min(...years)}–${Math.max(...years)}` : ''}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <View className="mx-margin flex-row items-center rounded-[20px] bg-surface-container-lowest px-3.5" style={{ boxShadow: '0 3px 0 0 #e2dfff', height: 48 }}>
          <Icon name="search" size={20} color={colors.outline} />
          <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={query}
            onChangeText={setQuery}
            placeholder="Search questions, e.g. BCD"
            placeholderTextColor={colors['outline-variant']}
            returnKeyType="search"
            className="ml-2 flex-1 text-on-surface"
            style={{ fontSize: 16 }}
            accessibilityLabel="Search questions"
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={8}>
              <Icon name="close" size={20} color={colors['on-surface-variant']} />
            </Pressable>
          ) : null}
        </View>

        {facets ? (
          <View className="gap-1">
            <ChipRow>
              <Chip label="All" on={!subject} onPress={() => setSubject(undefined)} />
              {facets.subjects.map((s) => (
                <Chip key={s.name} label={s.name} on={subject === s.name} onPress={() => setSubject(subject === s.name ? undefined : s.name)} />
              ))}
            </ChipRow>
            <ChipRow label="Year:">
              <Chip small label="All" on={!year} onPress={() => setYear(undefined)} />
              {facets.years.map((y) => (
                <Chip small key={y} label={String(y)} on={year === y} onPress={() => setYear(year === y ? undefined : y)} />
              ))}
            </ChipRow>
          </View>
        ) : null}

        <View className="gap-3 px-margin">
          {!loading && !error ? (
            <View className="flex-row items-center justify-between pt-1">
              <View className="flex-row items-center gap-2">
                <Text variant="label-lg" className="text-on-surface">
                  {searching ? 'Matching questions' : 'Exam papers'}
                </Text>
                <View className="rounded-full bg-surface-container-highest px-2 py-0.5">
                  <Text variant="label-sm" weight="800" className="text-primary">
                    {list.items.length}
                    {list.next ? '+' : ''} {searching ? 'found' : 'results'}
                  </Text>
                </View>
              </View>
              <Text variant="label-sm" className="text-outline">
                Newest first
              </Text>
            </View>
          ) : null}

          {loading ? <SkeletonCards /> : null}
          {!loading && error ? <StateCard image={images.offline} title={error} action="Try again" onAction={() => setRetry((n) => n + 1)} /> : null}
          {!loading && !error && list.items.length === 0 ? (
            <StateCard
              image={images.thinking}
              title={searching ? `No questions match “${search}”.` : 'No papers match these filters yet.'}
              action="Clear filters"
              onAction={() => {
                setSubject(undefined);
                setYear(undefined);
                setQuery('');
              }}
            />
          ) : null}

          {!loading && !error && !searching
            ? papers.items.map((p) => <PaperCard key={p.id} paper={p} onPress={() => router.push({ pathname: '/hnd-paper', params: { id: p.id } })} />)
            : null}
          {!loading && !error && searching
            ? found.items.map((q) => (
                <QuestionCard
                  key={q.id}
                  q={q}
                  checked={chosen.some((c) => c.id === q.id)}
                  onToggle={() => tick(q)}
                  source={`HND ${q.paper?.year ?? ''} · ${q.paper?.subject ?? 'Paper'} · Q${q.number}`}
                />
              ))
            : null}

          {!loading && list.next ? <TactileButton label={moreBusy ? 'Loading…' : searching ? 'More questions' : 'More papers'} tone="outline" size="sm" disabled={moreBusy} onPress={more} /> : null}
        </View>
      </View>
      {sheet ? <PdfSheet key={sheet.n} mode={sheet.mode} onClose={() => setSheet(null)} /> : null}
    </Screen>
  );
}

import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { Chip, ChipRow, HndHeader, SkeletonCards, StateCard } from '@/components/hnd/HndUi';
import { LibraryPaperRow } from '@/components/library/PaperLibraryUi';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { formatSize, KIND_LABEL, libraryApi, LibraryError, type LibraryFacets, type LibraryFilters, type LibraryPaper, type PaperCheck } from '@/library/api';
import { libraryManager, useLibraryLive, useLocalLibrary } from '@/library/runtime';
import { rowState, type RowState } from '@/library/state';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { colors, FONT_SCALE_CAP } from '@/theme';

/**
 * Past-paper PDF library: real exam papers of the student's own path (server: /api/papers), 20 at a time, to download once
 * and read with no connection. "On this phone" lists what is downloaded and what is waiting to download. A hidden tab, so
 * the app's tab bar stays (Papers).
 */

interface Loaded {
  key: string;
  items: LibraryPaper[];
  next: string | null;
  error: LibraryError | null;
}

const asError = (e: unknown) => (e instanceof LibraryError ? e : new LibraryError(0, 'server', 'Could not load.'));

export default function PaperLibraryScreen() {
  const router = useRouter();
  const profile = useAcademicProfile();
  const path = profile.path;
  const info = pathInfo(path);
  const premium = usePremium();
  const progress = useLibraryLive((s) => s.progress);
  const local = useLocalLibrary(path);

  const [view, setView] = useState<'library' | 'phone'>('library');
  const [facets, setFacets] = useState<LibraryFacets | null>(null);
  const [subject, setSubject] = useState<string | undefined>();
  const [year, setYear] = useState<number | undefined>();
  const [kind, setKind] = useState<LibraryFilters['kind']>();
  const [mine, setMine] = useState(!!profile.specialization);
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [retry, setRetry] = useState(0);
  const [list, setList] = useState<Loaded>({ key: '', items: [], next: null, error: null });
  const [moreBusy, setMoreBusy] = useState(false);
  const [checks, setChecks] = useState<Record<string, PaperCheck>>({});

  const filters: LibraryFilters = useMemo(
    () => ({ subject, year, kind, q: q.length >= 2 ? q : undefined, specialty: mine && profile.specialization ? profile.specialization : undefined }),
    [subject, year, kind, q, mine, profile.specialization],
  );
  const key = `${path}|${JSON.stringify(filters)}#${retry}`;
  const loading = view === 'library' && list.key !== key;

  // Typing settles for 400 ms before a search is sent.
  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 400);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    libraryApi.facets(path).then(setFacets, () => setFacets(null));
  }, [path, retry]);

  useEffect(() => {
    if (view !== 'library') return;
    let live = true;
    libraryApi.papers(path, filters).then(
      (page) => live && setList({ key, items: page.items, next: page.next, error: null }),
      (e) => live && setList({ key, items: [], next: null, error: asError(e) }),
    );
    return () => {
      live = false;
    };
  }, [path, filters, key, view]);

  // On this phone: ask (when online) whether any downloaded paper has a corrected copy or was taken out of the library.
  const localIds = local.papers.map((l) => l.paper.id).join(',');
  useEffect(() => {
    if (view !== 'phone' || !localIds) return;
    let live = true;
    libraryApi.check(path, localIds.split(',')).then(
      (items) => live && setChecks(Object.fromEntries(items.map((c) => [c.id, c]))),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [view, path, localIds]);

  const localById = useMemo(() => new Map(local.papers.map((l) => [l.paper.id, l])), [local.papers]);
  const queueById = useMemo(() => new Map(local.queue.map((i) => [i.paper.id, i])), [local.queue]);
  const stateOf = (p: LibraryPaper): RowState => rowState(p, localById.get(p.id), queueById.get(p.id), progress[p.id], premium);

  const withManager = (fn: (m: Awaited<ReturnType<typeof libraryManager>>) => Promise<unknown>) =>
    libraryManager()
      .then(fn)
      .catch(() => Alert.alert('Downloads', 'Downloads could not be opened on this phone.'));

  const openReader = (p: LibraryPaper) => router.push({ pathname: '/paper-reader', params: { id: p.id } });

  const act = (p: LibraryPaper, state: RowState) => {
    switch (state.kind) {
      case 'download':
      case 'update':
        haptic.tap();
        void withManager((m) => m.enqueue(state.kind === 'update' && checks[p.id]?.version ? { ...p, version: checks[p.id].version! } : p, path));
        return;
      case 'locked':
      case 'expired':
        router.push('/premium');
        return;
      case 'read':
        openReader(p);
        return;
      case 'downloading':
      case 'waiting':
        void withManager((m) => m.cancel(p.id));
        return;
      case 'failed':
        if (!state.retryable && p.access === 'premium' && !premium) router.push('/premium');
        else void withManager((m) => m.retry(p, path));
    }
  };

  const press = (p: LibraryPaper, state: RowState) => {
    if (state.kind === 'read' || state.kind === 'update') openReader(p);
    else if (state.kind === 'download' || state.kind === 'locked' || state.kind === 'expired') act(p, state);
  };

  const askDelete = (p: LibraryPaper) => {
    if (!localById.has(p.id)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(p.title, 'Delete this paper from your phone? You can download it again later.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void withManager((m) => m.remove(p.id)) },
    ]);
  };

  const more = async () => {
    if (!list.next) return;
    setMoreBusy(true);
    try {
      const page = await libraryApi.papers(path, filters, list.next);
      setList((l) => ({ ...l, items: [...l.items, ...page.items], next: page.next }));
    } catch (e) {
      Alert.alert('Past papers', asError(e).message);
    } finally {
      setMoreBusy(false);
    }
  };

  const clearFilters = () => {
    setSubject(undefined);
    setYear(undefined);
    setKind(undefined);
    setQuery('');
    setMine(false);
  };

  const offline = list.error?.code === 'offline';
  const onPhone = [...local.papers.map((l) => l.paper), ...local.queue.filter((i) => !localById.has(i.paper.id)).map((i) => i.paper)];
  const phoneBytes = local.papers.reduce((n, l) => n + l.paper.bytes, 0);
  const filtered = !!(subject || year || kind || filters.q || filters.specialty);

  return (
    <Screen headerPadding={16} header={<HndHeader title="Past exam papers" subtitle={`${info.short} · PDF`} onBack={() => (router.canGoBack() ? router.back() : router.navigate('/past-questions'))} />} bottomPad={24}>
      <View className="gap-space-md pb-space-md pt-space-sm">
        <View className="mx-margin flex-row gap-2">
          <Chip label="Library" on={view === 'library'} onPress={() => setView('library')} />
          <Chip label={`On this phone${local.papers.length ? ` (${local.papers.length})` : ''}`} on={view === 'phone'} onPress={() => setView('phone')} />
        </View>

        {view === 'library' ? (
          <>
            <View className="mx-margin flex-row items-center rounded-[20px] bg-surface-container-lowest px-3.5" style={{ boxShadow: '0 3px 0 0 #e2dfff', height: 48 }}>
              <Icon name="search" size={20} color={colors.outline} />
              <TextInput
                maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                value={query}
                onChangeText={setQuery}
                placeholder="Subject, year or code, e.g. 0570"
                placeholderTextColor={colors['outline-variant']}
                returnKeyType="search"
                autoCorrect={false}
                className="ml-2 flex-1 text-on-surface"
                style={{ fontSize: 16 }}
                accessibilityLabel="Search past papers"
              />
              {query ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={8}>
                  <Icon name="close" size={20} color={colors['on-surface-variant']} />
                </Pressable>
              ) : null}
            </View>

            {facets && facets.total > 0 ? (
              <View className="gap-1">
                {profile.specialization ? (
                  <ChipRow>
                    <Chip label="My programme" on={mine} onPress={() => setMine((v) => !v)} />
                  </ChipRow>
                ) : null}
                {facets.subjects.length > 1 ? (
                  <ChipRow>
                    <Chip label="All subjects" on={!subject} onPress={() => setSubject(undefined)} />
                    {facets.subjects
                      .filter((s) => s.id)
                      .map((s) => (
                        <Chip key={s.id} label={s.name} on={subject === s.id} onPress={() => setSubject(subject === s.id ? undefined : s.id!)} />
                      ))}
                  </ChipRow>
                ) : null}
                {facets.years.length > 1 ? (
                  <ChipRow label="Year:">
                    <Chip small label="All" on={!year} onPress={() => setYear(undefined)} />
                    {facets.years.map((y) => (
                      <Chip small key={y} label={String(y)} on={year === y} onPress={() => setYear(year === y ? undefined : y)} />
                    ))}
                  </ChipRow>
                ) : null}
                {facets.kinds.length > 1 ? (
                  <ChipRow label="Type:">
                    <Chip small label="All" on={!kind} onPress={() => setKind(undefined)} />
                    {facets.kinds.map((k) => (
                      <Chip small key={k} label={KIND_LABEL[k]} on={kind === k} onPress={() => setKind(kind === k ? undefined : k)} />
                    ))}
                  </ChipRow>
                ) : null}
              </View>
            ) : null}

            <View className="gap-3 px-margin">
              {loading ? <SkeletonCards /> : null}

              {!loading && list.error ? (
                <StateCard
                  image={images.offline}
                  title={offline ? 'You are offline. Your downloaded papers are under "On this phone".' : list.error.message}
                  action={offline && local.papers.length ? 'Open my downloads' : 'Try again'}
                  onAction={() => (offline && local.papers.length ? setView('phone') : setRetry((n) => n + 1))}
                />
              ) : null}

              {!loading && !list.error && list.items.length === 0 ? (
                filtered ? (
                  <StateCard image={images.thinking} title="No papers match these filters." action="Clear filters" onAction={clearFilters} />
                ) : (
                  <StateCard image={images.thinking} title={`No ${info.short} papers in the library yet. A paper is added only after we have checked its level, subject and year, and that we may share it.`} />
                )
              ) : null}

              {!loading && !list.error && list.items.length ? (
                <View className="flex-row items-center justify-between pt-1">
                  <Text variant="label-lg" className="text-on-surface">
                    {list.items.length}
                    {list.next ? '+' : ''} papers
                  </Text>
                  <Text variant="label-sm" className="text-outline">
                    Newest first
                  </Text>
                </View>
              ) : null}

              {!loading && !list.error
                ? list.items.map((p) => {
                    const state = stateOf(p);
                    return <LibraryPaperRow key={p.id} paper={p} state={state} onPress={() => press(p, state)} onAction={() => act(p, state)} onLongPress={() => askDelete(p)} />;
                  })
                : null}

              {!loading && list.next ? <TactileButton label={moreBusy ? 'Loading…' : 'More papers'} tone="outline" size="sm" disabled={moreBusy} onPress={more} /> : null}
            </View>
          </>
        ) : (
          <View className="gap-3 px-margin">
            <Text variant="body-sm" className="text-on-surface-variant">
              {local.papers.length
                ? `${local.papers.length} ${local.papers.length === 1 ? 'paper' : 'papers'} · ${formatSize(phoneBytes)}. They open with no connection. Press and hold a paper to delete it.`
                : 'Papers you download are kept here and open with no connection.'}
            </Text>
            {local.error ? <StateCard image={images.offline} title={local.error} /> : null}
            {local.ready && !local.error && onPhone.length === 0 ? (
              <StateCard image={images.thinking} title="Nothing downloaded yet." action="Browse the library" onAction={() => setView('library')} />
            ) : null}
            {onPhone.map((p) => {
              const check = checks[p.id];
              // A corrected copy on the server shows as an update; the row reads the newer version from the check.
              const shown = check?.status === 'published' && check.version && check.version > p.version ? { ...p, version: check.version } : p;
              const state = stateOf(shown);
              return (
                <View key={p.id} className="gap-1">
                  <LibraryPaperRow paper={p} state={state} onPress={() => press(shown, state)} onAction={() => act(shown, state)} onLongPress={() => askDelete(p)} />
                  {check?.status === 'gone' ? (
                    <Text variant="label-sm" className="px-2 text-on-surface-variant">
                      This paper has been taken out of the library. Your copy stays until you delete it.
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </View>
    </Screen>
  );
}

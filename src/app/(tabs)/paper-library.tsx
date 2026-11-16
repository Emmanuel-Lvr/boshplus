import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { SkeletonCards, StateCard } from '@/components/hnd/HndUi';
import { Btn, Chip, Col, Hdr, IconBtn, Note, SearchBox, Sect, Seg, T, kp } from '@/components/kit';
import { LibraryPaperRow } from '@/components/library/PaperLibraryUi';
import { Screen } from '@/components/layout/Screen';
import { t as tNow, useT } from '@/i18n';
import { formatSize, KIND_KEY, libraryApi, LibraryError, type LibraryFacets, type LibraryFilters, type LibraryPaper, type PaperCheck } from '@/library/api';
import type { RowState } from '@/library/state';
import { useLibraryActions } from '@/library/useLibraryActions';
import { useAcademicProfile } from '@/store/academic';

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

const asError = (e: unknown) => (e instanceof LibraryError ? e : new LibraryError(0, 'server', tNow('library.loadFailed')));

export default function PaperLibraryScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const profile = useAcademicProfile();
  const path = profile.path;
  const info = pathInfo(path);
  const actions = useLibraryActions(path);
  const local = actions.local;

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

  const stateOf = (paper: LibraryPaper): RowState => actions.stateOf(paper);
  const act = (paper: LibraryPaper, state: RowState) => actions.act(paper, state, checks[paper.id]?.version);
  const { openReader, askDelete, localById } = actions;

  const press = (paper: LibraryPaper, state: RowState) => {
    if (state.kind === 'read' || state.kind === 'update') openReader(paper);
    else if (state.kind === 'download' || state.kind === 'locked' || state.kind === 'expired') act(paper, state);
  };

  const more = async () => {
    if (!list.next) return;
    setMoreBusy(true);
    try {
      const page = await libraryApi.papers(path, filters, list.next);
      setList((l) => ({ ...l, items: [...l.items, ...page.items], next: page.next }));
    } catch (e) {
      Alert.alert(t('library.title'), asError(e).message);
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

  const chips = (children: React.ReactNode) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
      {children}
    </ScrollView>
  );

  return (
    <Screen bottomPad={24}>
      <Hdr inset={false} title={t('library.title')} onBack={() => (router.canGoBack() ? router.back() : router.navigate('/past-questions'))} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Seg
          accessibilityLabel={t('library.title')}
          value={view}
          onChange={setView}
          items={[
            { key: 'library', label: t('library.tabLibrary') },
            { key: 'phone', label: local.papers.length ? t('library.onPhoneCount', { n: local.papers.length }) : t('library.onPhone'), icon: 'download_done' },
          ]}
        />

        {view === 'library' ? (
          <>
            <SearchBox
              value={query}
              onChangeText={setQuery}
              placeholder={t('library.search')}
              accessibilityLabel={t('library.searchA11y')}
              returnKeyType="search"
              autoCorrect={false}
              right={query ? <IconBtn icon="close" label={t('papers.clearSearch')} onPress={() => setQuery('')} size={20} /> : undefined}
            />

            {facets && facets.total > 0 ? (
              <Col gap={8}>
                {chips(
                  <>
                    {profile.specialization ? <Chip icon="school" iconFill label={t('library.mine')} on={mine} onPress={() => setMine((v) => !v)} /> : null}
                    {facets.subjects.length > 1 ? <Chip label={t('library.allSubjects')} on={!subject} onPress={() => setSubject(undefined)} /> : null}
                    {facets.subjects.length > 1
                      ? facets.subjects
                          .filter((s) => s.id)
                          .map((s) => <Chip key={s.id} label={s.name} on={subject === s.id} onPress={() => setSubject(subject === s.id ? undefined : s.id!)} />)
                      : null}
                  </>,
                )}
                {facets.years.length > 1
                  ? chips(
                      <>
                        <T k="tag" color={p.sub}>
                          {t('library.year')}
                        </T>
                        <Chip label={t('library.allYears')} on={!year} onPress={() => setYear(undefined)} />
                        {facets.years.map((y) => (
                          <Chip key={y} label={String(y)} on={year === y} onPress={() => setYear(year === y ? undefined : y)} />
                        ))}
                      </>,
                    )
                  : null}
                {facets.kinds.length > 1
                  ? chips(
                      <>
                        <T k="tag" color={p.sub}>
                          {t('library.type')}
                        </T>
                        <Chip label={t('library.allKinds')} on={!kind} onPress={() => setKind(undefined)} />
                        {facets.kinds.map((k) => (
                          <Chip key={k} label={t(KIND_KEY[k])} on={kind === k} onPress={() => setKind(kind === k ? undefined : k)} />
                        ))}
                      </>,
                    )
                  : null}
              </Col>
            ) : null}

            <Col gap={12}>
              {loading ? <SkeletonCards /> : null}

              {!loading && list.error ? (
                <StateCard
                  image={images.offline}
                  title={offline ? t('library.offline') : list.error.message}
                  action={offline && local.papers.length ? t('library.openDownloads') : t('library.tryAgain')}
                  onAction={() => (offline && local.papers.length ? setView('phone') : setRetry((n) => n + 1))}
                />
              ) : null}

              {!loading && !list.error && list.items.length === 0 ? (
                filtered ? <StateCard image={images.thinking} title={t('library.noMatch')} action={t('library.clearFilters')} onAction={clearFilters} /> : <StateCard image={images.thinking} title={t('library.empty', { short: info.short })} />
              ) : null}

              {!loading && !list.error && list.items.length ? (
                <Sect
                  title={t('ec.realThing')}
                  right={
                    <Col>
                      <T k="tag" color={p.sub} style={{ textAlign: 'right' }}>
                        {list.items.length === 1 && !list.next ? t('papers.countOne') : t('papers.count', { n: `${list.items.length}${list.next ? '+' : ''}` })}
                      </T>
                      <T k="tag" color={p.mute} style={{ textAlign: 'right' }}>
                        {t('library.newest')}
                      </T>
                    </Col>
                  }
                />
              ) : null}

              {!loading && !list.error
                ? list.items.map((paper) => {
                    const state = stateOf(paper);
                    return <LibraryPaperRow key={paper.id} paper={paper} state={state} onPress={() => press(paper, state)} onAction={() => act(paper, state)} onLongPress={() => askDelete(paper)} />;
                  })
                : null}

              {!loading && list.next ? <Btn tone="ghost" label={moreBusy ? t('library.loading') : t('library.more')} disabled={moreBusy} onPress={more} /> : null}
            </Col>
          </>
        ) : (
          <Col gap={12}>
            <T k="sm" color={p.sub}>
              {local.papers.length
                ? t('library.phoneSummary', { count: local.papers.length === 1 ? t('papers.countOne') : t('papers.count', { n: local.papers.length }), size: formatSize(phoneBytes) })
                : t('library.phoneNote')}
            </T>
            {local.error ? <StateCard image={images.offline} title={local.error} /> : null}
            {local.ready && !local.error && onPhone.length === 0 ? <StateCard image={images.thinking} title={t('library.nothing')} action={t('library.browse')} onAction={() => setView('library')} /> : null}
            {onPhone.map((paper) => {
              const check = checks[paper.id];
              // A corrected copy on the server shows as an update; the row reads the newer version from the check.
              const shown = check?.status === 'published' && check.version && check.version > paper.version ? { ...paper, version: check.version } : paper;
              const state = stateOf(shown);
              return (
                <Col key={paper.id} gap={4}>
                  <LibraryPaperRow paper={paper} state={state} onPress={() => press(shown, state)} onAction={() => act(shown, state)} onLongPress={() => askDelete(paper)} />
                  {check?.status === 'gone' ? (
                    <T k="tag" color={p.sub} style={{ paddingHorizontal: 8 }}>
                      {t('library.gone')}
                    </T>
                  ) : null}
                </Col>
              );
            })}
          </Col>
        )}

        <Note>{t('ec.offlineNoteBody')}</Note>
      </View>
    </Screen>
  );
}

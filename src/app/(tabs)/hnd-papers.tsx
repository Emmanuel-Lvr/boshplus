import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { PaperCard, QuestionCard, SelectionBar, SkeletonCards, StateCard } from '@/components/hnd/HndUi';
import { PdfSheet, type SheetMode } from '@/components/hnd/PdfSheet';
import { Btn, Chip, Col, Hdr, IconBtn, Note, Row, SearchBox, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { hndApi, type HndFacets, type HndFilters, type HndQuestion, type PaperSummary } from '@/hnd/api';
import { MAX_CHOSEN, paperCount, toChosen, useHndSelection } from '@/hnd/selection';
import { t as tNow, useT } from '@/i18n';
import { haptic } from '@/lib/haptics';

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

const message = (e: unknown) => (e instanceof Error ? e.message : tNow('library.loadFailed'));

export default function HndPapersScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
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
      Alert.alert(t('hnd.title'), message(e));
    } finally {
      setMoreBusy(false);
    }
  };

  const tick = (q: HndQuestion) => {
    haptic.select();
    if (!toggle(toChosen(q, { subject: q.paper?.subject ?? null, year: q.paper?.year ?? null }))) Alert.alert(t('hnd.title'), t('hnd.max', { n: MAX_CHOSEN }));
  };

  const total = facets ? facets.subjects.reduce((n, s) => n + s.papers, 0) : 0;
  const years = facets?.years ?? [];
  const list = searching ? found : papers;
  const shown = `${list.items.length}${list.next ? '+' : ''}`;
  const countLabel = searching ? t('hnd.found', { n: shown }) : shown === '1' ? t('papers.resultOne') : t('papers.results', { n: shown });

  return (
    <Screen bottomPad={chosen.length ? 24 : 24} footer={chosen.length ? <SelectionBar count={chosen.length} papers={paperCount(chosen)} onClear={clear} onMake={() => setSheet({ mode: { kind: 'builder' }, n: Date.now() })} /> : undefined}>
      <Hdr
        inset={false}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/past-questions'))}
        right={
          <Col f1 style={{ paddingLeft: 4 }}>
            <T k="h3" numberOfLines={1}>
              {t('hnd.title')}
            </T>
            <T k="tag" color={p.sub} numberOfLines={1}>
              {t('hnd.subtitle')}
            </T>
          </Col>
        }
      />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Note icon="history_edu" iconColor={p.primary}>
          {t('hnd.intro')}
          {total ? `\n${total === 1 ? t('papers.countOne') : t('papers.count', { n: total })}${years.length ? ` · ${Math.min(...years)}–${Math.max(...years)}` : ''}` : ''}
        </Note>

        <SearchBox
          value={query}
          onChangeText={setQuery}
          placeholder={t('hnd.search')}
          accessibilityLabel={t('hnd.searchA11y')}
          returnKeyType="search"
          right={query ? <IconBtn icon="close" label={t('papers.clearSearch')} onPress={() => setQuery('')} size={20} /> : undefined}
        />

        {facets ? (
          <Col gap={8}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              <Chip label={t('hnd.allSubjects')} on={!subject} onPress={() => setSubject(undefined)} />
              {facets.subjects.map((s) => (
                <Chip key={s.name} label={s.name} on={subject === s.name} onPress={() => setSubject(subject === s.name ? undefined : s.name)} />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
              <T k="tag" color={p.sub}>
                {t('library.year')}
              </T>
              <Chip label={t('library.allYears')} on={!year} onPress={() => setYear(undefined)} />
              {facets.years.map((y) => (
                <Chip key={y} label={String(y)} on={year === y} onPress={() => setYear(year === y ? undefined : y)} />
              ))}
            </ScrollView>
          </Col>
        ) : null}

        <Col gap={12}>
          {!loading && !error ? (
            <Row between>
              <T k="h3">{searching ? t('hnd.matching') : t('hnd.papers')}</T>
              <T k="tag" color={p.primary}>
                {countLabel}
              </T>
            </Row>
          ) : null}

          {loading ? <SkeletonCards /> : null}
          {!loading && error ? <StateCard image={images.offline} title={error} action={t('library.tryAgain')} onAction={() => setRetry((n) => n + 1)} /> : null}
          {!loading && !error && list.items.length === 0 ? (
            <StateCard
              image={images.thinking}
              title={searching ? t('hnd.noMatchSearch', { q: search }) : t('hnd.noMatch')}
              action={t('library.clearFilters')}
              onAction={() => {
                setSubject(undefined);
                setYear(undefined);
                setQuery('');
              }}
            />
          ) : null}

          {!loading && !error && !searching ? papers.items.map((paper) => <PaperCard key={paper.id} paper={paper} picked={chosen.filter((c) => c.examId === paper.id).length} onPress={() => router.push({ pathname: '/hnd-paper', params: { id: paper.id } })} />) : null}
          {!loading && !error && searching
            ? found.items.map((q) => <QuestionCard key={q.id} q={q} checked={chosen.some((c) => c.id === q.id)} onToggle={() => tick(q)} source={`HND ${q.paper?.year ?? ''} · ${q.paper?.subject ?? t('hnd.paper')} · Q${q.number}`} />)
            : null}

          {!loading && list.next ? <Btn tone="soft" sm label={moreBusy ? t('library.loading') : searching ? t('hnd.moreQuestions') : t('library.more')} disabled={moreBusy} onPress={more} /> : null}
        </Col>
      </View>
      {sheet ? <PdfSheet key={sheet.n} mode={sheet.mode} onClose={() => setSheet(null)} /> : null}
    </Screen>
  );
}

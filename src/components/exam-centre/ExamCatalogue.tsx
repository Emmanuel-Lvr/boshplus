import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { pathInfo } from '@/academic';
import type { AcademicPath } from '@/academic/types';
import { images } from '@/assets';
import { SubjectTile } from '@/components/exam-centre/SubjectTile';
import { PaperCard, SkeletonCards, StateCard } from '@/components/hnd/HndUi';
import { Btn, Chip, Col, IconBtn, KCard, LinkBtn, Ms, Note, Row, SearchBox, T, kp } from '@/components/kit';
import { toneFor } from '@/components/library/LibraryPaperCard';
import { LibraryPaperRow } from '@/components/library/PaperLibraryUi';
import { PapersCatalogue } from '@/components/papers/PapersCatalogue';
import { GameIcon } from '@/components/ui/GameIcon';
import { searchContent } from '@/content/search';
import { getPastPapers, type PastPaper } from '@/data/past-questions';
import { filtersFor, PREVIEW, rememberPaper, searchTerm, sourceFrom, type SourceFilter } from '@/exam-centre/catalogue';
import { hndApi, HndError, type PaperSummary } from '@/hnd/api';
import { t as tNow, useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { KIND_KEY, libraryApi, LibraryError, type LibraryFacets, type LibraryFilters, type LibraryPaper } from '@/library/api';
import { useLibraryActions } from '@/library/useLibraryActions';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { usePapersStore } from '@/store/papers';

import { SourceBadge } from './SourceBadge';

/**
 * The Exam Centre's Exams part: one place to find a paper from any source. "All" shows the first few of each source with a
 * "See all"; a single source shows its whole list. Ollie's practice papers keep their own screen (search, filters, writing a new
 * paper, PDFs), shown as it is.
 */

const FILTER_LABEL: Record<SourceFilter, StringKey> = { all: 'exams.sourceAll', official: 'exams.sourceOfficial', typed: 'exams.sourceTyped', ai: 'exams.sourceAi' };

export function ExamCatalogue() {
  const t = useT();
  const router = useRouter();
  const path = useAcademicProfile().path;
  const filter = sourceFrom(path, useLocalSearchParams<{ source?: string }>().source);
  const [query, setQuery] = useState('');
  const [q, setQ] = useState<string | undefined>();

  // Typing settles for 400 ms before a search is sent.
  useEffect(() => {
    const timer = setTimeout(() => setQ(searchTerm(query)), 400);
    return () => clearTimeout(timer);
  }, [query]);

  const show = (next: SourceFilter) => {
    if (next === filter) return;
    haptic.select();
    router.setParams({ source: next });
  };

  return (
    <View style={{ gap: 16 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        {filtersFor(path).map((f) => (
          <Chip key={f} label={t(FILTER_LABEL[f])} on={f === filter} onPress={() => show(f)} />
        ))}
      </ScrollView>

      {filter === 'ai' ? (
        <PapersCatalogue embedded />
      ) : (
        <>
          <SearchBox
            value={query}
            onChangeText={setQuery}
            placeholder={t('exams.search')}
            returnKeyType="search"
            autoCorrect={false}
            right={query ? <IconBtn icon="close" label={t('papers.clearSearch')} onPress={() => setQuery('')} size={36} /> : undefined}
          />

          {filter === 'all' ? (
            <>
              <OfficialSection path={path} q={q} preview onSeeAll={() => show('official')} />
              {path === 'HND' ? <TypedSection q={q} preview onSeeAll={() => show('typed')} /> : null}
              <AiSection path={path} q={q} onSeeAll={() => show('ai')} />
            </>
          ) : null}
          {filter === 'official' ? <OfficialSection path={path} q={q} /> : null}
          {filter === 'typed' ? <TypedSection q={q} /> : null}
        </>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ parts */

function SectionHead({ title, note, onSeeAll }: { title: string; note?: string; onSeeAll?: () => void }) {
  const t = useT();
  return (
    <Row gap={8} between>
      <Col f1>
        <T k="h3" accessibilityRole="header">
          {title}
        </T>
        {note ? (
          <T k="sm" color={kp().sub}>
            {note}
          </T>
        ) : null}
      </Col>
      {onSeeAll ? <LinkBtn label={t('exams.seeAll')} accessibilityLabel={`${t('exams.seeAll')}: ${title}`} onPress={onSeeAll} /> : null}
    </Row>
  );
}

/** A labelled, sideways-scrolling row of filter chips. */
function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Col gap={4}>
      <T k="lbl" color={kp().sub}>
        {label}
      </T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        {children}
      </ScrollView>
    </Col>
  );
}

/** A quiet line in "All" when a source has nothing to show, so one empty source does not fill the screen. */
function QuietNote({ children }: { children: ReactNode }) {
  return <Note>{children as string}</Note>;
}

interface Loaded<T> {
  key: string;
  items: T[];
  next: string | null;
  error: { code: string; message: string } | null;
}

const asError = (e: unknown) => (e instanceof LibraryError || e instanceof HndError ? { code: e.code, message: e.message } : { code: 'server', message: tNow('library.loadFailed') });

function OfficialSection({ path, q, preview, onSeeAll }: { path: AcademicPath; q?: string; preview?: boolean; onSeeAll?: () => void }) {
  const t = useT();
  const router = useRouter();
  const short = pathInfo(path).short;
  const actions = useLibraryActions(path);
  const [facets, setFacets] = useState<LibraryFacets | null>(null);
  const [year, setYear] = useState<number | undefined>();
  const [kind, setKind] = useState<LibraryFilters['kind']>();
  const [retry, setRetry] = useState(0);
  const [list, setList] = useState<Loaded<LibraryPaper>>({ key: '', items: [], next: null, error: null });
  const [moreBusy, setMoreBusy] = useState(false);

  const filters: LibraryFilters = useMemo(() => (preview ? { q } : { q, year, kind }), [preview, q, year, kind]);
  const key = `${path}|${JSON.stringify(filters)}#${retry}`;
  const loading = list.key !== key;

  useEffect(() => {
    if (preview) return;
    libraryApi.facets(path).then(setFacets, () => setFacets(null));
  }, [path, preview]);

  useEffect(() => {
    let live = true;
    libraryApi.papers(path, filters).then(
      (page) => live && setList({ key, items: page.items, next: page.next, error: null }),
      (e) => live && setList({ key, items: [], next: null, error: asError(e) }),
    );
    return () => {
      live = false;
    };
  }, [path, filters, key]);

  const more = async () => {
    if (!list.next) return;
    setMoreBusy(true);
    try {
      const page = await libraryApi.papers(path, filters, list.next);
      setList((l) => ({ ...l, items: [...l.items, ...page.items], next: page.next }));
    } catch (e) {
      setList((l) => ({ ...l, error: asError(e) }));
    } finally {
      setMoreBusy(false);
    }
  };

  const open = (p: LibraryPaper) => {
    rememberPaper(p);
    router.push({ pathname: '/exam-paper', params: { id: p.id } });
  };

  const items = preview ? list.items.slice(0, PREVIEW) : list.items;
  const offline = list.error?.code === 'offline';

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title={t('exams.officialTitle')} note={t('exams.officialNote', { short })} onSeeAll={preview && list.items.length ? onSeeAll : undefined} />

      {!preview && facets && (facets.years.length > 1 || facets.kinds.length > 1) ? (
        <View style={{ gap: 8 }}>
          {facets.years.length > 1 ? (
            <FilterRow label={t('library.year')}>
              <Chip label={t('library.allYears')} on={!year} onPress={() => setYear(undefined)} />
              {facets.years.map((y) => (
                <Chip key={y} label={String(y)} on={year === y} onPress={() => setYear(year === y ? undefined : y)} />
              ))}
            </FilterRow>
          ) : null}
          {facets.kinds.length > 1 ? (
            <FilterRow label={t('library.type')}>
              <Chip label={t('library.allKinds')} on={!kind} onPress={() => setKind(undefined)} />
              {facets.kinds.map((k) => (
                <Chip key={k} label={t(KIND_KEY[k])} on={kind === k} onPress={() => setKind(kind === k ? undefined : k)} />
              ))}
            </FilterRow>
          ) : null}
        </View>
      ) : null}

      {loading ? <SkeletonCards /> : null}

      {!loading && list.error ? (
        preview ? (
          <QuietNote>{offline ? t('exams.officialOffline') : list.error.message}</QuietNote>
        ) : (
          <StateCard image={images.offline} title={offline ? t('library.offline') : list.error.message} action={t('library.tryAgain')} onAction={() => setRetry((n) => n + 1)} />
        )
      ) : null}

      {!loading && !list.error && list.items.length === 0 ? (
        preview ? <QuietNote>{q ? t('exams.noMatch') : t('library.empty', { short })}</QuietNote> : <StateCard image={q || year || kind ? images.search : images.thinking} title={q || year || kind ? t('library.noMatch') : t('library.empty', { short })} />
      ) : null}

      {!loading && !list.error
        ? items.map((p) => {
            const state = actions.stateOf(p);
            return <LibraryPaperRow key={p.id} paper={p} state={state} badge={<SourceBadge source="official" />} onPress={() => open(p)} onAction={() => actions.act(p, state)} onLongPress={() => actions.askDelete(p)} />;
          })
        : null}

      {!preview && !loading && list.next ? <Btn tone="soft" sm label={moreBusy ? t('library.loading') : t('library.more')} disabled={moreBusy} onPress={more} /> : null}
      {!preview ? <Btn tone="soft" sm label={actions.local.papers.length ? t('library.onPhoneCount', { n: actions.local.papers.length }) : t('library.onPhone')} icon="offline_pin" onPress={() => router.push('/study-library')} /> : null}
    </View>
  );
}

function TypedSection({ q, preview, onSeeAll }: { q?: string; preview?: boolean; onSeeAll?: () => void }) {
  const t = useT();
  const router = useRouter();
  const [retry, setRetry] = useState(0);
  const [list, setList] = useState<Loaded<PaperSummary>>({ key: '', items: [], next: null, error: null });
  const [moreBusy, setMoreBusy] = useState(false);
  const key = `${q ?? ''}#${retry}`;
  const loading = list.key !== key;

  useEffect(() => {
    let live = true;
    hndApi.papers({ q }).then(
      (page) => live && setList({ key, items: page.items, next: page.next, error: null }),
      (e) => live && setList({ key, items: [], next: null, error: asError(e) }),
    );
    return () => {
      live = false;
    };
  }, [q, key]);

  const more = async () => {
    if (!list.next) return;
    setMoreBusy(true);
    try {
      const page = await hndApi.papers({ q }, list.next);
      setList((l) => ({ ...l, items: [...l.items, ...page.items], next: page.next }));
    } catch (e) {
      setList((l) => ({ ...l, error: asError(e) }));
    } finally {
      setMoreBusy(false);
    }
  };

  const items = preview ? list.items.slice(0, PREVIEW) : list.items;
  const offline = list.error?.code === 'offline';

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title={t('exams.typedTitle')} note={t('exams.typedNote')} onSeeAll={preview && list.items.length ? onSeeAll : undefined} />
      {loading ? <SkeletonCards /> : null}
      {!loading && list.error ? (
        preview ? (
          <QuietNote>{offline ? t('exams.typedOffline') : list.error.message}</QuietNote>
        ) : (
          <StateCard image={images.offline} title={offline ? t('library.offline') : list.error.message} action={t('library.tryAgain')} onAction={() => setRetry((n) => n + 1)} />
        )
      ) : null}
      {!loading && !list.error && list.items.length === 0 ? (preview ? <QuietNote>{q ? t('exams.noMatch') : t('exams.typedEmpty')}</QuietNote> : <StateCard image={q ? images.search : images.thinking} title={q ? t('library.noMatch') : t('exams.typedEmpty')} />) : null}
      {!loading && !list.error ? items.map((p) => <PaperCard key={p.id} paper={p} badge={<SourceBadge source="typed" />} onPress={() => router.push({ pathname: '/hnd-paper', params: { id: p.id } })} />) : null}
      {!preview && !loading && list.next ? <Btn tone="soft" sm label={moreBusy ? t('library.loading') : t('library.more')} disabled={moreBusy} onPress={more} /> : null}
    </View>
  );
}

function AiSection({ path, q, onSeeAll }: { path: AcademicPath; q?: string; onSeeAll: () => void }) {
  const t = useT();
  const router = useRouter();
  const premium = usePremium();
  const aiPapers = useAiPapers((s) => s.papers);
  const best = usePapersStore((s) => s.best);
  const sessions = usePapersStore((s) => s.sessions);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store is read through `getPastPapers`; `aiPapers` says when to read it again.
  const papers = useMemo(() => (q ? searchContent(q, path).papers : getPastPapers(path)), [q, path, aiPapers]);

  const practice = (paper: PastPaper) => {
    if (!paper.free && !premium) router.push('/paywall');
    else router.push({ pathname: '/exam', params: { paper: paper.id } });
  };

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title={t('exams.aiTitle')} note={t('exams.aiNote')} onSeeAll={papers.length ? onSeeAll : undefined} />
      {papers.length === 0 ? (
        q ? (
          <QuietNote>{t('exams.noMatch')}</QuietNote>
        ) : (
          <KCard flat style={{ gap: 8 }}>
            <T k="sm" color={kp().sub}>
              {t('exams.aiEmpty')}
            </T>
            <Btn tone="soft" sm label={t('exams.aiWrite')} icon="auto_awesome" onPress={() => router.push('/exam-create')} />
          </KCard>
        )
      ) : (
        [
          <Btn key="create" tone="soft" sm label={t('exams.createExam')} icon="edit_note" onPress={() => router.push('/exam-create')} />,
          ...papers.slice(0, PREVIEW).map((p) => <AiPaperCard key={p.id} paper={p} best={best[p.id]} answered={sessions[p.id]?.answers.length} locked={!p.free && !premium} onPress={() => practice(p)} />),
        ]
      )}
    </View>
  );
}

export function AiPaperCard({ paper, best, answered, locked, onPress }: { paper: PastPaper; best?: { correct: number; total: number }; answered?: number; locked: boolean; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const status = best ? t('exams.aiBest', { pct: Math.round((best.correct / Math.max(1, best.total)) * 100) }) : answered ? t('papers.questionsDone', { done: answered, total: paper.questions.length }) : null;
  return (
    <KCard onPress={onPress} accessibilityLabel={`${paper.subject}, ${paper.label}. ${t('exams.badgeAi')}`} style={{ gap: 10 }}>
      <SourceBadge source="ai" />
      <Row gap={12}>
        <SubjectTile subjectId={paper.subjectId} tone={toneFor(paper.subjectId)} />
        <Col f1>
          <T w="800" numberOfLines={2}>
            {paper.subject} · {paper.label}
          </T>
          <T k="sm" color={p.sub}>
            {[t('hnd.questionCount', { n: paper.questions.length }), t('exams.minutes', { n: paper.durationMin }), status].filter(Boolean).join(' · ')}
          </T>
        </Col>
        {locked ? <GameIcon name="crown" size={22} /> : <Ms name="chevron_right" color={p.mute} />}
      </Row>
    </KCard>
  );
}

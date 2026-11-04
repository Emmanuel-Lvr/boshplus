import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { pathInfo } from '@/academic';
import type { AcademicPath } from '@/academic/types';
import { images } from '@/assets';
import { Chip, ChipRow, MetaRow, PaperCard, SkeletonCards, StateCard, SubjectTile } from '@/components/hnd/HndUi';
import { LibraryPaperRow } from '@/components/library/PaperLibraryUi';
import { PapersCatalogue } from '@/components/papers/PapersCatalogue';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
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
import { colors, FONT_SCALE_CAP } from '@/theme';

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
    <View className="gap-space-md">
      <View className="-mx-margin">
        <ChipRow>
          {filtersFor(path).map((f) => (
            <Chip key={f} label={t(FILTER_LABEL[f])} on={f === filter} onPress={() => show(f)} />
          ))}
        </ChipRow>
      </View>

      {filter === 'ai' ? (
        <PapersCatalogue embedded />
      ) : (
        <>
          <View className="h-12 flex-row items-center rounded-[20px] bg-surface-container-lowest px-3.5" style={{ boxShadow: '0 3px 0 0 #e2dfff' }}>
            <Icon name="search" size={20} color={colors.outline} />
            <TextInput
              maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              value={query}
              onChangeText={setQuery}
              placeholder={t('exams.search')}
              placeholderTextColor={colors['outline-variant']}
              returnKeyType="search"
              autoCorrect={false}
              className="ml-2 flex-1 text-on-surface"
              style={{ fontSize: 16 }}
              accessibilityLabel={t('exams.search')}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('papers.clearSearch')} onPress={() => setQuery('')} hitSlop={8}>
                <Icon name="close" size={20} color={colors['on-surface-variant']} />
              </Pressable>
            ) : null}
          </View>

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
    <View className="flex-row items-end justify-between gap-2">
      <View className="min-w-0 flex-1">
        <Text variant="headline-sm" accessibilityRole="header">
          {title}
        </Text>
        {note ? (
          <Text variant="body-sm" className="text-on-surface-variant">
            {note}
          </Text>
        ) : null}
      </View>
      {onSeeAll ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('exams.seeAll')}: ${title}`} onPress={onSeeAll} className="min-h-11 justify-center" hitSlop={6}>
          <Text variant="label-md" weight="900" className="text-primary">
            {t('exams.seeAll')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A quiet line in "All" when a source has nothing to show, so one empty source does not fill the screen. */
function QuietNote({ children }: { children: ReactNode }) {
  return (
    <View className="rounded-2xl bg-surface-container-low px-4 py-3">
      <Text variant="body-sm" className="text-on-surface-variant">
        {children}
      </Text>
    </View>
  );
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
    <View className="gap-3">
      <SectionHead title={t('exams.officialTitle')} note={t('exams.officialNote', { short })} onSeeAll={preview && list.items.length ? onSeeAll : undefined} />

      {!preview && facets && (facets.years.length > 1 || facets.kinds.length > 1) ? (
        <View className="-mx-margin gap-1">
          {facets.years.length > 1 ? (
            <ChipRow label={t('library.year')}>
              <Chip small label={t('library.allYears')} on={!year} onPress={() => setYear(undefined)} />
              {facets.years.map((y) => (
                <Chip small key={y} label={String(y)} on={year === y} onPress={() => setYear(year === y ? undefined : y)} />
              ))}
            </ChipRow>
          ) : null}
          {facets.kinds.length > 1 ? (
            <ChipRow label={t('library.type')}>
              <Chip small label={t('library.allKinds')} on={!kind} onPress={() => setKind(undefined)} />
              {facets.kinds.map((k) => (
                <Chip small key={k} label={t(KIND_KEY[k])} on={kind === k} onPress={() => setKind(kind === k ? undefined : k)} />
              ))}
            </ChipRow>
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
        preview ? <QuietNote>{q ? t('exams.noMatch') : t('library.empty', { short })}</QuietNote> : <StateCard image={images.thinking} title={q || year || kind ? t('library.noMatch') : t('library.empty', { short })} />
      ) : null}

      {!loading && !list.error
        ? items.map((p) => {
            const state = actions.stateOf(p);
            return <LibraryPaperRow key={p.id} paper={p} state={state} badge={<SourceBadge source="official" />} onPress={() => open(p)} onAction={() => actions.act(p, state)} onLongPress={() => actions.askDelete(p)} />;
          })
        : null}

      {!preview && !loading && list.next ? <TactileButton label={moreBusy ? t('library.loading') : t('library.more')} tone="outline" size="sm" disabled={moreBusy} onPress={more} /> : null}
      {!preview ? <TactileButton label={actions.local.papers.length ? t('library.onPhoneCount', { n: actions.local.papers.length }) : t('library.onPhone')} tone="soft" size="sm" leadingIcon="offline_pin" onPress={() => router.push('/study-library')} /> : null}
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
    <View className="gap-3">
      <SectionHead title={t('exams.typedTitle')} note={t('exams.typedNote')} onSeeAll={preview && list.items.length ? onSeeAll : undefined} />
      {loading ? <SkeletonCards /> : null}
      {!loading && list.error ? (
        preview ? (
          <QuietNote>{offline ? t('exams.typedOffline') : list.error.message}</QuietNote>
        ) : (
          <StateCard image={images.offline} title={offline ? t('library.offline') : list.error.message} action={t('library.tryAgain')} onAction={() => setRetry((n) => n + 1)} />
        )
      ) : null}
      {!loading && !list.error && list.items.length === 0 ? (preview ? <QuietNote>{q ? t('exams.noMatch') : t('exams.typedEmpty')}</QuietNote> : <StateCard image={images.thinking} title={q ? t('library.noMatch') : t('exams.typedEmpty')} />) : null}
      {!loading && !list.error ? items.map((p) => <PaperCard key={p.id} paper={p} badge={<SourceBadge source="typed" />} onPress={() => router.push({ pathname: '/hnd-paper', params: { id: p.id } })} />) : null}
      {!preview && !loading && list.next ? <TactileButton label={moreBusy ? t('library.loading') : t('library.more')} tone="outline" size="sm" disabled={moreBusy} onPress={more} /> : null}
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
    <View className="gap-3">
      <SectionHead title={t('exams.aiTitle')} note={t('exams.aiNote')} onSeeAll={papers.length ? onSeeAll : undefined} />
      {papers.length === 0 ? (
        q ? (
          <QuietNote>{t('exams.noMatch')}</QuietNote>
        ) : (
          <View className="gap-2 rounded-2xl bg-surface-container-low p-4">
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('exams.aiEmpty')}
            </Text>
            <TactileButton label={t('exams.aiWrite')} tone="soft" size="sm" leadingIcon="auto_awesome" onPress={() => router.push('/exam-create')} />
          </View>
        )
      ) : (
        [
          <TactileButton key="create" label={t('exams.createExam')} tone="soft" size="sm" leadingIcon="edit_note" onPress={() => router.push('/exam-create')} />,
          ...papers.slice(0, PREVIEW).map((p) => <AiPaperCard key={p.id} paper={p} best={best[p.id]} answered={sessions[p.id]?.answers.length} locked={!p.free && !premium} onPress={() => practice(p)} />),
        ]
      )}
    </View>
  );
}

export function AiPaperCard({ paper, best, answered, locked, onPress }: { paper: PastPaper; best?: { correct: number; total: number }; answered?: number; locked: boolean; onPress: () => void }) {
  const t = useT();
  const status = best ? t('exams.aiBest', { pct: Math.round((best.correct / Math.max(1, best.total)) * 100) }) : answered ? t('papers.questionsDone', { done: answered, total: paper.questions.length }) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${paper.subject}, ${paper.label}. ${t('exams.badgeAi')}`}
      onPress={onPress}
      className="rounded-[20px] bg-surface-container-lowest p-space-md active:translate-y-[3px]"
      style={{ boxShadow: '0 4px 0 0 #e2dfff' }}
    >
      <View className="mb-2">
        <SourceBadge source="ai" />
      </View>
      <View className="flex-row items-center gap-3">
        <SubjectTile subject={paper.subject} />
        <View className="min-w-0 flex-1">
          <Text variant="body-lg" weight="800" className="text-on-surface" numberOfLines={2}>
            {paper.subject} · {paper.label}
          </Text>
          <MetaRow items={[t('hnd.questionCount', { n: paper.questions.length }), t('exams.minutes', { n: paper.durationMin }), status]} />
        </View>
        {locked ? <Icon name="workspace_premium" size={22} color={colors.secondary} /> : <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />}
      </View>
    </Pressable>
  );
}

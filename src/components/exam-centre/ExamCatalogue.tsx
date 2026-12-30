import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { pathInfo } from '@/academic';
import type { AcademicPath } from '@/academic/types';
import { images } from '@/assets';
import { SubjectTile } from '@/components/exam-centre/SubjectTile';
import { Bar, Btn, Col, IconBtn, K, KCard, Ms, Row, SearchBox, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, SoftChip } from '@/components/kit/SoftParts';
import { toneFor } from '@/components/library/LibraryPaperCard';
import { BUTTON_LABEL, statusLine } from '@/components/library/PaperLibraryUi';
import { PapersCatalogue } from '@/components/papers/PapersCatalogue';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { searchContent } from '@/content/search';
import { getPastPapers, type PastPaper } from '@/data/past-questions';
import { filtersFor, PREVIEW, PREVIEW_AI, rememberPaper, searchTerm, sourceFrom, type SourceFilter } from '@/exam-centre/catalogue';
import { openAttemptFor, useExams } from '@/exams/store';
import { hndApi, HndError, type PaperSummary } from '@/hnd/api';
import { t as tNow, useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { KIND_KEY, libraryApi, LibraryError, type LibraryFacets, type LibraryFilters, type LibraryPaper } from '@/library/api';
import type { RowState } from '@/library/state';
import { useLibraryActions } from '@/library/useLibraryActions';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { usePapersStore } from '@/store/papers';

import { Chips, PartHead, RowCard, SoftRow, SoftState, SubjectPic, Tag, keepNumber, softField } from './ExamParts';
import { SourceBadge } from './SourceBadge';

/**
 * The Exam Centre's Papers part (canvas "BoshPlus Exams redesign"): one place to find a paper from any source. "All" shows the
 * first few of each source with a "See all"; a single source shows its whole list, and "On this phone" what opens with no
 * connection. Ollie's practice papers keep their own list (search, filters, saving, PDFs) under their "See all".
 */

const FILTER_LABEL: Record<SourceFilter, StringKey> = { all: 'exams.sourceAll', official: 'xn.official', typed: 'exams.sourceTyped', ai: 'exams.sourceAi', phone: 'library.onPhone' };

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
    if (next !== filter) router.setParams({ source: next });
  };

  return (
    <View style={{ gap: 16 }}>
      {filter === 'ai' || filter === 'phone' ? null : (
        <SearchBox
          value={query}
          onChangeText={setQuery}
          placeholder={t('exams.search')}
          returnKeyType="search"
          autoCorrect={false}
          style={softField()}
          right={query ? <IconBtn icon="close" label={t('papers.clearSearch')} onPress={() => setQuery('')} size={36} /> : undefined}
        />
      )}
      <Chips>
        {filtersFor(path).map((f) => (
          <SoftChip key={f} label={t(FILTER_LABEL[f])} on={f === filter} onPress={() => show(f)} />
        ))}
      </Chips>

      {filter === 'all' ? (
        <View style={{ gap: 22 }}>
          <AiSection path={path} q={q} onSeeAll={() => show('ai')} />
          <OfficialSection path={path} q={q} preview onSeeAll={() => show('official')} />
          {path === 'HND' ? <TypedSection q={q} preview onSeeAll={() => show('typed')} /> : null}
        </View>
      ) : null}
      {filter === 'ai' ? <PapersCatalogue embedded /> : null}
      {filter === 'official' ? <OfficialSection path={path} q={q} /> : null}
      {filter === 'typed' ? <TypedSection q={q} /> : null}
      {filter === 'phone' ? <PhoneSection path={path} onBrowse={() => show('official')} /> : null}
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ parts */

function SectionHead({ title, note, onSeeAll }: { title: string; note?: string; onSeeAll?: () => void }) {
  const t = useT();
  return (
    <Col gap={2}>
      <PartHead title={title} link={onSeeAll ? t('exams.seeAll') : undefined} linkLabel={`${t('exams.seeAll')}: ${title}`} onLink={onSeeAll} />
      {note ? (
        <T size={14} lh={19} w="600" color={kp().sub} style={{ marginHorizontal: 2 }}>
          {note}
        </T>
      ) : null}
    </Col>
  );
}

/** A labelled, sideways-scrolling row of filter chips. */
function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Col gap={6}>
      <T k="lbl" color={kp().sub} style={{ marginHorizontal: 2 }}>
        {label}
      </T>
      <Chips>{children}</Chips>
    </Col>
  );
}

/** A quiet line in "All" when a source has nothing to show, so one empty source does not fill the screen. */
function QuietNote({ children }: { children: string }) {
  return (
    <SoftCard style={{ paddingVertical: 14 }}>
      <T size={14} lh={20} w="600" color={kp().sub}>
        {children}
      </T>
    </SoftCard>
  );
}

/** Three rows still on their way. */
function LoadingRows() {
  const t = useT();
  const s = soft();
  return (
    <View accessible accessibilityLabel={t('hnd.loadingPapers')}>
      <RowCard>
        {[0, 1, 2].map((i) => (
          <Row key={i} gap={12} style={{ minHeight: 62, borderTopWidth: i ? 1 : 0, borderTopColor: s.line }}>
            <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: s.track }} />
            <Col gap={8} f1>
              <View style={{ height: 14, width: '70%', borderRadius: 7, backgroundColor: s.track }} />
              <View style={{ height: 11, width: '45%', borderRadius: 6, backgroundColor: s.track }} />
            </Col>
          </Row>
        ))}
      </RowCard>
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

/** What an official paper's row can do now: save it, read it, stop or retry a download, or see Premium. Beside the row, so a screen reader finds it. */
function PaperEnd({ state, title, onPress }: { state: RowState; title: string; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const look = () => {
    switch (state.kind) {
      case 'read':
        return (
          <>
            <ArtIcon name="ui-done" size={20} />
            <T size={13} lh={18} w="900" color={s.doneInk}>
              {t('xn.saved')}
            </T>
          </>
        );
      case 'locked':
      case 'expired':
        return <ArtIcon name="ui-crown" size={28} />;
      case 'downloading':
        return (
          <>
            <ActivityIndicator size="small" color={K.violet} />
            <Ms name="close" size={20} color={p.sub} />
          </>
        );
      case 'waiting':
        return <Ms name="schedule" size={24} color={p.sub} />;
      case 'failed':
        return <Ms name="refresh" size={24} color={p.roseInk} />;
      case 'update':
        return <Ms name="sync" size={24} color={s.ink} />;
      default:
        return <Ms name="download" size={24} color={s.ink} />;
    }
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t(BUTTON_LABEL[state.kind])}: ${title}`} onPress={onPress} hitSlop={6}>
      {({ pressed }) => <View style={{ minWidth: 44, minHeight: 44, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'flex-end', opacity: pressed ? 0.6 : 1 }}>{look()}</View>}
    </Pressable>
  );
}

/** "June 2024 · 8 pages", leaving out what the paper's own title already says. */
function officialSub(p: LibraryPaper, t: ReturnType<typeof useT>): string {
  const when = [p.session, p.year].filter(Boolean).join(' ');
  return [p.subject && !p.title.includes(p.subject) ? p.subject : null, when && !p.title.includes(when) ? when : null, p.kind !== 'question_paper' ? t(KIND_KEY[p.kind]) : null, p.pages ? (p.pages === 1 ? t('library.pageOne') : t('library.pages', { n: p.pages })) : null]
    .filter(Boolean)
    .join(' · ');
}

function OfficialRow({ paper, first, actions, onOpen }: { paper: LibraryPaper; first: boolean; actions: ReturnType<typeof useLibraryActions>; onOpen: () => void }) {
  const t = useT();
  const p = kp();
  const state = actions.stateOf(paper);
  const status = state.kind === 'failed' || state.kind === 'update' || state.kind === 'expired' || state.kind === 'waiting' ? statusLine(state, t) : null;
  const pct = state.kind === 'downloading' ? state.pct : null;
  return (
    <SoftRow
      first={first}
      pic={<SubjectPic subjectId={paper.subjectId} name={paper.subject} size={42} />}
      title={paper.title}
      sub={status?.text ?? officialSub(paper, t)}
      subColor={status?.tone === 'warn' ? p.roseInk : undefined}
      onPress={onOpen}
      onLongPress={() => actions.askDelete(paper)}
      end={<PaperEnd state={state} title={paper.title} onPress={() => actions.act(paper, state)} />}
    >
      {pct !== null ? <Bar thin tone="violet" track={soft().track} value={pct} accessibilityLabel={`${pct}%`} style={{ marginBottom: 10 }} /> : null}
    </SoftRow>
  );
}

const useOpenOfficial = () => {
  const router = useRouter();
  return (p: LibraryPaper) => {
    rememberPaper(p);
    router.push({ pathname: '/exam-paper', params: { id: p.id } });
  };
};

function OfficialSection({ path, q, preview, onSeeAll }: { path: AcademicPath; q?: string; preview?: boolean; onSeeAll?: () => void }) {
  const t = useT();
  const short = pathInfo(path).short;
  const actions = useLibraryActions(path);
  const open = useOpenOfficial();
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

  const items = preview ? list.items.slice(0, PREVIEW) : list.items;
  const offline = list.error?.code === 'offline';

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title={t('exams.officialTitle')} note={t('exams.officialNote', { short })} onSeeAll={preview && list.items.length ? onSeeAll : undefined} />

      {!preview && facets && (facets.years.length > 1 || facets.kinds.length > 1) ? (
        <View style={{ gap: 10 }}>
          {facets.years.length > 1 ? (
            <FilterRow label={t('library.year')}>
              <SoftChip label={t('library.allYears')} on={!year} onPress={() => setYear(undefined)} />
              {facets.years.map((y) => (
                <SoftChip key={y} label={String(y)} on={year === y} onPress={() => setYear(year === y ? undefined : y)} />
              ))}
            </FilterRow>
          ) : null}
          {facets.kinds.length > 1 ? (
            <FilterRow label={t('library.type')}>
              <SoftChip label={t('library.allKinds')} on={!kind} onPress={() => setKind(undefined)} />
              {facets.kinds.map((k) => (
                <SoftChip key={k} label={t(KIND_KEY[k])} on={kind === k} onPress={() => setKind(kind === k ? undefined : k)} />
              ))}
            </FilterRow>
          ) : null}
        </View>
      ) : null}

      {loading ? <LoadingRows /> : null}

      {!loading && list.error ? (
        preview ? (
          <QuietNote>{offline ? t('exams.officialOffline') : list.error.message}</QuietNote>
        ) : (
          <SoftState image={images.offline} title={offline ? t('library.offline') : list.error.message}>
            <Btn tone="violet" label={t('library.tryAgain')} onPress={() => setRetry((n) => n + 1)} />
          </SoftState>
        )
      ) : null}

      {!loading && !list.error && list.items.length === 0 ? (
        preview ? <QuietNote>{q ? t('exams.noMatch') : t('library.empty', { short })}</QuietNote> : <SoftState image={q || year || kind ? images.search : images.thinking} title={q || year || kind ? t('library.noMatch') : t('library.empty', { short })} />
      ) : null}

      {!loading && !list.error && items.length ? (
        <RowCard>
          {items.map((p, i) => (
            <OfficialRow key={p.id} paper={p} first={i === 0} actions={actions} onOpen={() => open(p)} />
          ))}
        </RowCard>
      ) : null}

      {!preview && !loading && list.next ? <Btn tone="lilac" label={moreBusy ? t('library.loading') : t('library.more')} disabled={moreBusy} onPress={more} /> : null}
    </View>
  );
}

/** The official papers saved on this phone, and the ones on their way. */
function PhoneSection({ path, onBrowse }: { path: AcademicPath; onBrowse: () => void }) {
  const t = useT();
  const router = useRouter();
  const actions = useLibraryActions(path);
  const open = useOpenOfficial();
  const { local } = actions;
  const papers = [...new Map([...local.queue.map((x) => x.paper), ...local.papers.map((x) => x.paper)].map((p) => [p.id, p])).values()];
  return (
    <View style={{ gap: 14 }}>
      {local.error ? (
        <SoftState image={images.offline} title={local.error} />
      ) : papers.length ? (
        <>
          <SectionHead title={t('exams.officialTitle')} note={t('library.phoneNote')} />
          <RowCard>
            {papers.map((p, i) => (
              <OfficialRow key={p.id} paper={p} first={i === 0} actions={actions} onOpen={() => open(p)} />
            ))}
          </RowCard>
        </>
      ) : local.ready ? (
        <SoftState image={images.emptyFolder} title={t('library.nothing')} body={t('library.phoneNote')}>
          <Btn tone="violet" label={t('xn.findOfficial')} trailingIcon="arrow_forward" onPress={onBrowse} />
        </SoftState>
      ) : (
        <LoadingRows />
      )}
      <RowCard>
        <SoftRow first pic={<ArtIcon name="icon-saved" size={42} />} title={t('studyLibrary.title')} sub={t('studyLibrary.tileBody')} onPress={() => router.push('/study-library')} />
      </RowCard>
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
      {loading ? <LoadingRows /> : null}
      {!loading && list.error ? (
        preview ? (
          <QuietNote>{offline ? t('exams.typedOffline') : list.error.message}</QuietNote>
        ) : (
          <SoftState image={images.offline} title={offline ? t('exams.typedOffline') : list.error.message}>
            <Btn tone="violet" label={t('library.tryAgain')} onPress={() => setRetry((n) => n + 1)} />
          </SoftState>
        )
      ) : null}
      {!loading && !list.error && list.items.length === 0 ? (preview ? <QuietNote>{q ? t('exams.noMatch') : t('exams.typedEmpty')}</QuietNote> : <SoftState image={q ? images.search : images.thinking} title={q ? t('library.noMatch') : t('exams.typedEmpty')} />) : null}
      {!loading && !list.error && items.length ? (
        <RowCard>
          {items.map((p, i) => {
            const subject = p.subject ?? t('hnd.paper');
            return (
              <SoftRow
                key={p.id}
                first={i === 0}
                pic={<SubjectPic name={p.subject} size={42} />}
                title={['HND', p.year].filter(Boolean).join(' ') + ` · ${subject}`}
                sub={[p.paperNumber ? t('library.paperN', { n: p.paperNumber }) : null, t('hnd.questionCount', { n: p.questionCount })].filter(Boolean).join(' · ')}
                accessibilityLabel={t('hnd.cardA11y', { year: p.year ?? '', subject, n: p.questionCount })}
                onPress={() => router.push({ pathname: '/hnd-paper', params: { id: p.id } })}
              />
            );
          })}
        </RowCard>
      ) : null}
      {!preview && !loading && list.next ? <Btn tone="lilac" label={moreBusy ? t('library.loading') : t('library.more')} disabled={moreBusy} onPress={more} /> : null}
    </View>
  );
}

function AiSection({ path, q, onSeeAll }: { path: AcademicPath; q?: string; onSeeAll: () => void }) {
  const t = useT();
  const router = useRouter();
  const premium = usePremium();
  const aiPapers = useAiPapers((s) => s.papers);
  const best = usePapersStore((s) => s.best);
  const attempts = useExams((s) => s.attempts);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store is read through `getPastPapers`; `aiPapers` says when to read it again.
  const papers = useMemo(() => (q ? searchContent(q, path).papers : getPastPapers(path)), [q, path, aiPapers]);

  const sit = (paper: PastPaper) => {
    if (!paper.free && !premium) router.push('/paywall');
    else router.push({ pathname: '/exam', params: { paper: paper.id } });
  };

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title={t('exams.sourceAi')} note={t('xn.aiNote')} onSeeAll={papers.length ? onSeeAll : undefined} />
      {papers.length === 0 ? (
        q ? (
          <QuietNote>{t('exams.noMatch')}</QuietNote>
        ) : (
          <SoftState image={images.reading} title={t('exams.aiEmpty')}>
            <Btn tone="violet" label={t('exams.aiWrite')} trailingIcon="arrow_forward" onPress={() => router.push('/exam-create')} />
          </SoftState>
        )
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
          {papers.slice(0, PREVIEW_AI).map((p) => (
            <PaperCover key={p.id} paper={p} best={best[p.id]} open={!!openAttemptFor(attempts, p.id)} locked={!p.free && !premium} onPress={() => sit(p)} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/** One of Ollie's papers as a small cover: its subject, how it went (or that it is new, open or Premium), and its size. */
function PaperCover({ paper, best, open, locked, onPress }: { paper: PastPaper; best?: { correct: number; total: number }; open: boolean; locked: boolean; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const pct = best ? Math.round((best.correct / Math.max(1, best.total)) * 100) : null;
  const size = t('xn.sizeLine', { n: paper.questions.length, m: paper.durationMin });
  const status = locked ? t('profile.premium') : open ? t('xn.isOpen') : pct !== null ? t('exams.aiBest', { pct }) : t('xn.new');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${paper.subject}, ${paper.label}. ${status}. ${size}. ${t('exams.badgeAi')}`}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ width: 160 }}
    >
      {({ pressed }) => (
        <SoftCard style={{ padding: 12, flexGrow: 1, opacity: pressed ? 0.8 : 1 }}>
          <Row top between>
            <SubjectPic subjectId={paper.subjectId} name={paper.subject} size={54} />
            {locked ? (
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: p.goldBg }}>
                <ArtIcon name="ui-crown" size={23} />
              </View>
            ) : (
              <Tag small tone={open ? 'amber' : pct !== null ? 'mint' : 'gold'} label={status} />
            )}
          </Row>
          <T size={16} lh={21} w="900" numberOfLines={3} style={{ marginTop: 8 }}>
            {keepNumber(`${paper.subject} ${paper.label}`)}
          </T>
          <T size={13} lh={18} w="700" color={p.sub} style={{ marginTop: 2 }}>
            {size}
          </T>
        </SoftCard>
      )}
    </Pressable>
  );
}

/** One of Ollie's papers as a row (My Study Library). */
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

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { pathInfo } from '@/academic';
import { showMoment } from '@/components/moments/host';
import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { artForSubjectName } from '@/components/hnd/HndUi';
import { Bar, Btn, Chip, Col, Hero, Ico, IconBtn, K, KCard, KPill, List, Ms, Note, Rise, Row, RowI, SearchBox, Sect, T, kp } from '@/components/kit';
import { RowCard, SoftRow, softField } from '@/components/exam-centre/ExamParts';
import { SoftChip } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { LibraryPaperCard, type PdfState } from '@/components/library/LibraryPaperCard';
import { OfflinePromoCard } from '@/components/library/LibraryCards';
import { MakePaperCard } from '@/components/library/MakePaperCard';
import type { NewPaperOption } from '@/components/library/NewPaperCard';
import { PdfPaywallSheet } from '@/components/library/PdfPaywallSheet';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { searchContent } from '@/content/search';
import { continuePaper, LIBRARY_CHIPS, librarySubjects, papersForChip, progressPct, type LibraryChip, type LibraryContext } from '@/data/library';
import { getPastPapers, type PastPaper } from '@/data/past-questions';
import { useT } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { deletePdf, downloadPaperPdf, openPdf, pdfExists } from '@/lib/pdf';
import { nextPaperNumber, paperSubjects, writePaper } from '@/papers/write';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';
import { useProgress } from '@/store/user';

/**
 * The Papers tab's content: search, filters, the student's subjects, Ollie's practice papers and the doorways to the PDF library
 * and the typed HND papers. Shown on its own on the Papers tab, or as the full list of Ollie's papers in the Exam Centre
 * (`embedded`), in its lilac look and without what the Exam Centre already shows elsewhere.
 */
export function PapersCatalogue({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const progress = useProgress();
  const premium = usePremium();

  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);

  const best = usePapersStore((s) => s.best);
  const sessions = usePapersStore((s) => s.sessions);
  const saved = usePapersStore((s) => s.saved);
  const downloads = usePapersStore((s) => s.downloads);

  const [chip, setChip] = useState<LibraryChip>('for-you');
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<Record<string, number>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [writing, setWriting] = useState<string | null>(null);
  const aiPapers = useAiPapers((s) => s.papers);
  const timers = useRef<Record<string, ReturnType<typeof setInterval>>>({});

  // Forget downloads whose file has gone (for example after the app data was cleared).
  useEffect(() => {
    const { downloads: current, removeDownload } = usePapersStore.getState();
    Object.keys(current).forEach((id) => {
      if (!pdfExists(id)) removeDownload(id);
    });
    const running = timers.current;
    return () => Object.values(running).forEach(clearInterval);
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store is read through `getPastPapers`; `aiPapers` says when to read it again.
  const papers = useMemo(() => getPastPapers(profile.path), [profile.path, aiPapers]);
  const ctx: LibraryContext = useMemo(
    () => ({ academicPath: profile.path, papers, subjectIds: profile.subjects, saved, downloads, sessions }),
    [profile.path, papers, profile.subjects, saved, downloads, sessions],
  );
  const series = useMemo(() => paperSubjects(profile), [profile]);
  const newPaperOptions: NewPaperOption[] = useMemo(
    () => series.map((s) => { const number = nextPaperNumber(papers, s.subjectId); return { subjectId: s.subjectId, name: s.name, number, locked: number > 1 && !premium }; }),
    [series, papers, premium],
  );
  const subjectCards = useMemo(() => librarySubjects(ctx), [ctx]);
  const resume = useMemo(() => continuePaper(ctx), [ctx]);

  const searching = query.trim().length > 0;
  const list = useMemo(() => {
    const base = searching ? searchContent(query, ctx.academicPath).papers : papersForChip(chip, ctx);
    return subjectFilter ? base.filter((p) => p.subjectId === subjectFilter) : base;
  }, [chip, ctx, query, searching, subjectFilter]);

  const pdfStateOf = (paper: PastPaper): PdfState => (downloads[paper.id] ? 'downloaded' : downloading[paper.id] !== undefined ? 'downloading' : premium ? 'ready' : 'locked');

  // In the Exam Centre a paper opens in the exam screen (Learning or Exam mode); on the old Papers tab, in the quiz.
  const practice = (paper: PastPaper) => {
    if (!paper.free && !premium) router.push('/paywall');
    else router.push(embedded ? { pathname: '/exam', params: { paper: paper.id } } : { pathname: '/quiz', params: { paper: paper.id } });
  };

  const startDownload = async (paper: PastPaper) => {
    if (downloading[paper.id] !== undefined) return;
    setDownloading((d) => ({ ...d, [paper.id]: 4 }));
    // The PDF is written in one step, so the percentage eases towards the end while it is made.
    timers.current[paper.id] = setInterval(() => setDownloading((d) => (d[paper.id] === undefined ? d : { ...d, [paper.id]: Math.min(92, d[paper.id] + 6) })), 170);
    try {
      // Keep the progress visible for at least a moment even when the file is ready quickly.
      const [{ bytes }] = await Promise.all([downloadPaperPdf(paper), new Promise((r) => setTimeout(r, 1300))]);
      setDownloading((d) => ({ ...d, [paper.id]: 100 }));
      await new Promise((r) => setTimeout(r, 450));
      usePapersStore.getState().addDownload(paper.id, bytes);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // The page folds into a paper plane and flies into the phone (canvas "BoshPlus more app moments", board 7).
      showMoment({ kind: 'offline', props: { title: `${paper.subject} · ${paper.label}`, meta: sizeText(bytes), art: 'premium-papers' } });
    } catch {
      Alert.alert(t('papers.downloadFailed'), t('papers.downloadFailedBody'));
    } finally {
      clearInterval(timers.current[paper.id]);
      setDownloading(({ [paper.id]: _done, ...rest }) => rest);
    }
  };

  const open = async (paper: PastPaper) => {
    const ok = await openPdf(paper.id);
    if (!ok) {
      usePapersStore.getState().removeDownload(paper.id);
      Alert.alert(t('papers.pdfMissing'), t('papers.pdfMissingBody'));
    }
  };

  const onPdf = (paper: PastPaper) => {
    const state = pdfStateOf(paper);
    if (state === 'locked') setSheetOpen(true);
    else if (state === 'ready') startDownload(paper);
    else if (state === 'downloaded') open(paper);
  };

  const onMore = (paper: PastPaper) =>
    Alert.alert(`${paper.subject} · ${paper.label}`, t('papers.downloadedPdf'), [
      { text: t('papers.open'), onPress: () => open(paper) },
      {
        text: t('papers.deleteDownload'),
        style: 'destructive',
        onPress: () => {
          deletePdf(paper.id);
          usePapersStore.getState().removeDownload(paper.id);
        },
      },
      { text: t('papers.cancel'), style: 'cancel' },
    ]);

  const upgrade = () => {
    setSheetOpen(false);
    router.push('/premium');
  };

  const write = async (option: NewPaperOption) => {
    if (writing) return;
    if (option.locked) {
      router.push('/paywall');
      return;
    }
    const subject = series.find((s) => s.subjectId === option.subjectId);
    if (!subject) return;
    if (!(await ensureAiConsent())) return;
    setWriting(option.subjectId);
    try {
      const result = await writePaper(profile, subject, option.number, useSettingsStore.getState().language, () => useSettingsStore.getState().aiConsent);
      if (result.status === 'ok' && result.paper) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.push({ pathname: '/quiz', params: { paper: result.paper.id } });
      } else {
        Alert.alert(
          result.status === 'offline' ? t('papers.offlineTitle') : t('papers.writeFailedTitle'),
          result.status === 'offline' ? t('papers.offlineBody') : result.status === 'too-few' ? t('papers.tooFewBody') : (result.message ?? t('papers.genericError')),
        );
      }
    } finally {
      setWriting(null);
    }
  };

  const chipLabel = (id: LibraryChip) => t(`papers.chip.${id}`);
  const sectionTitle = searching ? (list.length === 1 ? t('papers.resultOne') : t('papers.results', { n: list.length })) : chip === 'for-you' ? t('papers.recommended') : chipLabel(chip);
  const sectionSub = searching ? t('papers.matching', { q: query.trim() }) : chip === 'for-you' ? t('papers.basedOn') : list.length === 1 ? t('papers.countOne') : t('papers.count', { n: list.length });
  const showExtras = !embedded && !searching && (chip === 'for-you' || chip === 'all');

  const body = (
    <>
      <View style={embedded ? { gap: 16 } : { paddingHorizontal: 16, paddingTop: 14, gap: 16 }}>
        {embedded ? null : (
          // The pills sit beside the title only, so the intro below gets the full width instead of a narrow column.
          <Col gap={4}>
            <Row gap={10}>
              <T k="h1" accessibilityRole="header" style={{ flex: 1 }}>
                {t('papers.title')}
              </T>
              <KPill lg tone="orange" icon="local_fire_department" label={String(progress.streak)} accessibilityLabel={t('papers.streak', { n: progress.streak })} style={{ alignSelf: 'center' }} />
              <KPill lg xp icon="bolt" label={progress.totalXp.toLocaleString('en-US')} accessibilityLabel={`${progress.totalXp.toLocaleString('en-US')} XP`} style={{ alignSelf: 'center' }} />
            </Row>
            <T k="sm" color={p.sub}>
              {t('papers.intro', { short: info.short })}
            </T>
          </Col>
        )}

        {embedded && !searching && newPaperOptions.length ? (
          <RowCard>
            <SoftRow first pic={<ArtIcon name="exam-ai-write" size={42} />} title={t('xn.makeOwn')} sub={t('xn.makeOwnBody')} onPress={() => router.push('/exam-create')} />
          </RowCard>
        ) : null}
        {!embedded && !searching && newPaperOptions.length ? (
          <Rise>
            <MakePaperCard options={newPaperOptions} writing={writing} short={info.short} onWrite={write} />
          </Rise>
        ) : null}

        <SearchBox
          value={query}
          onChangeText={setQuery}
          placeholder={t('papers.search')}
          returnKeyType="search"
          autoCorrect={false}
          style={embedded ? softField() : undefined}
          right={searching ? <IconBtn icon="close" label={t('papers.clearSearch')} onPress={() => setQuery('')} size={36} /> : undefined}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {LIBRARY_CHIPS.map((c) => {
            const on = !searching && chip === c.id;
            const pick = () => {
              setChip(c.id);
              setQuery('');
            };
            return embedded ? (
              <SoftChip key={c.id} label={chipLabel(c.id)} on={on} onPress={pick} />
            ) : (
              <Chip
                key={c.id}
                icon={CHIP_ICON[c.id]}
                label={chipLabel(c.id)}
                on={on}
                onPress={() => {
                  haptic.select();
                  pick();
                }}
              />
            );
          })}
        </ScrollView>

        {!embedded && !searching && chip === 'for-you' && resume ? (
          <Rise>
            <Hero style={{ gap: 12 }}>
              <T k="tag" color={K.gold}>
                {t('ec.continue')}
              </T>
              <T k="h3" color="#ffffff">
                {resume.subject} · {resume.label}
              </T>
              <Row gap={10}>
                <View style={{ flex: 1 }}>
                  <Bar tone="gold" track="rgba(255,255,255,0.18)" value={Math.round((sessions[resume.id].answers.length / Math.max(1, resume.questions.length)) * 100)} />
                </View>
                <T k="lbl" color="#ffffff">
                  {sessions[resume.id].answers.length} / {resume.questions.length}
                </T>
              </Row>
              <Btn tone="gold" label={t('papers.continuePractice')} trailingIcon="arrow_forward" onPress={() => practice(resume)} />
            </Hero>
          </Rise>
        ) : null}

        {!searching && subjectCards.length ? (
          <Col gap={10}>
            <Sect title={info.family === 'GCE' ? t('papers.yourSubjects') : t('papers.yourProgramme')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              {embedded ? (
                <>
                  <SoftChip label={t('exams.sourceAll')} on={!subjectFilter} onPress={() => setSubjectFilter(null)} />
                  {subjectCards.map((s) => (
                    <SoftChip key={s.id} art={subjectArt(s.id) ?? artForSubjectName(s.name)} label={s.name} on={subjectFilter === s.id} onPress={() => setSubjectFilter((cur) => (cur === s.id ? null : s.id))} />
                  ))}
                </>
              ) : (
                <>
                  <Chip label={t('exams.sourceAll')} on={!subjectFilter} onPress={() => setSubjectFilter(null)} />
                  {subjectCards.map((s) => (
                    <Chip
                      key={s.id}
                      icon={s.icon}
                      art={subjectArt(s.id) ?? artForSubjectName(s.name)}
                      label={s.name}
                      on={subjectFilter === s.id}
                      onPress={() => {
                        haptic.select();
                        setSubjectFilter((cur) => (cur === s.id ? null : s.id));
                      }}
                    />
                  ))}
                </>
              )}
            </ScrollView>
          </Col>
        ) : null}


        <Col gap={10}>
          <Col>
            <T k="h3" accessibilityRole="header">
              {sectionTitle}
            </T>
            <T k="sm" color={p.sub}>
              {sectionSub}
            </T>
          </Col>
          {list.length ? (
            list.map((paper, i) => (
              <Rise key={paper.id} delay={Math.min(i, 5) * 40}>
                <LibraryPaperCard
                  lilac={embedded}
                  paper={paper}
                  progress={progressPct(ctx, paper)}
                  best={best[paper.id]}
                  saved={saved.includes(paper.id)}
                  paperLocked={!paper.free && !premium}
                  pdf={pdfStateOf(paper)}
                  downloadPct={downloading[paper.id] ?? 0}
                  downloadBytes={downloads[paper.id]?.bytes}
                  onPractice={() => practice(paper)}
                  onToggleSaved={() => {
                    haptic.tap();
                    usePapersStore.getState().toggleSaved(paper.id);
                  }}
                  onPdf={() => onPdf(paper)}
                  onMore={() => onMore(paper)}
                />
              </Rise>
            ))
          ) : (
            <EmptyState
              shortLabel={info.short}
              searching={searching}
              query={query.trim()}
              chip={chip}
              onClear={() => {
                setQuery('');
                setSubjectFilter(null);
                setChip('all');
              }}
            />
          )}
        </Col>

        {!embedded && !searching ? (
          <Col gap={10}>
            <Sect title={t('ec.realThing')} />
            <List>
              <RowI last={profile.path !== 'HND'} onPress={() => router.push('/paper-library')} accessibilityLabel={`${t('papers.originalsTitle')}. ${t('papers.originalsBody', { short: info.short })}`}>
                <ArtIcon name="premium-papers" size={36} />
                <Col f1>
                  <T w="800">{t('papers.originalsTitle')}</T>
                  <T k="sm" color={p.sub}>
                    {t('papers.originalsBody', { short: info.short })}
                  </T>
                </Col>
                <Ms name="chevron_right" color={p.mute} />
              </RowI>
              {profile.path === 'HND' ? (
                <RowI last onPress={() => router.push('/hnd-papers')} accessibilityLabel={`${t('papers.typedTitle')}. ${t('papers.typedBody')}`}>
                  <ArtIcon name="plan-paper" size={36} />
                  <Col f1>
                    <T w="800">{t('papers.typedTitle')}</T>
                    <T k="sm" color={p.sub}>
                      {t('papers.typedBody')}
                    </T>
                  </Col>
                  <Ms name="chevron_right" color={p.mute} />
                </RowI>
              ) : null}
            </List>
          </Col>
        ) : null}

        {showExtras ? premium ? (
          <Note>
            <T k="sm" color={p.sub}>
              <T k="sm" w="900" color={p.text}>
                {t('ec.offlineNote')}{' '}
              </T>
              {t('ec.offlineNoteBody')}
            </T>
          </Note>
        ) : (
          <OfflinePromoCard onUnlock={() => router.push('/premium')} />
        ) : null}
      </View>

      <PdfPaywallSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} onUpgrade={upgrade} />
    </>
  );

  if (embedded) return body;
  return <Screen bottomPad={24}>{body}</Screen>;
}

const CHIP_ICON: Record<LibraryChip, string> = { 'for-you': 'auto_awesome', all: 'library_books', saved: 'bookmark', downloaded: 'download_done' };

function EmptyState({ shortLabel, searching, query, chip, onClear }: { shortLabel: string; searching: boolean; query: string; chip: LibraryChip; onClear: () => void }) {
  const t = useT();
  const p = kp();
  const copy = searching
    ? { icon: 'search_off', mascot: true, title: t('papers.emptySearchTitle'), body: t('papers.emptySearchBody', { q: query, short: shortLabel }) }
    : chip === 'saved'
      ? { icon: 'bookmark', title: t('papers.emptySavedTitle'), body: t('papers.emptySavedBody') }
      : chip === 'downloaded'
        ? { icon: 'download', title: t('papers.emptyDownloadsTitle'), body: t('papers.emptyDownloadsBody') }
        : { icon: 'library_books', mascot: true, title: t('papers.emptyTitle'), body: t('papers.emptyBody') };
  return (
    <KCard flat style={{ alignItems: 'center', gap: 8 }}>
      {copy.mascot ? <Image source={images.thinking} contentFit="contain" style={{ width: 118, height: 128 }} accessibilityLabel={t('papers.ollieThinking')} /> : <Ico size="xl" tone="blue" icon={copy.icon} />}
      <T k="h3" center>
        {copy.title}
      </T>
      <T k="b" center color={p.sub}>
        {copy.body}
      </T>
      <View style={{ alignSelf: 'stretch', marginTop: 4 }}>
        <Btn tone="soft" label={searching ? t('papers.clearSearch') : t('papers.showEverything')} onPress={onClear} />
      </View>
    </KCard>
  );
}

/** A file size for people: "2.4 MB", "820 KB". */
function sizeText(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

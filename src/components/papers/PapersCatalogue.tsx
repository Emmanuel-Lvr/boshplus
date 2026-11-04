import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { images } from '@/assets';
import { LibraryPaperCard, type PdfState } from '@/components/library/LibraryPaperCard';
import { ContinueCard, OfflinePromoCard, SmartPracticeCard, SubjectChipCard } from '@/components/library/LibraryCards';
import { NewPaperCard, type NewPaperOption } from '@/components/library/NewPaperCard';
import { PdfPaywallSheet } from '@/components/library/PdfPaywallSheet';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { REVIEW_BATCH, resolveMistakes } from '@/data/mistakes';
import { pathInfo } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { continuePaper, LIBRARY_CHIPS, librarySubjects, papersForChip, progressPct, type LibraryChip, type LibraryContext } from '@/data/library';
import { searchContent } from '@/content/search';
import { useT } from '@/i18n';
import { getPastPapers, type PastPaper } from '@/data/past-questions';
import { ensureAiConsent } from '@/lib/consent';
import { nextPaperNumber, paperSubjects, writePaper } from '@/papers/write';
import { useAiPapers } from '@/store/ai-papers';
import { useSettingsStore } from '@/store/settings';
import { deletePdf, downloadPaperPdf, openPdf, pdfExists } from '@/lib/pdf';
import { useMistakesStore } from '@/store/mistakes';
import { useAcademicProfile } from '@/store/academic';
import { usePapersStore } from '@/store/papers';
import { Reveal } from '@/components/ui/motion';
import { usePremium } from '@/premium/store';
import { useProgress } from '@/store/user';
import { colors, FONT_SCALE_CAP } from '@/theme';

/**
 * The Papers tab's content: search, filters, the student's subjects, Ollie's practice papers and the doorways to the PDF library
 * and the typed HND papers. Shown on its own on the Papers tab, or as the Exams part of the Exam Centre (`embedded`), where the
 * page title and Smart Practice live elsewhere.
 */
export function PapersCatalogue({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const t = useT();
  const progress = useProgress();
  const premium = usePremium();

  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);

  const best = usePapersStore((s) => s.best);
  const sessions = usePapersStore((s) => s.sessions);
  const saved = usePapersStore((s) => s.saved);
  const downloads = usePapersStore((s) => s.downloads);
  const mistakeItems = useMistakesStore((s) => s.items);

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

  // Smart Practice comes from the mistake bank: subjects with the most missed questions first.
  const smart = useMemo(() => {
    const entries = resolveMistakes(profile.path, mistakeItems);
    const counts = new Map<string, number>();
    entries.forEach((e) => counts.set(e.subject.name, (counts.get(e.subject.name) ?? 0) + 1));
    const weak = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
    const questions = Math.min(REVIEW_BATCH, entries.length);
    return { weak, questions, minutes: Math.max(1, Math.round(questions * 1.25)), xp: questions * 10 };
  }, [profile.path, mistakeItems]);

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
    // In the Exam Centre Ollie writes papers on the server, where the student picks the kind of paper first.
    if (embedded) {
      router.push({ pathname: '/exam-create', params: { subject: option.subjectId } });
      return;
    }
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
        router.push(embedded ? { pathname: '/exam', params: { paper: result.paper.id } } : { pathname: '/quiz', params: { paper: result.paper.id } });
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

  const startSmart = () => {
    useMistakesStore.getState().setLastReview(null);
    router.push({ pathname: '/quiz', params: { mode: 'mistakes' } });
  };

  const chipLabel = (id: LibraryChip) => t(`papers.chip.${id}`);
  const sectionTitle = searching ? (list.length === 1 ? t('papers.resultOne') : t('papers.results', { n: list.length })) : chip === 'for-you' ? t('papers.recommended') : chipLabel(chip);
  const sectionSub = searching ? t('papers.matching', { q: query.trim() }) : chip === 'for-you' ? t('papers.basedOn') : list.length === 1 ? t('papers.countOne') : t('papers.count', { n: list.length });
  const showExtras = !searching && (chip === 'for-you' || chip === 'all');

  const body = (
    <>
      <View className={embedded ? 'gap-space-md' : 'gap-space-md px-margin pt-space-md'}>
        {embedded ? null : (
          <>
            <View className="flex-row items-center gap-3">
              <View className="min-w-0 flex-1">
                <View className="flex-row items-center gap-2">
                  <Text variant="headline-lg-mobile" className="tracking-tight" accessibilityRole="header">
                    {t('papers.title')}
                  </Text>
                  {premium ? <Icon name="workspace_premium" size={22} color={colors.secondary} /> : null}
                </View>
              </View>
            </View>
            <Text variant="body-md" className="-mt-2 text-on-surface-variant">
              {t('papers.intro', { short: info.short })}
            </Text>

            <View className="flex-row gap-2">
              <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container px-3 py-1.5">
                <Icon name="local_fire_department" size={18} color="#FF8F1F" />
                <Text variant="label-md" weight="800">
                  {t('papers.streak', { n: progress.streak })}
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5 rounded-full bg-secondary-fixed px-3 py-1.5">
                <Icon name="bolt" size={18} color={colors.secondary} />
                <Text variant="label-md" weight="800" className="text-on-secondary-fixed">
                  {progress.totalXp.toLocaleString('en-US')} XP
                </Text>
              </View>
            </View>
          </>
        )}

        <View className="h-14 flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest px-4" style={{ borderWidth: 2, borderColor: colors['surface-container-high'], boxShadow: `0 3px 0 0 ${colors['surface-container-high']}` }}>
          <Icon name="search" size={24} color={colors['on-surface-variant']} />
          <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={query}
            onChangeText={setQuery}
            placeholder={t('papers.search')}
            placeholderTextColor={colors.outline}
            returnKeyType="search"
            autoCorrect={false}
            style={{ flex: 1, fontFamily: 'NunitoSans_600SemiBold', fontSize: 15, color: colors['on-surface'] }}
          />
          {searching ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('papers.clearSearch')} onPress={() => setQuery('')} hitSlop={8}>
              <Icon name="close" size={22} color={colors['on-surface-variant']} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {LIBRARY_CHIPS.map((c) => {
            const on = !searching && chip === c.id;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.select();
                  setChip(c.id);
                  setQuery('');
                }}
                className="h-10 justify-center rounded-full px-4"
                style={{ backgroundColor: on ? colors['primary-container'] : colors['surface-container'], boxShadow: on ? `0 3px 0 0 ${colors.primary}` : undefined }}
              >
                <Text variant="label-md" weight="800" style={{ color: on ? '#ffffff' : colors['on-surface'] }}>
                  {chipLabel(c.id)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!searching && chip === 'for-you' && resume ? (
          <ContinueCard paper={resume} answered={sessions[resume.id].answers.length} onContinue={() => practice(resume)} />
        ) : null}

        {!searching && subjectCards.length ? (
          <View className="gap-space-sm">
            <View className="flex-row items-center justify-between">
              <Text variant="headline-sm">{info.family === 'GCE' ? t('papers.yourSubjects') : t('papers.yourProgramme')}</Text>
              {subjectFilter ? (
                <Pressable accessibilityRole="button" onPress={() => setSubjectFilter(null)}>
                  <Text variant="label-md" weight="800" className="text-primary">
                    {t('papers.clearFilter')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 6, gap: 10 }}>
              {subjectCards.map((s) => (
                <SubjectChipCard key={s.id} subjectKey={s.key} name={s.name} icon={s.icon} art={subjectArt(s.id)} papers={s.papers} selected={subjectFilter === s.id} onPress={() => {
                  haptic.select();
                  setSubjectFilter((cur) => (cur === s.id ? null : s.id));
                }} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {!searching ? (
          <Reveal index={0}>
            <Pressable accessibilityRole="button" onPress={() => router.push('/paper-library')}>
              <Surface elevation="sm" className="flex-row items-center gap-space-md rounded-2xl bg-surface-container-lowest p-space-md">
                <View className="h-12 w-12 items-center justify-center rounded-xl bg-secondary-container">
                  <Icon name="picture_as_pdf" size={26} color={colors['on-secondary-container']} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="body-lg" weight="800">
                    {t('papers.originalsTitle')}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {t('papers.originalsBody', { short: info.short })}
                  </Text>
                </View>
                <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
              </Surface>
            </Pressable>
          </Reveal>
        ) : null}

        {!searching && profile.path === 'HND' ? (
          <Reveal index={0}>
            <Pressable accessibilityRole="button" onPress={() => router.push('/hnd-papers')}>
              <Surface elevation="sm" className="flex-row items-center gap-space-md rounded-2xl bg-surface-container-lowest p-space-md">
                <View className="h-12 w-12 items-center justify-center rounded-xl bg-primary-container">
                  <Icon name="history_edu" size={26} color={colors['on-primary-container']} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="body-lg" weight="800">
                    {t('papers.typedTitle')}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {t('papers.typedBody')}
                  </Text>
                </View>
                <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
              </Surface>
            </Pressable>
          </Reveal>
        ) : null}

        <View>
          <Text variant="headline-sm">{sectionTitle}</Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            {sectionSub}
          </Text>
        </View>

        {!searching && newPaperOptions.length ? (
          <Reveal index={0}>
            <NewPaperCard options={newPaperOptions} writing={writing} onWrite={write} />
          </Reveal>
        ) : null}

        {list.length ? (
          <View className="gap-3.5">
            {list.map((paper, i) => (
              <Reveal key={paper.id} index={i}>
              <LibraryPaperCard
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
              </Reveal>
            ))}
          </View>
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

        {showExtras ? (
          <>
            {embedded ? null : <SmartPracticeCard weak={smart.weak} questions={smart.questions} minutes={smart.minutes} xp={smart.xp} onStart={startSmart} />}
            {!premium ? <OfflinePromoCard onUnlock={() => router.push('/premium')} /> : null}
          </>
        ) : null}
      </View>

      <PdfPaywallSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} onUpgrade={upgrade} />
    </>
  );

  if (embedded) return body;
  return (
    <Screen header={<AppHeader streak={progress.streak} level={progress.level} showStats={false} />} bottomPad={24}>
      {body}
    </Screen>
  );
}

function EmptyState({ shortLabel, searching, query, chip, onClear }: { shortLabel: string; searching: boolean; query: string; chip: LibraryChip; onClear: () => void }) {
  const t = useT();
  const copy = searching
    ? { icon: 'search_off', mascot: true, title: t('papers.emptySearchTitle'), body: t('papers.emptySearchBody', { q: query, short: shortLabel }) }
    : chip === 'saved'
      ? { icon: 'bookmark', title: t('papers.emptySavedTitle'), body: t('papers.emptySavedBody') }
      : chip === 'downloaded'
        ? { icon: 'download', title: t('papers.emptyDownloadsTitle'), body: t('papers.emptyDownloadsBody') }
        : { icon: 'library_books', mascot: true, title: t('papers.emptyTitle'), body: t('papers.emptyBody') };
  return (
    <View className="items-center gap-2 rounded-3xl bg-surface-container-lowest p-space-lg" style={{ borderWidth: 2, borderColor: colors['surface-container-high'] }}>
      {copy.mascot ? (
        <Image source={images.thinking} contentFit="contain" style={{ width: 118, height: 128 }} accessibilityLabel={t('papers.ollieThinking')} />
      ) : (
        <View className="h-16 w-16 items-center justify-center rounded-3xl bg-primary-fixed">
          <Icon name={copy.icon} size={34} color={colors.primary} />
        </View>
      )}
      <Text variant="headline-sm">{copy.title}</Text>
      <Text variant="body-md" className="text-center text-on-surface-variant">
        {copy.body}
      </Text>
      <Pressable accessibilityRole="button" onPress={onClear} className="mt-1 h-11 items-center justify-center rounded-full bg-surface-container px-5">
        <Text variant="label-md" weight="800" className="text-primary">
          {searching ? t('papers.clearSearch') : t('papers.showEverything')}
        </Text>
      </Pressable>
    </View>
  );
}

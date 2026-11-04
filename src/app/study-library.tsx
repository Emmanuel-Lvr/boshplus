import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { AiPaperCard } from '@/components/exam-centre/ExamCatalogue';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { Chip, HndHeader, StateCard } from '@/components/hnd/HndUi';
import { Screen } from '@/components/layout/Screen';
import { LibraryPaperRow } from '@/components/library/PaperLibraryUi';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { getPastPapers, type PastPaper } from '@/data/past-questions';
import { bytesUsed, formatStorage, officialEntries, pdfEntries, usedShare } from '@/exam-centre/library';
import { useT } from '@/i18n';
import { deletePdf, formatBytes, openPdf, pdfExists } from '@/lib/pdf';
import { libraryApi, type LibraryPaper, type PaperCheck } from '@/library/api';
import { freeSpace } from '@/library/runtime';
import { useLibraryActions } from '@/library/useLibraryActions';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { usePapersStore } from '@/store/papers';
import { colors } from '@/theme';

/**
 * My Study Library: everything kept on this phone in one place. Downloads: official past papers (downloading, waiting, failed,
 * an update waiting, withdrawn) and Ollie's papers saved as PDFs, with the space they take. Saved: the papers the student
 * bookmarked. A long press on a download offers to report a problem with it or to delete it.
 */
export default function StudyLibraryScreen() {
  const t = useT();
  const router = useRouter();
  const path = useAcademicProfile().path;
  const premium = usePremium();
  const actions = useLibraryActions(path);
  const local = actions.local;
  const downloads = usePapersStore((s) => s.downloads);
  const saved = usePapersStore((s) => s.saved);
  const best = usePapersStore((s) => s.best);
  const sessions = usePapersStore((s) => s.sessions);
  const aiPapers = useAiPapers((s) => s.papers);
  const [view, setView] = useState<'downloads' | 'saved'>('downloads');
  const [checks, setChecks] = useState<Record<string, PaperCheck>>({});
  // Free space, read once when the screen opens.
  const [free] = useState(freeSpace);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store is read through `getPastPapers`; `aiPapers` says when to read it again.
  const papers = useMemo(() => getPastPapers(path), [path, aiPapers]);
  const official = useMemo(() => officialEntries(local.papers, local.queue, checks), [local.papers, local.queue, checks]);
  const pdfs = useMemo(() => pdfEntries(downloads, papers), [downloads, papers]);
  const used = bytesUsed(local.papers, pdfs);
  const savedPapers = useMemo(() => papers.filter((p) => saved.includes(p.id)), [papers, saved]);

  // When online: has any downloaded paper a corrected copy, or was it taken out of the library?
  const localIds = local.papers.map((l) => l.paper.id).join(',');
  useEffect(() => {
    if (!localIds) return;
    let live = true;
    libraryApi.check(path, localIds.split(',')).then(
      (items) => live && setChecks(Object.fromEntries(items.map((c) => [c.id, c]))),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [path, localIds]);

  // Forget PDFs whose file has gone (for example after the app's data was cleared).
  useEffect(() => {
    Object.keys(usePapersStore.getState().downloads).forEach((id) => {
      if (!pdfExists(id)) usePapersStore.getState().removeDownload(id);
    });
  }, []);

  const officialMenu = (p: LibraryPaper, onPhone: boolean) =>
    Alert.alert(p.title, undefined, [
      { text: t('paperReport.title'), onPress: () => setReport({ source: 'official', ref: p.id, title: p.title, what: 'paper' }) },
      ...(onPhone ? [{ text: t('library.delete'), style: 'destructive' as const, onPress: () => actions.askDelete(p) }] : []),
      { text: t('papers.cancel'), style: 'cancel' as const },
    ]);

  const pdfMenu = (paper: PastPaper) =>
    Alert.alert(`${paper.subject} · ${paper.label}`, undefined, [
      { text: t('papers.open'), onPress: () => void openOrForget(paper) },
      { text: t('paperReport.title'), onPress: () => setReport({ source: 'ai', ref: paper.id, title: `${paper.subject} · ${paper.label}`, what: 'paper' }) },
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

  const openOrForget = async (paper: PastPaper) => {
    if (await openPdf(paper.id)) return;
    usePapersStore.getState().removeDownload(paper.id);
    Alert.alert(t('papers.pdfMissing'), t('papers.pdfMissingBody'));
  };

  const empty = official.length === 0 && pdfs.length === 0;

  return (
    <Screen tabBar={false} headerPadding={16} header={<HndHeader title={t('studyLibrary.title')} subtitle={t('exams.title')} onBack={back} />} bottomPad={24}>
      <View className="gap-space-md pb-space-md pt-space-sm">
        <View className="mx-margin flex-row gap-2">
          <Chip label={t('studyLibrary.downloads')} on={view === 'downloads'} onPress={() => setView('downloads')} />
          <Chip label={savedPapers.length ? t('studyLibrary.savedCount', { n: savedPapers.length }) : t('studyLibrary.saved')} on={view === 'saved'} onPress={() => setView('saved')} />
        </View>

        {view === 'downloads' ? (
          <View className="gap-3 px-margin">
            <View className="gap-1.5 rounded-2xl bg-surface-container-lowest p-3" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
              <View className="flex-row justify-between gap-2">
                <Text variant="label-lg" weight="800">
                  {t('studyLibrary.used', { size: formatStorage(used) })}
                </Text>
                {free !== null ? (
                  <Text variant="label-lg" className="text-on-surface-variant">
                    {t('studyLibrary.free', { size: formatStorage(free) })}
                  </Text>
                ) : null}
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-surface-container" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: usedShare(used, free) }}>
                <View className="h-2 rounded-full bg-primary" style={{ width: `${usedShare(used, free)}%` }} />
              </View>
            </View>

            {local.error ? <StateCard image={images.offline} title={local.error} /> : null}
            {local.ready && empty ? <StateCard image={images.thinking} title={t('studyLibrary.empty')} action={t('studyLibrary.browse')} onAction={() => router.navigate({ pathname: '/past-questions', params: { section: 'exams', source: 'official' } })} /> : null}

            {official.length ? (
              <View className="gap-3">
                <Text variant="headline-sm" accessibilityRole="header">
                  {t('exams.officialTitle')}
                </Text>
                {official.map(({ paper, onPhone, gone }) => {
                  const state = actions.stateOf(paper);
                  return (
                    <View key={paper.id} className="gap-1">
                      <LibraryPaperRow
                        paper={paper}
                        state={state}
                        badge={<SourceBadge source="official" />}
                        onPress={() => (state.kind === 'read' || state.kind === 'update' ? actions.openReader(paper) : actions.act(paper, state))}
                        onAction={() => actions.act(paper, state, checks[paper.id]?.version)}
                        onLongPress={() => officialMenu(paper, onPhone)}
                      />
                      {gone ? (
                        <Text variant="body-sm" className="px-2 text-on-surface-variant">
                          {t('library.gone')}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {pdfs.length ? (
              <View className="gap-3">
                <Text variant="headline-sm" accessibilityRole="header">
                  {t('studyLibrary.pdfsTitle')}
                </Text>
                {pdfs.map(({ paper, bytes }) => (
                  <Pressable
                    key={paper.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${paper.subject} · ${paper.label}. ${t('papers.open')}`}
                    onPress={() => void openOrForget(paper)}
                    onLongPress={() => pdfMenu(paper)}
                    className="gap-2 rounded-[20px] bg-surface-container-lowest p-space-md"
                    style={{ boxShadow: '0 4px 0 0 #e2dfff' }}
                  >
                    <SourceBadge source="ai" />
                    <View className="flex-row items-center gap-3">
                      <Icon name="picture_as_pdf" size={26} color={colors.primary} />
                      <View className="min-w-0 flex-1">
                        <Text variant="body-lg" weight="800" numberOfLines={2}>
                          {paper.subject} · {paper.label}
                        </Text>
                        <Text variant="body-sm" className="text-on-surface-variant">
                          {t('studyLibrary.pdfLine', { size: formatBytes(bytes) })}
                        </Text>
                      </View>
                      <Pressable accessibilityRole="button" accessibilityLabel={t('studyLibrary.more')} onPress={() => pdfMenu(paper)} hitSlop={6} className="h-11 w-11 items-center justify-center rounded-xl">
                        <Icon name="more_vert" size={22} color={colors['on-surface-variant']} />
                      </Pressable>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {!empty ? (
              <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container-low p-3">
                <Icon name="verified_user" size={20} color={colors.primary} />
                <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
                  {t('studyLibrary.note')}
                </Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View className="gap-3 px-margin">
            {savedPapers.length === 0 ? <StateCard image={images.thinking} title={t('studyLibrary.savedEmpty')} /> : null}
            {savedPapers.map((p) => (
              <AiPaperCard key={p.id} paper={p} best={best[p.id]} answered={sessions[p.id]?.answers.length} locked={!p.free && !premium} onPress={() => router.push(!p.free && !premium ? '/paywall' : { pathname: '/exam', params: { paper: p.id } })} />
            ))}
          </View>
        )}
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

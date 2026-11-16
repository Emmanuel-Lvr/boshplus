import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { images } from '@/assets';
import { AiPaperCard } from '@/components/exam-centre/ExamCatalogue';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { StateCard } from '@/components/hnd/HndUi';
import { Bar, Col, Hdr, IconBtn, KCard, Note, Row, Sect, Seg, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { LibraryPaperRow } from '@/components/library/PaperLibraryUi';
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
import { ArtIcon } from '@/components/ui/ArtIcon';

/**
 * My Study Library: everything kept on this phone in one place. Downloads: official past papers (downloading, waiting, failed,
 * an update waiting, withdrawn) and Ollie's papers saved as PDFs, with the space they take. Saved: the papers the student
 * bookmarked. A long press on a download offers to report a problem with it or to delete it.
 */
export default function StudyLibraryScreen() {
  const t = useT();
  const kp0 = kp();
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
    <Screen tabBar={false} bottomPad={24}>
      <Hdr inset={false} title={t('studyLibrary.title')} onBack={back} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Seg
          accessibilityLabel={t('studyLibrary.title')}
          value={view}
          onChange={setView}
          items={[
            { key: 'downloads', label: t('studyLibrary.downloads'), icon: 'download_done' },
            { key: 'saved', label: savedPapers.length ? t('studyLibrary.savedCount', { n: savedPapers.length }) : t('studyLibrary.saved'), icon: 'bookmark' },
          ]}
        />

        {view === 'downloads' ? (
          <Col gap={12}>
            <KCard flat style={{ gap: 8 }}>
              <Row between gap={8}>
                <T k="lbl">{t('studyLibrary.used', { size: formatStorage(used) })}</T>
                {free !== null ? (
                  <T k="lbl" color={kp0.sub}>
                    {t('studyLibrary.free', { size: formatStorage(free) })}
                  </T>
                ) : null}
              </Row>
              <Bar thin value={usedShare(used, free)} accessibilityLabel={`${usedShare(used, free)}%`} />
            </KCard>

            {local.error ? <StateCard image={images.offline} title={local.error} /> : null}
            {local.ready && empty ? <StateCard image={images.thinking} title={t('studyLibrary.empty')} action={t('studyLibrary.browse')} onAction={() => router.navigate({ pathname: '/past-questions', params: { section: 'exams', source: 'official' } })} /> : null}

            {official.length ? (
              <Col gap={10}>
                <Sect title={t('exams.officialTitle')} />
                {official.map(({ paper, onPhone, gone }) => {
                  const state = actions.stateOf(paper);
                  return (
                    <Col key={paper.id} gap={4}>
                      <LibraryPaperRow
                        paper={paper}
                        state={state}
                        badge={<SourceBadge source="official" />}
                        onPress={() => (state.kind === 'read' || state.kind === 'update' ? actions.openReader(paper) : actions.act(paper, state))}
                        onAction={() => actions.act(paper, state, checks[paper.id]?.version)}
                        onLongPress={() => officialMenu(paper, onPhone)}
                      />
                      {gone ? (
                        <T k="sm" color={kp0.sub} style={{ paddingHorizontal: 8 }}>
                          {t('library.gone')}
                        </T>
                      ) : null}
                    </Col>
                  );
                })}
              </Col>
            ) : null}

            {pdfs.length ? (
              <Col gap={10}>
                <Sect title={t('studyLibrary.pdfsTitle')} />
                {pdfs.map(({ paper, bytes }) => (
                  <KCard key={paper.id} onPress={() => void openOrForget(paper)} accessibilityLabel={`${paper.subject} · ${paper.label}. ${t('papers.open')}`} style={{ gap: 8 }}>
                    <SourceBadge source="ai" />
                    <Row gap={12}>
                      <ArtIcon name="premium-download" size={48} />
                      <Col f1>
                        <T w="800" numberOfLines={2}>
                          {paper.subject} · {paper.label}
                        </T>
                        <T k="sm" color={kp0.sub}>
                          {t('studyLibrary.pdfLine', { size: formatBytes(bytes) })}
                        </T>
                      </Col>
                      <IconBtn icon="more_vert" label={t('studyLibrary.more')} onPress={() => pdfMenu(paper)} />
                    </Row>
                  </KCard>
                ))}
              </Col>
            ) : null}

            {!empty ? <Note icon="verified_user" iconColor={kp0.primary}>{t('studyLibrary.note')}</Note> : null}
          </Col>
        ) : (
          <Col gap={12}>
            {savedPapers.length === 0 ? <StateCard image={images.thinking} title={t('studyLibrary.savedEmpty')} /> : null}
            {savedPapers.map((p) => (
              <AiPaperCard key={p.id} paper={p} best={best[p.id]} answered={sessions[p.id]?.answers.length} locked={!p.free && !premium} onPress={() => router.push(!p.free && !premium ? '/paywall' : { pathname: '/exam', params: { paper: p.id } })} />
            ))}
          </Col>
        )}
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

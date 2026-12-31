import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { SoftState } from '@/components/exam-centre/ExamParts';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { Btn, Col, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, TitleRow } from '@/components/kit/SoftParts';
import { wood } from '@/components/library/Booklet';
import { PaperMenu, type MenuItem } from '@/components/library/PaperSheet';
import { PdfReader, readerKind, type PdfReaderHandle } from '@/components/library/PdfReader';
import { AskSheet, questionName, QuestionsSheet } from '@/components/library/QuestionSheets';
import { DamagedPaper, EndedPaper, PageRow, SittingBar, StoppedHere, Tool } from '@/components/library/ReaderParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT, type StringKey } from '@/i18n';
import { openTutorWith } from '@/lib/tutor-handoff';
import type { LocalPaper } from '@/library/db';
import { libraryManager } from '@/library/runtime';
import { sharePaper } from '@/library/sharePaper';
import { shortTitle } from '@/library/shelf';
import { canRead } from '@/library/state';
import { useLibraryActions } from '@/library/useLibraryActions';
import { usePaperQuestions } from '@/library/usePaperQuestions';
import { ticked, usePaperWork, useWorkOf, type WorkQuestion } from '@/library/work';
import { useReaderJump } from '@/smartscan/jump';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

/**
 * Reads a past paper that is on this phone, with no connection (canvas "BoshPlus Past Papers redesign"). It opens at the page
 * the student stopped on. One tap hides the tools for a clean page. The tools are the questions, ticked with a pen; Ollie, on
 * one question at a time; and the clock of an exam sitting. Only papers of the student's own path open, and a Premium paper
 * only while the student has Premium. A free one can also be sent to another app (to print it, for example).
 */

const HEAD = 63;

type Sheet = 'questions' | 'ask' | 'menu' | null;

export default function PaperReaderScreen() {
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((s) => s.language);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; page?: string; mode?: string; sheet?: string }>();
  const id = params.id;
  const path = useAcademicProfile().path;
  const actions = useLibraryActions(path);
  const { premium } = actions;
  const [paper, setPaper] = useState<LocalPaper | null | undefined>(undefined);
  const [file, setFile] = useState<{ uri: string; folder: string } | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [broken, setBroken] = useState(false);
  const [fixing, setFixing] = useState<'no' | 'busy' | 'done'>('no');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState<number | null>(null);
  const [tools, setTools] = useState(true);
  const [toolsH, setToolsH] = useState(190);
  // `mode` is what older links say; the sheet of the same name opens.
  const wanted = params.sheet ?? params.mode;
  const [sheet, setSheet] = useState<Sheet>(wanted === 'questions' || wanted === 'ask' ? wanted : null);
  const [asking, setAsking] = useState<string | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const reader = useRef<PdfReaderHandle>(null);
  const kind = readerKind();
  const asked = Number.parseInt(params.page ?? '', 10);
  const startPage = Number.isInteger(asked) && asked >= 1 ? asked : null;

  useEffect(() => {
    let live = true;
    libraryManager()
      .then(async (m) => {
        const found = id ? await m.local(path, id) : null;
        if (!live) return;
        if (found && m.fileExists(found.fileName)) {
          const uri = m.uri(found.fileName);
          setFile({ uri, folder: uri.slice(0, uri.lastIndexOf('/') + 1) });
          setBroken(false);
          setPage(startPage ?? found.lastPage ?? 1);
          setPages(found.pageCount);
          if (canRead(found, premium)) void m.opened(found.paper.id);
        } else if (found) {
          // The phone still knows the paper, but its file is gone.
          setFile(null);
          setBroken(true);
        }
        setPaper(found);
      })
      .catch(() => live && setPaper(null));
    return () => {
      live = false;
    };
    // The start page only matters when the paper opens; `epoch` opens it again after its file was replaced.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, path, premium, epoch]);

  const readable = !!paper && !!file && !broken && canRead(paper, premium);
  const list = usePaperQuestions(path, readable ? paper.paper : null);
  const work = useWorkOf(id);
  const { tick, stop, finish } = usePaperWork.getState();
  const question = list.questions.find((q) => q.key === asking) ?? list.questions.find((q) => !work.ticks.includes(q.key)) ?? list.questions[0] ?? null;

  // A broken file that has been fetched again.
  const fileState = paper ? actions.stateOf(paper.paper) : null;
  const refetched = useRef(false);
  useEffect(() => {
    if (fixing !== 'busy' || !fileState) return;
    if (fileState.kind === 'downloading' || fileState.kind === 'waiting') refetched.current = true;
    else if (refetched.current) {
      refetched.current = false;
      setFixing(fileState.kind === 'read' ? 'done' : 'no');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixing, fileState?.kind]);

  // "Open on page N" from a question's own page (this reader is underneath it).
  useEffect(() => {
    if (!paper) return;
    return useReaderJump.subscribe((j, before) => {
      if (j.nonce === before.nonce || j.paperId !== paper.paper.id) return;
      setSheet(null);
      setTimeout(() => reader.current?.goTo(j.page), 50);
    });
  }, [paper]);

  // The page is saved a moment after the student stops turning pages.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onPage = (n: number, total: number) => {
    setPage(n);
    setPages(total);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      if (paper) void libraryManager().then((m) => m.savePage(paper.paper.id, n, total));
    }, 800);
  };
  useEffect(() => () => void (saveTimer.current && clearTimeout(saveTimer.current)), []);

  // The tools slide away with a tap. The page underneath is moved, never resized: a PDF that changes size draws itself again.
  const calm = useReducedMotion();
  const sitting = work.sitting;
  const headUp = tools || !!sitting;
  const head = useSharedValue(1);
  const foot = useSharedValue(1);
  useEffect(() => {
    const go = (to: number) => (calm ? to : withTiming(to, { duration: 350, easing: Easing.out(Easing.cubic) }));
    head.value = go(headUp ? 1 : 0);
    foot.value = go(tools ? 1 : 0);
  }, [calm, foot, head, headUp, tools]);
  const headH = HEAD + (sitting ? 3 : 0);
  const headStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (head.value - 1) * (headH + insets.top) }] }));
  const pageStyle = useAnimatedStyle(() => ({ transform: [{ translateY: head.value * headH }] }));
  const footStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - foot.value) * (toolsH + 10) }] }));

  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));
  const s = soft();
  const p = kp();

  if (paper === undefined) return <View style={{ flex: 1, backgroundColor: s.page }} />;
  if (paper === null) {
    return (
      <View style={{ flex: 1, backgroundColor: s.page, paddingTop: insets.top }}>
        <TitleRow title={t('book.title')} onBack={back} label={t('qr.back')} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={images.thinking} title={t('read.missing')} body={t('read.missingBody')}>
            <Btn tone="violet" label={t('book.toShelf')} onPress={() => router.navigate('/paper-library')} />
          </SoftState>
        </View>
      </View>
    );
  }
  if (!canRead(paper, premium)) {
    const closed = actions.local.papers.filter((l) => !canRead(l, premium));
    return (
      <EndedPaper
        closed={closed.length ? closed : [paper]}
        open={actions.local.papers.length - closed.length}
        onBack={back}
        onPremium={() => router.push('/premium')}
        onFree={() => router.navigate({ pathname: '/paper-library', params: { view: 'phone' } })}
      />
    );
  }
  if (broken || !file) {
    return (
      <DamagedPaper
        paper={paper.paper}
        state={fileState!}
        fixed={fixing === 'done'}
        onBack={back}
        onAgain={() => {
          setFixing('busy');
          // Straight to a new download: the old copy's row, with its page, stays until the new file is in place.
          void libraryManager()
            .then((m) => m.retry(paper.paper, path))
            .catch(() => {
              setFixing('no');
              Alert.alert(t('library.downloads'), t('library.downloadsBroken'));
            });
        }}
        onOpen={() => {
          setFixing('no');
          setEpoch((n) => n + 1);
        }}
        onDelete={() => actions.askDelete(paper.paper)}
      />
    );
  }

  const free = paper.paper.access === 'free';
  const share = () => void sharePaper(paper).catch(() => undefined);
  const goTo = (n: number) => {
    setSheet(null);
    setPage(n);
    reader.current?.goTo(n);
  };
  const ask = (q: WorkQuestion) => {
    setAsking(q.key);
    setSheet('ask');
  };
  const leaveTo = (go: () => void) => {
    setSheet(null);
    go();
  };
  const onFinish = () =>
    leaveTo(() => {
      finish(paper.paper.id);
      router.push({ pathname: '/paper-done', params: { id: paper.paper.id, fresh: '1' } });
    });
  const onStop = () =>
    Alert.alert(t('sit.stopTitle'), t('sit.stopBody'), [
      { text: t('sit.keepGoing'), style: 'cancel' },
      { text: t('sit.stop'), style: 'destructive', onPress: () => stop(paper.paper.id) },
    ]);
  const items: MenuItem[] = [
    ...(free ? [{ icon: 'ios_share', label: t('book.share'), onPress: share }] : []),
    { icon: 'search', label: t('read.searchIn'), onPress: () => router.push({ pathname: '/smartscan-search', params: { paper: paper.paper.id } }) },
    { icon: 'flag', label: t('paperReport.title'), onPress: () => setReport({ source: 'official', ref: paper.paper.id, title: paper.paper.title, what: 'paper' }) },
  ];
  const n = ticked({ ...work, questions: list.questions });
  const midway = !startPage && kind === 'native' && (paper.lastPage ?? 1) > 1;

  return (
    <View style={{ flex: 1, backgroundColor: wood().back, overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: insets.top, bottom: kind === 'native' ? 0 : toolsH + headH - 24 }, pageStyle]}>
        {kind === 'none' ? (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 16 }}>
            <SoftState image={images.offline} title={t('read.noReader')} body={t('read.noReaderBody')}>
              {free ? <Btn tone="lilac" label={t('book.share')} onPress={share} /> : null}
            </SoftState>
          </View>
        ) : (
          <PdfReader key={epoch} ref={reader} uri={file.uri} folderUri={file.folder} initialPage={startPage ?? paper.lastPage ?? 1} onPage={onPage} onLoaded={setPages} onError={() => setBroken(true)} onTap={() => setTools((on) => !on)} />
        )}
      </Animated.View>

      {midway ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: toolsH + 18, alignItems: 'center' }}>
          <StoppedHere />
        </View>
      ) : null}

      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: insets.top, backgroundColor: s.page }, headStyle]}>
        {sitting ? (
          <SittingBar sitting={sitting} onStop={onStop} onFinish={onFinish} />
        ) : (
          <Row gap={10} style={{ height: HEAD, paddingHorizontal: 16 }}>
            <RoundBtn icon="close" label={t('read.close')} onPress={back} />
            <Col f1 style={{ alignItems: 'center' }}>
              <T size={16} lh={21} w="900" center numberOfLines={1} accessibilityRole="header">
                {shortTitle(paper.paper)}
              </T>
              {kind === 'native' && pages ? (
                <T size={14} lh={19} w="700" center color={p.sub} accessibilityLiveRegion="polite">
                  {t('shelf.pageOf', { page, total: pages })}
                </T>
              ) : null}
            </Col>
            <RoundBtn icon="more_vert" label={t('book.more')} onPress={() => setSheet('menu')} />
          </Row>
        )}
      </Animated.View>

      <Animated.View
        accessibilityElementsHidden={!tools}
        importantForAccessibility={tools ? 'auto' : 'no-hide-descendants'}
        onLayout={(e) => setToolsH(Math.round(e.nativeEvent.layout.height))}
        style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 14) + 4, backgroundColor: s.page, borderTopLeftRadius: 24, borderTopRightRadius: 24 }, footStyle]}
      >
        {kind === 'native' && pages && pages > 1 ? <PageRow page={page} pages={pages} onGo={goTo} /> : null}
        <Row gap={8} style={{ paddingHorizontal: 16, paddingTop: 10, alignItems: 'stretch' }}>
          <Tool pic={<ArtIcon name="ui-done" size={24} />} label={t('read.questions')} sub={list.questions.length ? t('read.nDoneShort', { n, total: list.questions.length }) : t('read.tickThem')} onPress={() => setSheet('questions')} />
          <Tool pic={<Image source={images.tutorAvatar} contentFit="cover" style={{ width: 24, height: 24, borderRadius: 12 }} accessible={false} accessibilityIgnoresInvertColors />} label="Ollie" sub={t('read.getHelp')} onPress={() => setSheet('ask')} />
          <Tool pic={<ArtIcon name="ui-clock" size={24} />} label={t('read.timer')} sub={t(sitting ? 'read.on' : 'read.off')} onPress={() => (sitting ? onStop() : router.push({ pathname: '/paper-sit', params: { id: paper.paper.id, from: 'reader' } }))} />
        </Row>
        {kind === 'basic' ? (
          <T size={14} lh={19} w="700" center color={p.sub} style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            {t('read.basic')}
          </T>
        ) : null}
      </Animated.View>

      <QuestionsSheet
        visible={sheet === 'questions'}
        list={list}
        work={work}
        onTick={(key) => tick(paper.paper.id, key)}
        onAsk={ask}
        onPage={kind === 'native' ? goTo : undefined}
        onFinish={onFinish}
        onPremium={() => leaveTo(() => router.push('/premium'))}
        onClose={() => setSheet(null)}
      />
      <AskSheet
        visible={sheet === 'ask'}
        path={path}
        list={list}
        question={question}
        language={language}
        onPick={(q) => setAsking(q.key)}
        onTutor={(mode, text) => leaveTo(() => openTutorWith(`${t(`read.hand.${mode}` as StringKey, { paper: shortTitle(paper.paper) })}\n\n${question ? questionName(question, t) : ''}\n${text}`))}
        onSee={(screen, scanId) =>
          leaveTo(() =>
            screen === 'question'
              ? router.push({ pathname: '/smartscan-question', params: { id: String(scanId), paper: paper.paper.id, from: 'reader' } })
              : router.push({ pathname: '/smartscan-ask', params: { id: String(scanId), action: screen } }),
          )
        }
        onPremium={() => leaveTo(() => router.push('/premium'))}
        onClose={() => setSheet(null)}
      />
      <PaperMenu visible={sheet === 'menu'} title={t('book.more')} items={items} onClose={() => setSheet(null)} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </View>
  );
}

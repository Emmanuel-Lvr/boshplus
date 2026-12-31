import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { QuietLine, QuietLink, RowCard, SoftFoot, SoftRow, SoftState, Tag, keepNumber, softPage } from '@/components/exam-centre/ExamParts';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { Btn, Col, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, TitleRow, TopRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { BookCover, coverFor, Plank, SavingCover, Seal, Spine, Thud, wood } from '@/components/library/Booklet';
import { statusLine } from '@/components/library/PaperLibraryUi';
import { PaperMenu, type MenuItem } from '@/components/library/PaperSheet';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { PopIn } from '@/components/ui/motion';
import { recallPaper } from '@/exam-centre/catalogue';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { formatSize, KIND_KEY, LANGUAGE_LABEL, type LibraryPaper } from '@/library/api';
import { sharePaper } from '@/library/sharePaper';
import { shelvesOf, spineLook } from '@/library/shelf';
import { useLibraryActions } from '@/library/useLibraryActions';
import { useShelfCache } from '@/library/useShelf';
import { useTyped } from '@/library/useTyped';
import { ticked, usePaperWork, useWorkOf } from '@/library/work';
import { useAcademicProfile } from '@/store/academic';

/**
 * One official past paper, pulled out of its shelf: what it is, its one button (save, open, a newer copy or Premium) and what
 * can be done with it. The cover fills with colour as the file really arrives. Opened from a list, which hands the paper over;
 * from an old link it is found among the papers on this phone.
 */
export default function ExamPaperScreen() {
  const t = useT();
  const p = kp();
  const s = soft();
  const w = wood();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const path = useAcademicProfile().path;
  const actions = useLibraryActions(path);
  const cache = useShelfCache();
  const works = usePaperWork((x) => x.papers);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [menu, setMenu] = useState(false);
  const paper: LibraryPaper | undefined = recallPaper(id) ?? (id ? actions.localById.get(id)?.paper : undefined) ?? (cache.path === path ? cache.items.find((x) => x.id === id) : undefined);
  const work = useWorkOf(id);
  const typed = useTyped(paper);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));

  // The file has just landed: the booklet drops into the hand.
  const kind = paper ? actions.stateOf(paper).kind : null;
  const was = useRef(kind);
  const [landed, setLanded] = useState(0);
  useEffect(() => {
    if (was.current === 'downloading' && kind === 'read') {
      setLanded((n) => n + 1);
      haptic.success();
      playEvent('action.saved');
    }
    was.current = kind;
  }, [kind]);

  if (!paper) {
    return (
      <Screen tabBar={false} background={s.page} bottomPad={24}>
        <TitleRow title={t('book.title')} onBack={back} label={t('qr.back')} />
        <View style={{ paddingHorizontal: 16 }}>
          {actions.local.ready ? (
            <SoftState image={images.paperProblem} title={t('read.missing')} body={t('read.missingBody')}>
              <Btn tone="violet" label={t('book.toShelf')} onPress={() => router.navigate('/paper-library')} />
            </SoftState>
          ) : null}
        </View>
      </Screen>
    );
  }

  const state = actions.stateOf(paper);
  const local = actions.localById.get(paper.id);
  const status = state.kind === 'waiting' || state.kind === 'failed' || state.kind === 'update' || state.kind === 'expired' ? statusLine(state, t) : null;
  const readable = state.kind === 'read' || state.kind === 'update';
  const questions = paper.kind === 'question_paper' || paper.kind === 'specimen';
  const done = !!work.doneAt && !!local;
  const n = ticked(work);
  const facts = [[paper.session, paper.year].filter(Boolean).join(' '), paper.subjectCode, paper.paperNumber ? t('library.paperN', { n: paper.paperNumber }) : null, LANGUAGE_LABEL[paper.language] ? t(`book.lang.${paper.language}`) : null, formatSize(paper.bytes)].filter(Boolean).join(' · ');

  // The booklets either side of this one on its shelf.
  const shelf = shelvesOf([...(cache.path === path ? cache.items : []), ...actions.local.papers.map((l) => l.paper)], null).find((x) => x.papers.some((y) => y.id === paper.id))?.papers ?? [];
  const at = shelf.findIndex((x) => x.id === paper.id);
  const beside = (other: LibraryPaper | undefined) => (other ? <Spine ghost paper={other} look={spineLook(actions.stateOf(other), works[other.id], false)} /> : null);

  const act = () => actions.act(paper, state);
  /** What a row does while the paper is not on the phone: save it first. */
  const needs = (go: () => void) => () => (readable ? go() : act());
  const first = readable ? null : state.kind === 'locked' || state.kind === 'expired' ? t('book.needsPremium') : t('book.saveFirst');
  const button = {
    download: { label: t('book.save'), icon: 'download' },
    downloading: { label: t('shelf.savingPct', { n: state.kind === 'downloading' ? state.pct : 0 }), icon: undefined },
    waiting: { label: t('library.status.waiting'), icon: undefined },
    failed: { label: t('library.tryAgain'), icon: 'refresh' },
    read: { label: t('shelf.openPaper'), icon: undefined },
    update: { label: t('book.newer'), icon: 'sync' },
    locked: { label: t('papers.seePremium'), icon: undefined },
    expired: { label: t('papers.seePremium'), icon: undefined },
  }[state.kind];
  const busy = state.kind === 'downloading' || state.kind === 'waiting';

  const items: MenuItem[] = [
    ...(local && readable && paper.access === 'free' ? [{ icon: 'ios_share', label: t('book.share'), onPress: () => void sharePaper(local).catch(() => undefined) }] : []),
    { icon: 'flag', label: t('paperReport.title'), onPress: () => setReport({ source: 'official', ref: paper.id, title: paper.title, what: 'paper' }) },
    ...(local ? [{ icon: 'delete', label: t('exams.deleteFromPhone'), danger: true, onPress: () => actions.askDelete(paper) }] : []),
  ];

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      topColor={w.back}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 2 }}>
          <Btn tone={busy ? 'lilac' : 'gold'} icon={button.icon} label={button.label} accessibilityLabel={busy ? `${button.label}. ${t('library.btn.cancel')}` : button.label} onPress={act} />
          {busy ? <QuietLink label={t('library.btn.cancel')} onPress={act} /> : null}
          {state.kind === 'update' ? <QuietLink label={t('xn.readOld')} color={s.ink} onPress={() => actions.openReader(paper)} /> : null}
        </SoftFoot>
      }
    >
      <View style={{ marginTop: -insets.top, paddingTop: insets.top, backgroundColor: w.back }}>
        <TopRow>
          <RoundBtn icon="arrow_back" label={t('qr.back')} onPress={back} />
          <T k="h3" size={20} lh={26} w="900" center style={{ flex: 1 }}>
            {t('book.title')}
          </T>
          <RoundBtn icon="more_vert" label={t('book.more')} onPress={() => setMenu(true)} />
        </TopRow>
        <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ height: 250, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View style={{ position: 'absolute', left: 14, bottom: 0, opacity: 0.5 }}>{beside(shelf[at - 1])}</View>
          <View style={{ position: 'absolute', right: 14, bottom: 0, opacity: 0.5 }}>{beside(shelf[at + 1])}</View>
          <PopIn>
            <Thud at={landed} style={{ marginBottom: 6 }}>
              {state.kind === 'downloading' ? <SavingCover paper={paper} pct={state.pct} /> : <BookCover {...coverFor(paper)} faint={!local} />}
              {done ? (
                <View style={{ position: 'absolute', right: -26, top: -8 }}>
                  <Seal size={86} />
                </View>
              ) : null}
            </Thud>
          </PopIn>
        </View>
      </View>
      <Plank square />
      <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 14 }}>
        <T size={22} lh={28} w="900" center accessibilityRole="header">
          {keepNumber(paper.title)}
        </T>
        <Row gap={8} wrap style={{ justifyContent: 'center' }}>
          {paper.kind !== 'question_paper' ? <Tag label={t(KIND_KEY[paper.kind])} /> : null}
          {paper.pages ? <Tag label={paper.pages === 1 ? t('library.pageOne') : t('library.pages', { n: paper.pages })} /> : null}
          <Tag tone="mint" art="ui-official" label={t('book.official')} />
          <Tag tone="amber" art={paper.access === 'free' ? undefined : 'ui-crown'} label={paper.access === 'free' ? t('exams.accessFree') : t('exams.accessPremium')} />
        </Row>
        {facts ? (
          <T size={14} lh={20} w="700" center color={p.sub}>
            {facts}
          </T>
        ) : null}
        {status ? (
          <T size={14} lh={20} w="800" center accessibilityLiveRegion="polite" color={status.tone === 'warn' ? p.roseInk : p.sub}>
            {status.text}
          </T>
        ) : null}

        {questions ? (
          <RowCard style={{ paddingVertical: 2 }}>
            {done ? <SoftRow first pic={<ArtIcon name="ui-star" size={42} />} title={t('book.doneRow')} sub={t('book.doneBody')} onPress={() => router.push({ pathname: '/paper-done', params: { id: paper.id } })} /> : null}
            <SoftRow first={!done} pic={<ArtIcon name="ui-clock" size={42} />} title={t('book.sit')} sub={first ?? (work.sitting ? t('book.sitting') : t('book.sitBody'))} onPress={needs(() => router.push(work.sitting ? { pathname: '/paper-reader', params: { id: paper.id } } : { pathname: '/paper-sit', params: { id: paper.id } }))} />
            {typed ? <SoftRow pic={<ArtIcon name="exam-ai-write" size={42} />} title={t('book.typed')} sub={t('book.typedBody')} onPress={() => router.push({ pathname: '/hnd-paper', params: { id: typed.id } })} /> : null}
            <SoftRow pic={<ArtIcon name="ui-done" size={42} />} title={t('book.tick')} sub={first ?? (n ? t('read.nDone', { n, total: work.questions.length }) : t('book.tickBody'))} onPress={needs(() => router.push({ pathname: '/paper-reader', params: { id: paper.id, sheet: 'questions' } }))} />
          </RowCard>
        ) : null}

        <Col gap={12}>
          <QuietLine art="ui-done">{t('xn.checkedPaper')}</QuietLine>
          {paper.version > 1 ? <QuietLine art="ui-done">{t('exams.corrected', { n: paper.version })}</QuietLine> : null}
          {paper.enhanced ? <QuietLine art="ui-sparkles">{t('exams.enhanced')}</QuietLine> : null}
          <QuietLine art="icon-saved">{t(local ? 'xn.onThisPhone' : 'xn.onceSaved')}</QuietLine>
        </Col>
      </View>
      <PaperMenu visible={menu} title={t('book.more')} items={items} onClose={() => setMenu(false)} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

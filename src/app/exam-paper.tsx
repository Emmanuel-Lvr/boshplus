import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { QuietLine, QuietLink, SoftFoot, SoftState, SubjectPic, Tag, keepNumber, softPage } from '@/components/exam-centre/ExamParts';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { Bar, Btn, Col, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { BUTTON_LABEL, statusLine } from '@/components/library/PaperLibraryUi';
import { recallPaper } from '@/exam-centre/catalogue';
import { useT } from '@/i18n';
import { formatSize, KIND_KEY, LANGUAGE_LABEL, type LibraryPaper } from '@/library/api';
import { useLibraryActions } from '@/library/useLibraryActions';
import { useAcademicProfile } from '@/store/academic';

/**
 * One official past paper in the Exam Centre: where it comes from, what it is, and its one button (download, read, update or
 * Premium), through the same download manager as the PDF library. Opened from the catalogue, which hands the paper over; from an
 * old link it is found among the papers on this phone.
 */
export default function ExamPaperScreen() {
  const t = useT();
  const p = kp();
  const s = soft();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const path = useAcademicProfile().path;
  const actions = useLibraryActions(path);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const paper: LibraryPaper | undefined = recallPaper(id) ?? (id ? actions.localById.get(id)?.paper : undefined);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  if (!paper) {
    return (
      <Screen tabBar={false} background={s.page} bottomPad={24}>
        <TitleRow title={t('exams.paperTitle')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
          {actions.local.ready ? (
            <SoftState image={images.paperProblem} title={t('exams.paperMissing')}>
              <Btn tone="violet" label={t('exams.backToExams')} onPress={back} />
            </SoftState>
          ) : null}
        </View>
      </Screen>
    );
  }

  const state = actions.stateOf(paper);
  const status = statusLine(state, t);
  const pct = state.kind === 'downloading' ? state.pct : null;
  const onPhone = actions.localById.has(paper.id);
  const when = [paper.session, paper.year].filter(Boolean).join(' ');
  const facts = (
    [
      [t('exams.factKind'), paper.kind === 'question_paper' ? null : t(KIND_KEY[paper.kind])],
      [t('exams.factSession'), when || null],
      [t('exams.factPaper'), paper.paperNumber],
      [t('exams.factPages'), paper.pages ? String(paper.pages) : null],
      [t('exams.factSize'), formatSize(paper.bytes)],
      [t('exams.factLanguage'), LANGUAGE_LABEL[paper.language] ?? null],
    ] as [string, string | null][]
  ).filter((f): f is [string, string] => !!f[1]);
  const waiting = state.kind === 'downloading' || state.kind === 'waiting';

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 2 }}>
          <Btn
            tone={waiting ? 'lilac' : 'gold'}
            icon={state.kind === 'read' ? 'menu_book' : state.kind === 'download' ? 'download' : undefined}
            label={state.kind === 'download' ? t('xn.saveToPhone') : t(BUTTON_LABEL[state.kind])}
            onPress={() => actions.act(paper, state)}
          />
          {state.kind === 'update' ? <QuietLink label={t('xn.readOld')} color={s.ink} onPress={() => actions.openReader(paper)} /> : null}
          <QuietLink label={t('paperReport.title')} onPress={() => setReport({ source: 'official', ref: paper.id, title: paper.title, what: 'paper' })} />
        </SoftFoot>
      }
    >
      <TitleRow title={t('exams.paperTitle')} onBack={back} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Rise>
          <View style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 10 }}>
            <View>
              <View style={{ position: 'absolute', left: 12, top: 8, right: -6, bottom: -2, borderRadius: 14, backgroundColor: s.bigLip, transform: [{ rotate: '7deg' }] }} />
              <View style={{ width: 200, minHeight: 236, paddingVertical: 16, paddingHorizontal: 14, borderRadius: 14, backgroundColor: p.card, alignItems: 'center', gap: 6, boxShadow: `0 5px 0 0 ${s.bigLip}` }}>
                <SubjectPic subjectId={paper.subjectId} name={paper.subject} size={70} />
                <T size={18} lh={23} w="900" center accessibilityRole="header">
                  {keepNumber(paper.title)}
                </T>
                {when && !paper.title.includes(when) ? (
                  <T size={14} lh={19} w="700" center color={p.sub}>
                    {when}
                  </T>
                ) : null}
                <View style={{ flex: 1, minHeight: 8 }} />
                <Col gap={7} style={{ width: 120 }}>
                  {[1, 1, 0.7].map((w, i) => (
                    <View key={i} style={{ height: 6, width: `${w * 100}%`, borderRadius: 3, backgroundColor: s.line }} />
                  ))}
                </Col>
              </View>
            </View>
          </View>
        </Rise>

        <Row gap={8} wrap style={{ justifyContent: 'center' }}>
          <SourceBadge source="official" />
          <Tag small tone={paper.access === 'free' ? 'mint' : 'amber'} art={paper.access === 'free' ? undefined : 'ui-crown'} label={paper.access === 'free' ? t('exams.accessFree') : t('exams.accessPremium')} />
        </Row>

        {status || pct !== null ? (
          <Col gap={8} accessibilityLiveRegion="polite">
            {status ? (
              <T size={14} lh={20} w="800" center color={status.tone === 'good' ? p.mintInk : status.tone === 'warn' ? p.roseInk : p.sub}>
                {status.text}
              </T>
            ) : null}
            {pct !== null ? <Bar tone="violet" track={s.track} value={pct} accessibilityLabel={`${pct}%`} /> : null}
          </Col>
        ) : null}

        <SoftCard style={{ paddingVertical: 2 }}>
          {facts.map(([label, value], i) => (
            <Row key={label} accessible accessibilityLabel={`${label}: ${value}`} gap={12} style={{ minHeight: 42, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: s.line }}>
              <T lh={20} w="700" color={p.sub} style={{ flex: 1 }}>
                {label}
              </T>
              <T lh={20} w="900" style={{ flexShrink: 1, textAlign: 'right' }}>
                {value}
              </T>
            </Row>
          ))}
        </SoftCard>

        <Col gap={12}>
          <QuietLine art="ui-done">{t('xn.checkedPaper')}</QuietLine>
          {paper.version > 1 ? <QuietLine art="ui-done">{t('exams.corrected', { n: paper.version })}</QuietLine> : null}
          {paper.enhanced ? <QuietLine art="ui-sparkles">{t('exams.enhanced')}</QuietLine> : null}
          <QuietLine art="icon-saved">{t(onPhone ? 'xn.onThisPhone' : 'xn.onceSaved')}</QuietLine>
        </Col>

        {onPhone ? <QuietLink label={t('exams.deleteFromPhone')} color={p.roseInk} onPress={() => actions.askDelete(paper)} /> : null}
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

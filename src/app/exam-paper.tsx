import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { StateCard } from '@/components/hnd/HndUi';
import { Bar, Btn, Col, Foot, Hdr, KCard, Note, Row, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { BUTTON_LABEL, PaperTile, statusLine } from '@/components/library/PaperLibraryUi';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { recallPaper } from '@/exam-centre/catalogue';
import { useT } from '@/i18n';
import { formatSize, KIND_KEY, LANGUAGE_LABEL, paperLine, type LibraryPaper } from '@/library/api';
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
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const path = useAcademicProfile().path;
  const actions = useLibraryActions(path);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const paper: LibraryPaper | undefined = recallPaper(id) ?? (id ? actions.localById.get(id)?.paper : undefined);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  if (!paper) {
    return (
      <Screen bottomPad={24}>
        <Hdr inset={false} title={t('exams.paperTitle')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>{actions.local.ready ? <StateCard image={images.thinking} title={t('exams.paperMissing')} action={t('exams.backToExams')} onAction={back} /> : null}</View>
      </Screen>
    );
  }

  const state = actions.stateOf(paper);
  const status = statusLine(state, t);
  const pct = state.kind === 'downloading' ? state.pct : null;
  const onPhone = actions.localById.has(paper.id);
  const facts: [string, string | null][] = [
    [t('exams.factKind'), t(KIND_KEY[paper.kind])],
    [t('library.year'), paper.year ? String(paper.year) : null],
    [t('exams.factSession'), paper.session],
    [t('exams.factPaper'), paper.paperNumber],
    [t('exams.factPages'), paper.pages ? String(paper.pages) : null],
    [t('exams.factSize'), formatSize(paper.bytes)],
    [t('exams.factLanguage'), LANGUAGE_LABEL[paper.language] ?? null],
  ];
  const main = (
    <Btn
      tone={state.kind === 'locked' || state.kind === 'expired' ? 'gold' : state.kind === 'downloading' || state.kind === 'waiting' ? 'soft' : 'primary'}
      icon={state.kind === 'read' ? 'menu_book' : state.kind === 'download' ? 'download' : undefined}
      label={t(BUTTON_LABEL[state.kind])}
      onPress={() => actions.act(paper, state)}
    />
  );

  return (
    <Screen bottomPad={24} footer={<Foot>{main}</Foot>}>
      <Hdr inset={false} title={t('exams.paperTitle')} onBack={back} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Col gap={8}>
          <SourceBadge source="official" />
          <Row gap={12}>
            <PaperTile paper={paper} />
            <Col f1>
              <T k="h2" accessibilityRole="header">
                {paper.title}
              </T>
              <T k="sm" color={p.sub}>
                {paperLine(paper, t)}
              </T>
            </Col>
          </Row>
        </Col>

        <Row gap={8} wrap top>
          {facts
            .filter((f): f is [string, string] => !!f[1])
            .map(([label, value]) => (
              <KCard key={label} tight flat style={{ minWidth: '30%', flexGrow: 1, flexBasis: '30%', gap: 2 }}>
                <T k="tag" color={p.sub}>
                  {label}
                </T>
                <T w="800" numberOfLines={2}>
                  {value}
                </T>
              </KCard>
            ))}
        </Row>

        <Note icon="verified_user" iconColor={p.primary}>
          <Col gap={4}>
            <T k="sm" w="900">
              {t('exams.provenanceTitle')}
            </T>
            <T k="sm" color={p.sub}>
              {t('exams.provenanceBody')}
            </T>
            {paper.version > 1 ? (
              <T k="sm" color={p.sub}>
                {t('exams.corrected', { n: paper.version })}
              </T>
            ) : null}
            {paper.enhanced ? (
              <T k="sm" color={p.sub}>
                {t('exams.enhanced')}
              </T>
            ) : null}
          </Col>
        </Note>

        <Row gap={8}>
          <ArtIcon name={paper.access === 'free' ? 'icon-unlocked' : 'ui-crown'} size={28} />
          <T w="800">{paper.access === 'free' ? t('exams.accessFree') : t('exams.accessPremium')}</T>
        </Row>

        {status ? (
          <T k="sm" w="700" color={status.tone === 'good' ? p.mintInk : status.tone === 'warn' ? p.roseInk : p.sub}>
            {status.text}
          </T>
        ) : null}
        {pct !== null ? <Bar thin value={pct} accessibilityLabel={`${pct}%`} /> : null}

        {state.kind === 'update' ? <Btn tone="soft" label={t('library.btn.read')} onPress={() => actions.openReader(paper)} /> : null}
        {onPhone ? <Btn sm tone="soft" label={t('exams.deleteFromPhone')} onPress={() => actions.askDelete(paper)} /> : null}
        <Btn sm tone="ghost" icon="flag" label={t('paperReport.title')} onPress={() => setReport({ source: 'official', ref: paper.id, title: paper.title, what: 'paper' })} />
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

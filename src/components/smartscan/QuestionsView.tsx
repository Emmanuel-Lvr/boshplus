import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { Chip, Col, Hero, K, KCard, Ms, Note, Row, T, kp } from '@/components/kit';
import { TactileButton } from '@/components/ui/TactileButton';
import { isWorking, type ScanQuestion } from '@/smartscan/api';
import type { SmartScanState } from '@/smartscan/useSmartScan';

import { listPages, PageTiles, QuestionCard, ScanProgress, ScanState } from './ScanParts';

interface Props {
  scan: SmartScanState;
  onExtract: () => void;
  onOpen: (q: ScanQuestion) => void;
  onPage: (page: number) => void;
  onOriginal: () => void;
  onPremium: () => void;
}

/** The problem states every SmartScan view shares: no connection, Premium, not set up, limits. */
export function ScanProblemState({ scan, onRetry, onPremium }: { scan: SmartScanState; onRetry: () => void; onPremium: () => void }) {
  const p = scan.problem!;
  if (p.kind === 'premium_required') {
    return (
      <ScanState image={images.locked} title="Part of BoshPlus Premium" body="The questions of a Premium paper open with Premium, like the paper itself.">
        <TactileButton label="See Premium" onPress={onPremium} fullWidth />
      </ScanState>
    );
  }
  if (p.kind === 'offline') {
    return (
      <ScanState image={images.offline} title="SmartScan needs a connection" body="The PDF still works offline. Questions open again once you are back online.">
        <TactileButton label="Try again" tone="soft" leadingIcon="refresh" onPress={onRetry} fullWidth />
      </ScanState>
    );
  }
  return (
    <ScanState image={images.oops} title={p.kind === 'quota' ? 'That is enough scans for today' : p.kind === 'not_configured' ? 'SmartScan is not ready yet' : 'Something went wrong'} body={p.message}>
      <TactileButton label="Try again" tone="soft" leadingIcon="refresh" onPress={onRetry} fullWidth />
    </ScanState>
  );
}

/** The reader's "Questions" mode: whatever state the scan is in, then the questions themselves. */
export function QuestionsView({ scan, onExtract, onOpen, onPage, onOriginal, onPremium }: Props) {
  const [section, setSection] = useState<string | null>(null);
  const [showFailed, setShowFailed] = useState(false);
  const { doc, data } = scan;
  const questions = useMemo(() => data?.questions ?? [], [data]);
  const sections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of questions) if (q.section) counts.set(q.section, (counts.get(q.section) ?? 0) + 1);
    return [...counts.entries()];
  }, [questions]);

  if (scan.problem && (!data || scan.problem.kind === 'premium_required')) {
    return <ScanProblemState scan={scan} onRetry={scan.reload} onPremium={onPremium} />;
  }
  if (doc === undefined) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={kp().primary} />
      </View>
    );
  }
  if (doc === null) {
    return (
      <ScanState image={images.scan} title="No questions yet" body="SmartScan reads this paper and splits it into numbered questions you can open, search and ask Ollie about.">
        <TactileButton label={scan.starting ? 'Starting…' : 'Extract all questions'} leadingIcon="document_scanner" onPress={onExtract} disabled={scan.starting} fullWidth />
      </ScanState>
    );
  }
  if (isWorking(doc.status)) return <ScanProgress doc={doc} onKeepReading={onOriginal} />;
  if (doc.status === 'failed') {
    return (
      <ScanState image={images.oops} title="We couldn't read this paper" body="None of its pages could be read reliably, so nothing was guessed. You can still read the PDF, and try SmartScan again later.">
        {scan.problem ? (
          <T k="sm" center color={K.rose}>
            {scan.problem.message}
          </T>
        ) : null}
        <View style={{ flex: 1 }} />
        <TactileButton label={scan.starting ? 'Trying…' : 'Try again'} leadingIcon="refresh" onPress={onExtract} disabled={scan.starting} fullWidth />
        <TactileButton label="Read the PDF" tone="soft" leadingIcon="picture_as_pdf" onPress={onOriginal} fullWidth />
      </ScanState>
    );
  }
  if (!data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={kp().primary} />
      </View>
    );
  }
  if (!questions.length) {
    const failed = doc.pagesFailed;
    return (
      <ScanState
        image={failed.length ? images.oops : images.thinking}
        title={failed.length ? `We couldn't read ${listPages(failed)}` : doc.held ? 'Questions are being checked' : 'No questions in this PDF'}
        body={
          failed.length
            ? 'The scan is too faint to read reliably, and no questions were found on the other pages. Nothing was guessed.'
            : doc.held
              ? `SmartScan found ${doc.held} question${doc.held === 1 ? '' : 's'} it was not sure about. They appear here once our team has compared them with the paper.`
              : data.paper.kind === 'marking_scheme'
                ? 'This is a marking guide: it has answers and mark points, but no numbered questions to pull out.'
                : 'SmartScan found no numbered questions on its pages.'
        }
      >
        <View style={{ flex: 1 }} />
        <TactileButton label="Read the PDF" leadingIcon="picture_as_pdf" onPress={onOriginal} fullWidth />
      </ScanState>
    );
  }

  const shown = section ? questions.filter((q) => q.section === section) : questions;
  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 32, paddingTop: 4 }}>
      <Hero style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }}>
        <Ms name="auto_awesome" fill size={26} color={K.gold} />
        <Col f1>
          <T w="900" color="#ffffff">
            {questions.length} question{questions.length === 1 ? '' : 's'}
            {sections.length ? ` · ${sections.length} section${sections.length === 1 ? '' : 's'}` : ''}
          </T>
          <T k="sm" color={kp().heroSub}>
            From {doc.pagesTotal ?? '?'} pages. Wording kept exactly as printed.
          </T>
        </Col>
      </Hero>
      {doc.pagesFailed.length ? (
        <KCard tight bg={kp().roseBg} borderColor={K.rose} lipColor={K.rose} onPress={() => setShowFailed((v) => !v)} accessibilityRole="button" style={{ gap: 8 }}>
          <Row gap={8} top>
            <Ms name="error" fill size={20} color={kp().roseInk} />
            <T k="sm" w="800" color={kp().roseInk} style={{ flex: 1 }}>
              {`We couldn't read ${listPages(doc.pagesFailed)}, so questions on ${doc.pagesFailed.length === 1 ? 'it' : 'them'} may be missing. Nothing was guessed. Read ${doc.pagesFailed.length === 1 ? 'that page' : 'those pages'} in the PDF.`}
            </T>
            <Ms name={showFailed ? 'expand_less' : 'expand_more'} size={20} color={kp().roseInk} />
          </Row>
          {showFailed && doc.pagesTotal ? <PageTiles total={doc.pagesTotal} failed={doc.pagesFailed} /> : null}
        </KCard>
      ) : null}
      {doc.held ? (
        <Note icon="rate_review" iconColor={kp().goldInk}>
          {`${doc.held} more question${doc.held === 1 ? ' is' : 's are'} waiting for a check by our team, because SmartScan was not sure ${doc.held === 1 ? 'it was' : 'they were'} read right.`}
        </Note>
      ) : null}
      {sections.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} accessibilityRole="tablist" accessibilityLabel="Sections">
          {[[null, questions.length] as const, ...sections].map(([s, n]) => (
            <Chip key={s ?? 'all'} label={s ? `Section ${s} · ${n}` : `All ${n}`} on={s === section} onPress={() => setSection(s)} />
          ))}
        </ScrollView>
      ) : null}
      {shown.map((q, i) => {
        // A section heading above the first question of each section.
        const header = q.section && q.section !== shown[i - 1]?.section ? q.section : null;
        const instructions = header ? data.meta.sections?.find((s) => s.name === header)?.instructions : undefined;
        return (
          <View key={q.id} style={{ gap: 8 }}>
            {header ? (
              <T k="tag" color={kp().sub} style={{ marginTop: 4 }} accessibilityRole="header">
                SECTION {header.toUpperCase()}
                {instructions ? ` · ${instructions.toUpperCase()}` : ''}
              </T>
            ) : null}
            <QuestionCard question={q} index={i} onOpen={() => onOpen(q)} onPage={onPage} />
          </View>
        );
      })}
    </ScrollView>
  );
}

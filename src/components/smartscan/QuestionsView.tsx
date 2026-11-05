import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { isWorking, type ScanQuestion } from '@/smartscan/api';
import type { SmartScanState } from '@/smartscan/useSmartScan';
import { colors } from '@/theme';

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
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator color={colors.primary} />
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
          <Text variant="body-sm" className="text-center text-error">
            {scan.problem.message}
          </Text>
        ) : null}
        <View className="flex-1" />
        <TactileButton label={scan.starting ? 'Trying…' : 'Try again'} leadingIcon="refresh" onPress={onExtract} disabled={scan.starting} fullWidth />
        <TactileButton label="Read the PDF" tone="soft" leadingIcon="picture_as_pdf" onPress={onOriginal} fullWidth />
      </ScanState>
    );
  }
  if (!data) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator color={colors.primary} />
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
        <View className="flex-1" />
        <TactileButton label="Read the PDF" leadingIcon="picture_as_pdf" onPress={onOriginal} fullWidth />
      </ScanState>
    );
  }

  const shown = section ? questions.filter((q) => q.section === section) : questions;
  return (
    <ScrollView contentContainerClassName="gap-3 px-4 pb-8 pt-1">
      <View className="flex-row items-center gap-2.5 rounded-2xl bg-hero px-3.5 py-3">
        <Icon name="auto_awesome" size={26} color="#fdc73a" />
        <View className="flex-1">
          <Text variant="body-lg" weight="900" style={{ color: '#ffffff' }}>
            {questions.length} question{questions.length === 1 ? '' : 's'}
            {sections.length ? ` · ${sections.length} section${sections.length === 1 ? '' : 's'}` : ''}
          </Text>
          <Text variant="body-sm" style={{ color: '#dee0ff' }}>
            From {doc.pagesTotal ?? '?'} pages. Wording kept exactly as printed.
          </Text>
        </View>
      </View>

      {doc.pagesFailed.length ? (
        <Pressable accessibilityRole="button" onPress={() => setShowFailed((v) => !v)} className="gap-2 rounded-2xl bg-error-container px-3.5 py-3">
          <View className="flex-row items-start gap-2">
            <Icon name="error" size={20} color={colors['on-error-container']} />
            <Text variant="body-sm" weight="800" className="flex-1" style={{ color: colors['on-error-container'] }}>
              {`We couldn't read ${listPages(doc.pagesFailed)}, so questions on ${doc.pagesFailed.length === 1 ? 'it' : 'them'} may be missing. Nothing was guessed. Read ${doc.pagesFailed.length === 1 ? 'that page' : 'those pages'} in the PDF.`}
            </Text>
            <Icon name={showFailed ? 'expand_less' : 'expand_more'} size={20} color={colors['on-error-container']} />
          </View>
          {showFailed && doc.pagesTotal ? <PageTiles total={doc.pagesTotal} failed={doc.pagesFailed} /> : null}
        </Pressable>
      ) : null}
      {doc.held ? (
        <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container px-3.5 py-2.5">
          <Icon name="rate_review" size={20} color={colors.secondary} />
          <Text variant="body-sm" className="flex-1 text-on-surface">
            {doc.held} more question{doc.held === 1 ? ' is' : 's are'} waiting for a check by our team, because SmartScan was not sure {doc.held === 1 ? 'it was' : 'they were'} read right.
          </Text>
        </View>
      ) : null}

      {sections.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" accessibilityRole="tablist" accessibilityLabel="Sections">
          {[[null, questions.length] as const, ...sections].map(([s, n]) => {
            const on = s === section;
            return (
              <Pressable
                key={s ?? 'all'}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setSection(s)}
                className="h-10 justify-center rounded-full px-3.5"
                style={{ backgroundColor: on ? colors['primary-container'] : colors['surface-container-lowest'], borderWidth: on ? 0 : 1, borderColor: colors['outline-variant'] }}
              >
                <Text variant="label-md" weight={on ? '900' : '800'} style={{ color: on ? '#ffffff' : colors['on-surface'] }}>
                  {s ? `Section ${s} · ${n}` : `All ${n}`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {shown.map((q, i) => {
        // A section heading above the first question of each section.
        const header = q.section && q.section !== shown[i - 1]?.section ? q.section : null;
        const instructions = header ? data.meta.sections?.find((s) => s.name === header)?.instructions : undefined;
        return (
          <View key={q.id} className="gap-2">
            {header ? (
              <Text variant="label-md" weight="900" className="mt-1 tracking-widest text-on-surface-variant" accessibilityRole="header">
                SECTION {header.toUpperCase()}
                {instructions ? ` · ${instructions.toUpperCase()}` : ''}
              </Text>
            ) : null}
            <QuestionCard question={q} index={i} onOpen={() => onOpen(q)} onPage={onPage} />
          </View>
        );
      })}
    </ScrollView>
  );
}

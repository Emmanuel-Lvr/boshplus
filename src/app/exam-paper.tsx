import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { HndHeader, StateCard } from '@/components/hnd/HndUi';
import { Screen } from '@/components/layout/Screen';
import { BUTTON_LABEL, PaperTile, statusLine } from '@/components/library/PaperLibraryUi';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { recallPaper } from '@/exam-centre/catalogue';
import { useT } from '@/i18n';
import { formatSize, KIND_KEY, LANGUAGE_LABEL, paperLine, type LibraryPaper } from '@/library/api';
import { useLibraryActions } from '@/library/useLibraryActions';
import { useAcademicProfile } from '@/store/academic';
import { colors } from '@/theme';

/**
 * One official past paper in the Exam Centre: where it comes from, what it is, and its one button (download, read, update or
 * Premium), through the same download manager as the PDF library. Opened from the catalogue, which hands the paper over; from an
 * old link it is found among the papers on this phone.
 */
export default function ExamPaperScreen() {
  const t = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const path = useAcademicProfile().path;
  const actions = useLibraryActions(path);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const paper: LibraryPaper | undefined = recallPaper(id) ?? (id ? actions.localById.get(id)?.paper : undefined);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  if (!paper) {
    return (
      <Screen headerPadding={16} header={<HndHeader title={t('exams.paperTitle')} subtitle={t('exams.sourceOfficial')} onBack={back} />} bottomPad={24}>
        <View className="px-margin pt-space-md">
          {actions.local.ready ? <StateCard image={images.thinking} title={t('exams.paperMissing')} action={t('exams.backToExams')} onAction={back} /> : null}
        </View>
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

  return (
    <Screen headerPadding={16} header={<HndHeader title={t('exams.paperTitle')} subtitle={t('exams.sourceOfficial')} onBack={back} />} bottomPad={24}>
      <View className="gap-space-md px-margin pt-space-md">
        <View className="gap-2">
          <SourceBadge source="official" />
          <View className="flex-row items-center gap-3">
            <PaperTile paper={paper} />
            <View className="min-w-0 flex-1">
              <Text variant="headline-md" accessibilityRole="header">
                {paper.title}
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {paperLine(paper, t)}
              </Text>
            </View>
          </View>
        </View>

        <View className="flex-row flex-wrap gap-2">
          {facts
            .filter((f): f is [string, string] => !!f[1])
            .map(([label, value]) => (
              <View key={label} className="min-w-[30%] flex-1 rounded-2xl bg-surface-container-lowest px-3 py-2.5" style={{ borderWidth: 1, borderColor: colors['surface-container-high'] }}>
                <Text variant="label-sm" weight="800" className="uppercase text-on-surface-variant">
                  {label}
                </Text>
                <Text variant="body-md" weight="800" numberOfLines={2}>
                  {value}
                </Text>
              </View>
            ))}
        </View>

        <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container-low p-3">
          <Icon name="verified_user" size={20} color={colors.primary} />
          <View className="min-w-0 flex-1 gap-1">
            <Text variant="body-sm" weight="800">
              {t('exams.provenanceTitle')}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('exams.provenanceBody')}
            </Text>
            {paper.version > 1 ? (
              <Text variant="body-sm" className="text-on-surface-variant">
                {t('exams.corrected', { n: paper.version })}
              </Text>
            ) : null}
            {paper.enhanced ? (
              <Text variant="body-sm" className="text-on-surface-variant">
                {t('exams.enhanced')}
              </Text>
            ) : null}
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <Icon name={paper.access === 'free' ? 'lock_open' : 'workspace_premium'} size={20} color={paper.access === 'free' ? colors.primary : colors.secondary} />
          <Text variant="body-md" weight="800">
            {paper.access === 'free' ? t('exams.accessFree') : t('exams.accessPremium')}
          </Text>
        </View>

        {status ? (
          <Text variant="body-sm" weight="700" style={{ color: status.tone === 'good' ? colors.primary : status.tone === 'warn' ? colors.error : colors['on-surface-variant'] }}>
            {status.text}
          </Text>
        ) : null}
        {pct !== null ? (
          <View className="h-2 overflow-hidden rounded-full bg-surface-container" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
            <View className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(3, pct)}%` }} />
          </View>
        ) : null}

        <TactileButton
          label={t(BUTTON_LABEL[state.kind])}
          tone={state.kind === 'locked' || state.kind === 'expired' ? 'reward' : state.kind === 'downloading' || state.kind === 'waiting' ? 'outline' : 'primary'}
          leadingIcon={state.kind === 'read' ? 'menu_book' : state.kind === 'download' ? 'download' : undefined}
          onPress={() => actions.act(paper, state)}
        />
        {state.kind === 'update' ? <TactileButton label={t('library.btn.read')} tone="soft" onPress={() => actions.openReader(paper)} /> : null}
        {onPhone ? <TactileButton label={t('exams.deleteFromPhone')} tone="soft" size="sm" onPress={() => actions.askDelete(paper)} /> : null}
        <TactileButton label={t('paperReport.title')} tone="outline" size="sm" leadingIcon="flag" onPress={() => setReport({ source: 'official', ref: paper.id, title: paper.title, what: 'paper' })} />
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

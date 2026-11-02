import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { examLabel } from '@/data/library';
import { useT } from '@/i18n';
import { getPaperSubject, type PastPaper } from '@/data/past-questions';
import { formatBytes } from '@/lib/pdf';
import { colors, subjects } from '@/theme';

export type PdfState = 'locked' | 'ready' | 'downloading' | 'downloaded';

export interface LibraryPaperCardProps {
  paper: PastPaper;
  /** 0-100 of an unfinished attempt; 0 when the paper has not been started. */
  progress: number;
  best?: { correct: number; total: number };
  saved: boolean;
  /** Whether the whole paper (not just the PDF) needs Premium for this student. */
  paperLocked: boolean;
  pdf: PdfState;
  /** 0-100 while `pdf` is "downloading". */
  downloadPct: number;
  downloadBytes?: number;
  onPractice: () => void;
  onToggleSaved: () => void;
  onPdf: () => void;
  onMore: () => void;
}

const gold = () => ({ bg: colors['secondary-fixed'], fg: colors['on-secondary-fixed'], edge: colors['secondary-fixed-dim'] });

/** One paper in the exam library: badges, title, progress, and the Practice / PDF actions. */
export function LibraryPaperCard({ paper, progress, best, saved, paperLocked, pdf, downloadPct, downloadBytes, onPractice, onToggleSaved, onPdf, onMore }: LibraryPaperCardProps) {
  const t = useT();
  const subject = getPaperSubject(paper);
  const accent = subjects[subject.key];
  const started = progress > 0;
  const bestPct = best ? Math.round((best.correct / best.total) * 100) : null;

  return (
    <View
      className="overflow-hidden rounded-2xl bg-surface-container-lowest p-space-md"
      style={{ borderWidth: 2, borderColor: colors['surface-container-high'], boxShadow: `0 3px 0 0 ${colors['surface-container-high']}` }}
    >
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: accent.color }} />

      <View className="flex-row items-center gap-2 pl-1">
        <View className="rounded-md bg-surface-container-high px-2 py-1">
          <Text variant="label-sm" weight="800" className="text-on-surface-variant" style={{ letterSpacing: 0.8 }}>
            {examLabel(paper)}
          </Text>
        </View>
        <View className="flex-row items-center gap-1 rounded-md bg-tertiary-fixed px-2 py-1">
          {paper.ai ? <Icon name="auto_awesome" size={12} color={colors.tertiary} /> : null}
          <Text variant="label-sm" weight="900" className="text-tertiary" style={{ letterSpacing: 0.6 }}>
            {paper.ai ? t('papers.aiWritten') : String(paper.year)}
          </Text>
        </View>
        <Text variant="label-sm" weight="800" numberOfLines={1} className="flex-1 text-on-surface-variant" style={{ letterSpacing: 0.4 }}>
          {paper.label}
        </Text>
        {pdf === 'downloaded' ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('papers.moreOptions')} onPress={onMore} hitSlop={8} className="h-8 w-8 items-center justify-center">
            <Icon name="more_vert" size={22} color={colors['on-surface-variant']} />
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={saved ? t('papers.unsave') : t('papers.save')} accessibilityState={{ selected: saved }} onPress={onToggleSaved} hitSlop={8} className="h-8 w-8 items-center justify-center">
          <Icon name={saved ? 'bookmark_added' : 'bookmark'} size={24} color={saved ? colors.primary : colors['on-surface-variant']} />
        </Pressable>
      </View>

      <View className="mt-2.5 pl-1">
        <Text variant="headline-md" className="uppercase" style={{ letterSpacing: 0.2 }}>
          {subject.name}
        </Text>
        <View className="mt-1 flex-row flex-wrap items-center gap-x-2 gap-y-1">
          <Text variant="body-sm" className="text-on-surface-variant">
            {t('papers.questionsMeta', { n: paper.questions.length })} • {Math.floor(paper.durationMin / 60) ? `${Math.floor(paper.durationMin / 60)}h ` : ''}
            {String(paper.durationMin % 60).padStart(2, '0')}m • {paper.title}
          </Text>
          {paperLocked ? (
            <View className="flex-row items-center gap-0.5 rounded-full bg-secondary-fixed px-1.5 py-0.5">
              <Icon name="workspace_premium" size={12} color={colors['on-secondary-fixed']} />
              <Text variant="label-sm" weight="900" className="text-on-secondary-fixed" style={{ fontSize: 10, letterSpacing: 0.3 }}>
                PREMIUM
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {pdf === 'downloaded' ? (
        <View className="mt-3 flex-row items-center gap-1.5 self-start rounded-lg bg-primary-fixed px-2.5 py-1.5">
          <Icon name="check_circle" size={16} color={colors.primary} />
          <Text variant="label-sm" weight="800" className="text-on-primary-fixed" style={{ letterSpacing: 0.2 }}>
            {t('papers.downloaded', { size: downloadBytes ? ` (${formatBytes(downloadBytes)})` : '' })}
          </Text>
        </View>
      ) : null}

      {pdf === 'downloading' ? (
        <View className="mt-3 gap-1.5 pl-1">
          <View className="flex-row items-center justify-between">
            <Text variant="label-sm" weight="800" className="text-tertiary">
              {t('papers.downloading')}
            </Text>
            <Text variant="label-sm" weight="900" className="text-tertiary">
              {downloadPct}%
            </Text>
          </View>
          <ProgressBar value={downloadPct} height={8} color={colors.tertiary} trackColor={colors['tertiary-fixed']} />
        </View>
      ) : started ? (
        <View className="mt-3 gap-1.5 pl-1">
          <View className="flex-row items-center justify-between">
            <Text variant="label-sm" weight="800" className="text-on-surface-variant">
              {t('papers.progress')}
            </Text>
            <Text variant="label-sm" weight="900" className="text-primary">
              {t('papers.completed', { n: progress })}
            </Text>
          </View>
          <ProgressBar value={progress} height={8} />
        </View>
      ) : bestPct !== null ? (
        <View className="mt-3 gap-1.5 pl-1">
          <View className="flex-row items-center justify-between">
            <Text variant="label-sm" weight="800" className="text-on-surface-variant">
              {t('papers.bestScore')}
            </Text>
            <Text variant="label-sm" weight="900" style={{ color: '#16A34A' }}>
              {bestPct}%
            </Text>
          </View>
          <ProgressBar value={bestPct} height={8} color="#22C55E" />
        </View>
      ) : null}

      <View className="mt-3.5 flex-row gap-space-sm">
        <TactileButton
          label={started ? t('papers.continue') : best ? t('papers.retry') : t('papers.practice')}
          size="md"
          height={44}
          radius={12}
          flex
          leadingIcon="play_arrow"
          labelWeight="800"
          onPress={onPractice}
        />
        {pdf === 'locked' ? (
          <TactileButton
            label="PDF"
            size="md"
            height={44}
            radius={12}
            flex
            leadingIcon="lock"
            trailingIcon="workspace_premium"
            bgColor={gold().bg}
            fgColor={gold().fg}
            edgeColor={gold().edge}
            labelWeight="800"
            onPress={onPdf}
          />
        ) : pdf === 'ready' ? (
          <TactileButton label={t('papers.downloadPdf')} size="md" height={44} radius={12} flex leadingIcon="download" tone="soft" labelWeight="800" onPress={onPdf} />
        ) : pdf === 'downloading' ? (
          <TactileButton
            label={`${downloadPct}%`}
            size="md"
            height={44}
            radius={12}
            flex
            leadingIcon="downloading"
            bgColor={colors['tertiary-fixed']}
            fgColor={colors.tertiary}
            edgeColor={colors['tertiary-fixed-dim']}
            labelWeight="800"
            disabled={false}
          />
        ) : (
          <TactileButton label={t('papers.openPdf')} size="md" height={44} radius={12} flex leadingIcon="description" tone="soft" labelWeight="800" onPress={onPdf} />
        )}
      </View>
    </View>
  );
}

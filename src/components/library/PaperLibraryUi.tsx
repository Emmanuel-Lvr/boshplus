import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { getSubject } from '@/academic';
import { MetaRow } from '@/components/hnd/HndUi';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT, type StringKey, type Translate } from '@/i18n';
import { formatSize, KIND_KEY, paperLine, type LibraryPaper } from '@/library/api';
import type { RowState } from '@/library/state';
import { colors } from '@/theme';

/**
 * Pieces of the past-paper library screens, in the same style as the HND papers screens (components/hnd/HndUi.tsx).
 */

const KIND_ICON: Record<LibraryPaper['kind'], string> = {
  question_paper: 'description',
  marking_scheme: 'fact_check',
  examiner_report: 'rate_review',
  specimen: 'draft',
};

export function PaperTile({ paper }: { paper: LibraryPaper }) {
  const icon = (paper.subjectId ? getSubject(paper.subjectId)?.icon : null) ?? KIND_ICON[paper.kind];
  const scheme = paper.kind !== 'question_paper';
  return (
    <View className={`h-12 w-12 items-center justify-center rounded-2xl ${scheme ? 'bg-secondary-container' : 'bg-primary-fixed'}`} style={{ boxShadow: `0 3px 0 0 ${scheme ? '#e8b600' : '#bbc3ff'}` }}>
      <Icon name={icon} size={26} color={scheme ? colors['on-secondary-container'] : colors.primary} />
    </View>
  );
}

function StateButton({ state, onPress, label }: { state: RowState; onPress: () => void; label: string }) {
  const look: Record<RowState['kind'], { icon: string; bg: string; fg: string }> = {
    download: { icon: 'download', bg: colors['primary-container'], fg: '#ffffff' },
    locked: { icon: 'lock', bg: colors['secondary-container'], fg: colors['on-secondary-container'] },
    read: { icon: 'menu_book', bg: colors['surface-container'], fg: colors.primary },
    update: { icon: 'sync', bg: colors['surface-container'], fg: colors.primary },
    expired: { icon: 'lock_clock', bg: colors['surface-container'], fg: colors['on-surface-variant'] },
    downloading: { icon: 'close', bg: colors['surface-container'], fg: colors['on-surface'] },
    waiting: { icon: 'schedule', bg: colors['surface-container'], fg: colors['on-surface-variant'] },
    failed: { icon: 'refresh', bg: colors['error-container'], fg: colors.error },
  };
  const l = look[state.kind];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} className="h-11 w-11 items-center justify-center rounded-full active:opacity-70" style={{ backgroundColor: l.bg }}>
      {state.kind === 'downloading' ? (
        <View className="items-center justify-center">
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      ) : (
        <Icon name={l.icon} size={22} color={l.fg} />
      )}
    </Pressable>
  );
}

export const BUTTON_LABEL: Record<RowState['kind'], StringKey> = {
  download: 'library.btn.download',
  locked: 'library.btn.locked',
  read: 'library.btn.read',
  update: 'library.btn.update',
  expired: 'library.btn.expired',
  downloading: 'library.btn.cancel',
  waiting: 'library.btn.cancel',
  failed: 'library.btn.retry',
};

export function statusLine(state: RowState, t: Translate): { text: string; tone: 'muted' | 'good' | 'warn' } | null {
  switch (state.kind) {
    case 'read': {
      const { lastPage, pageCount } = state.local;
      return { text: lastPage ? (pageCount ? t('library.status.pageOf', { page: lastPage, total: pageCount }) : t('library.status.page', { page: lastPage })) : t('library.onPhone'), tone: 'good' };
    }
    case 'update':
      return { text: t('library.status.update'), tone: 'warn' };
    case 'expired':
      return { text: t('library.status.expired'), tone: 'warn' };
    case 'downloading':
      return { text: t('library.status.downloading', { n: state.pct }), tone: 'muted' };
    case 'waiting':
      return { text: state.note ?? t('library.status.waiting'), tone: 'muted' };
    case 'failed':
      return { text: state.message, tone: 'warn' };
    case 'locked':
      return { text: t('profile.premium'), tone: 'muted' };
    default:
      return null;
  }
}

export function LibraryPaperRow({ paper, state, onPress, onAction, onLongPress, badge }: { paper: LibraryPaper; state: RowState; onPress: () => void; onAction: () => void; onLongPress?: () => void; /** Shown above the paper (the Exam Centre's source badge). */ badge?: ReactNode }) {
  const t = useT();
  const status = statusLine(state, t);
  const button = t(BUTTON_LABEL[state.kind]);
  const pct = state.kind === 'downloading' ? state.pct : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${paper.title}. ${button}`}
      onPress={onPress}
      onLongPress={onLongPress}
      className="rounded-[20px] bg-surface-container-lowest p-space-md active:translate-y-[3px]"
      style={{ boxShadow: '0 4px 0 0 #e2dfff' }}
    >
      {badge ? <View className="mb-2">{badge}</View> : null}
      <View className="flex-row items-center gap-3">
        <PaperTile paper={paper} />
        <View className="min-w-0 flex-1">
          <Text variant="body-lg" weight="800" className="text-on-surface" numberOfLines={2}>
            {paper.title}
          </Text>
          <MetaRow items={[paperLine(paper, t), paper.kind !== 'question_paper' ? t(KIND_KEY[paper.kind]) : null, paper.pages ? (paper.pages === 1 ? t('library.pageOne') : t('library.pages', { n: paper.pages })) : null, formatSize(paper.bytes)]} />
          {status ? (
            <View className="mt-1 flex-row items-center gap-1">
              {state.kind === 'locked' ? <Icon name="workspace_premium" size={14} color={colors.secondary} /> : null}
              {state.kind === 'read' ? <Icon name="offline_pin" size={14} color={colors.primary} /> : null}
              <Text variant="label-sm" weight="700" numberOfLines={2} style={{ color: status.tone === 'good' ? colors.primary : status.tone === 'warn' ? colors.error : colors['on-surface-variant'] }}>
                {status.text}
              </Text>
            </View>
          ) : null}
        </View>
        <StateButton state={state} onPress={onAction} label={button} />
      </View>
      {pct !== null ? (
        <View className="mt-3 h-2 overflow-hidden rounded-full bg-surface-container" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
          <View className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(3, pct)}%` }} />
        </View>
      ) : null}
    </Pressable>
  );
}

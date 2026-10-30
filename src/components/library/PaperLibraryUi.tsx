import { ActivityIndicator, Pressable, View } from 'react-native';

import { getSubject } from '@/academic';
import { MetaRow } from '@/components/hnd/HndUi';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatSize, KIND_LABEL, paperLine, type LibraryPaper } from '@/library/api';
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

const BUTTON_LABEL: Record<RowState['kind'], string> = {
  download: 'Download',
  locked: 'Premium paper: see Premium',
  read: 'Read',
  update: 'Download the newer copy',
  expired: 'Premium has ended',
  downloading: 'Cancel download',
  waiting: 'Cancel download',
  failed: 'Retry download',
};

function statusLine(state: RowState): { text: string; tone: 'muted' | 'good' | 'warn' } | null {
  switch (state.kind) {
    case 'read':
      return { text: state.local.lastPage ? `On this phone · page ${state.local.lastPage}${state.local.pageCount ? ` of ${state.local.pageCount}` : ''}` : 'On this phone', tone: 'good' };
    case 'update':
      return { text: 'On this phone · a corrected copy is available', tone: 'warn' };
    case 'expired':
      return { text: 'On this phone · opens again with Premium', tone: 'warn' };
    case 'downloading':
      return { text: `Downloading… ${state.pct}%`, tone: 'muted' };
    case 'waiting':
      return { text: state.note ?? 'Waiting to download', tone: 'muted' };
    case 'failed':
      return { text: state.message, tone: 'warn' };
    case 'locked':
      return { text: 'Premium', tone: 'muted' };
    default:
      return null;
  }
}

export function LibraryPaperRow({ paper, state, onPress, onAction, onLongPress }: { paper: LibraryPaper; state: RowState; onPress: () => void; onAction: () => void; onLongPress?: () => void }) {
  const status = statusLine(state);
  const pct = state.kind === 'downloading' ? state.pct : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${paper.title}. ${BUTTON_LABEL[state.kind]}`}
      onPress={onPress}
      onLongPress={onLongPress}
      className="rounded-[20px] bg-surface-container-lowest p-space-md active:translate-y-[3px]"
      style={{ boxShadow: '0 4px 0 0 #e2dfff' }}
    >
      <View className="flex-row items-center gap-3">
        <PaperTile paper={paper} />
        <View className="min-w-0 flex-1">
          <Text variant="body-lg" weight="800" className="text-on-surface" numberOfLines={2}>
            {paper.title}
          </Text>
          <MetaRow items={[paperLine(paper), paper.kind !== 'question_paper' ? KIND_LABEL[paper.kind] : null, paper.pages ? `${paper.pages} pages` : null, formatSize(paper.bytes)]} />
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
        <StateButton state={state} onPress={onAction} label={BUTTON_LABEL[state.kind]} />
      </View>
      {pct !== null ? (
        <View className="mt-3 h-2 overflow-hidden rounded-full bg-surface-container" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
          <View className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(3, pct)}%` }} />
        </View>
      ) : null}
    </Pressable>
  );
}

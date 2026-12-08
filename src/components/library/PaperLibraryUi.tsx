import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';

import { getSubject } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { artForSubjectName } from '@/components/hnd/HndUi';
import { Bar, Col, Ico, KCard, Ms, Row, T, kp } from '@/components/kit';
import { useT, type StringKey, type Translate } from '@/i18n';
import { formatSize, KIND_KEY, paperLine, type LibraryPaper } from '@/library/api';
import type { RowState } from '@/library/state';

/**
 * Pieces of the past-paper library screens (board "Past Papers"): a row for each paper with its subject, what it is, and the
 * one button that downloads it, opens it or retries.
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
  // The subject's picture when it has one; a marking scheme or report keeps its own tile so the kind still shows.
  const art = scheme ? undefined : (paper.subjectId ? subjectArt(paper.subjectId) : undefined) ?? artForSubjectName(paper.subject);
  if (art) return <Image source={art} contentFit="contain" style={{ width: 48, height: 48 }} accessibilityIgnoresInvertColors />;
  return <Ico tone={scheme ? 'gold' : 'blue'} icon={icon} iconFill={false} />;
}

/** The round control at the end of a row: download, lock, read, update, cancel or retry. */
function StateButton({ state, onPress, label }: { state: RowState; onPress: () => void; label: string }) {
  const p = kp();
  const look: Record<RowState['kind'], { icon: string; bg: string; fg: string }> = {
    download: { icon: 'download', bg: p.tint, fg: p.primary },
    locked: { icon: 'lock', bg: p.goldBg, fg: p.goldInk },
    read: { icon: 'download_done', bg: p.mintBg, fg: p.mintInk },
    update: { icon: 'sync', bg: p.tint, fg: p.primary },
    expired: { icon: 'lock_clock', bg: p.track, fg: p.sub },
    downloading: { icon: 'close', bg: p.track, fg: p.text },
    waiting: { icon: 'schedule', bg: p.track, fg: p.sub },
    failed: { icon: 'refresh', bg: p.roseBg, fg: p.roseInk },
  };
  const l = look[state.kind];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ico size="sm" round bg={l.bg} fg={l.fg} icon={state.kind === 'downloading' ? undefined : l.icon} iconFill={state.kind === 'read'}>
        {state.kind === 'downloading' ? <ActivityIndicator size="small" color={p.primary} /> : null}
      </Ico>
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
  const p = kp();
  const status = statusLine(state, t);
  const button = t(BUTTON_LABEL[state.kind]);
  const pct = state.kind === 'downloading' ? state.pct : null;
  return (
    <KCard onPress={onPress} onLongPress={onLongPress} accessibilityLabel={`${paper.title}. ${button}`} style={{ gap: 10 }}>
      {badge}
      <Row gap={12}>
        <PaperTile paper={paper} />
        <Col f1>
          <T w="800" numberOfLines={2}>
            {paper.title}
          </T>
          <T k="sm" color={p.sub}>
            {[paperLine(paper, t), paper.kind !== 'question_paper' ? t(KIND_KEY[paper.kind]) : null, paper.pages ? (paper.pages === 1 ? t('library.pageOne') : t('library.pages', { n: paper.pages })) : null, formatSize(paper.bytes)].filter(Boolean).join(' · ')}
          </T>
          {status ? (
            <Row gap={4} style={{ marginTop: 2 }}>
              {state.kind === 'locked' ? <Ms name="workspace_premium" size={14} color={p.goldInk} /> : null}
              {state.kind === 'read' ? <Ms name="offline_pin" size={14} color={p.mintInk} /> : null}
              <T k="tag" numberOfLines={2} color={status.tone === 'good' ? p.mintInk : status.tone === 'warn' ? p.roseInk : p.sub} style={{ flexShrink: 1 }}>
                {status.text}
              </T>
            </Row>
          ) : null}
        </Col>
        <StateButton state={state} onPress={onAction} label={button} />
      </Row>
      {pct !== null ? <Bar thin value={pct} accessibilityLabel={`${pct}%`} /> : null}
    </KCard>
  );
}

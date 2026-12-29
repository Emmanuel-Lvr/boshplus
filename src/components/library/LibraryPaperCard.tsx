import { Image } from 'expo-image';
import { View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { Bar, Btn, Col, Ico, IconBtn, KCard, KPill, Row, T, kp, type Tone } from '@/components/kit';
import { examLabel } from '@/data/library';
import { getPaperSubject, type PastPaper } from '@/data/past-questions';
import { useT } from '@/i18n';
import { formatBytes } from '@/lib/pdf';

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
  /** The look of the Exam Centre's lilac pages: no outline, a violet button (canvas "BoshPlus Exams redesign"). */
  lilac?: boolean;
}

const TONES: Tone[] = ['blue', 'violet', 'pink', 'orange', 'teal', 'lime'];
/** A steady tone for a subject, so it keeps its colour wherever it shows. */
export const toneFor = (id: string): Tone => TONES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];

/** One paper in the exam library (board "Papers"): subject icon, name, size, status pills, progress, and the Practice / PDF actions. */
export function LibraryPaperCard({ paper, progress, best, saved, paperLocked, pdf, downloadPct, downloadBytes, onPractice, onToggleSaved, onPdf, onMore, lilac }: LibraryPaperCardProps) {
  const t = useT();
  const p = kp();
  const subject = getPaperSubject(paper);
  const started = progress > 0;
  const bestPct = best ? Math.round((best.correct / Math.max(1, best.total)) * 100) : null;

  return (
    <KCard borderColor={lilac ? 'transparent' : undefined} style={{ gap: 10 }}>
      <Row gap={10}>
        {(paper.subjectId ? subjectArt(paper.subjectId) : undefined) ? <Image source={subjectArt(paper.subjectId!)} contentFit="contain" style={{ width: 44, height: 44 }} accessible={false} /> : <Ico tone={toneFor(paper.subjectId)} icon={subject.icon ?? 'description'} iconFill={false} />}
        <Col f1>
          <T w="800" numberOfLines={2}>
            {paper.subject} · {paper.label}
          </T>
          <T k="sm" color={p.sub}>
            {t('ec.paperStats', { n: paper.questions.length, m: paper.durationMin })}
          </T>
        </Col>
        {pdf === 'downloaded' ? <IconBtn icon="more_vert" label={t('papers.moreOptions')} onPress={onMore} /> : null}
        <IconBtn icon={saved ? 'bookmark_added' : 'bookmark'} label={saved ? t('papers.unsave') : t('papers.save')} onPress={onToggleSaved} color={saved ? p.primary : p.sub} fill={saved} />
      </Row>

      <Row gap={6} wrap>
        <KPill label={examLabel(paper)} />
        <KPill label={paper.ai ? t('papers.aiWritten') : String(paper.year)} tone={paper.ai ? 'violet' : undefined} icon={paper.ai ? 'auto_awesome' : undefined} />
        {bestPct !== null ? <KPill tone="mint" label={t('ec.best', { pct: bestPct })} /> : null}
        {paperLocked ? <KPill tone="gold" icon="workspace_premium" label="PREMIUM" /> : null}
        {pdf === 'downloaded' ? <KPill tone="blue" icon="check_circle" label={t('papers.downloaded', { size: downloadBytes ? ` (${formatBytes(downloadBytes)})` : '' })} /> : null}
      </Row>

      {pdf === 'downloading' ? (
        <Col gap={6}>
          <Row between>
            <T k="tag" color={p.violetInk}>
              {t('papers.downloading')}
            </T>
            <T k="tag" color={p.violetInk}>
              {downloadPct}%
            </T>
          </Row>
          <Bar tone="violet" thin value={downloadPct} />
        </Col>
      ) : started ? (
        <Col gap={6}>
          <Row between>
            <T k="tag" color={p.sub}>
              {t('papers.progress')}
            </T>
            <T k="tag" color={p.primary}>
              {t('papers.completed', { n: progress })}
            </T>
          </Row>
          <Bar thin value={progress} />
        </Col>
      ) : bestPct !== null ? (
        <Col gap={6}>
          <Row between>
            <T k="tag" color={p.sub}>
              {t('papers.bestScore')}
            </T>
            <T k="tag" color={p.mintInk}>
              {bestPct}%
            </T>
          </Row>
          <Bar tone="mint" thin value={bestPct} />
        </Col>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Btn sm tone={lilac ? 'violet' : 'primary'} label={started ? t('papers.continue') : best ? t('papers.retry') : t('papers.practice')} icon="play_arrow" onPress={onPractice} />
        </View>
        <View style={{ flex: 1 }}>
          {pdf === 'locked' ? (
            <Btn sm tone="gold" label="PDF" icon="lock" trailingIcon="workspace_premium" onPress={onPdf} />
          ) : pdf === 'ready' ? (
            <Btn sm tone={lilac ? 'lilac' : 'soft'} label={t('papers.downloadPdf')} icon="download" onPress={onPdf} />
          ) : pdf === 'downloading' ? (
            <Btn sm tone="violet" label={`${downloadPct}%`} icon="downloading" onPress={() => undefined} />
          ) : (
            <Btn sm tone={lilac ? 'lilac' : 'soft'} label={t('papers.openPdf')} icon="description" onPress={onPdf} />
          )}
        </View>
      </View>
    </KCard>
  );
}

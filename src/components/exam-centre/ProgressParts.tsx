import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { getSubject } from '@/academic';
import { Btn, Col, Ico, K, KCard, KPill, List, Note, Ring, Row, RowI, T, kp, type Tone } from '@/components/kit';
import { band, MIN_SESSIONS, type Evidence, type Readiness } from '@/exam-centre/readiness';
import { useT } from '@/i18n';

/** Progress pieces of the Exam Centre (boards "Exam Centre" and "Exam Progress"): readiness, the week, scores and recent exams. */

const BAND_COLOR = { strong: K.mint, getting: K.blue, weak: K.orange } as const;
const BAND_TONE = { strong: 'mint', getting: 'gold', weak: 'rose' } as const;
const SUBJECT_TONES: Tone[] = ['blue', 'violet', 'pink', 'orange', 'teal', 'lime'];

/** Home's summary: the average readiness of the subjects that have one, and how long is left. */
export function ReadinessSummary({ score, daysLine, strongest, onOpen }: { score: number | null; daysLine: string | null; strongest: string | null; onOpen: () => void }) {
  const t = useT();
  const label = score === null ? t('progress.readinessNone') : t('ec.readinessA11y', { n: score, days: daysLine ?? '' }).replace('  ', ' ');
  return (
    <KCard onPress={onOpen} accessibilityLabel={label}>
      <Row gap={14}>
        <Ring size="md" value={score ?? 0} color={score === null ? K.blue : BAND_COLOR[band(score)]}>
          <T k="num">{score === null ? '–' : `${score}%`}</T>
          <T k="tag" color={kp().sub}>
            {t('ec.ready')}
          </T>
        </Ring>
        <Col gap={4} f1>
          <T k="tag" color={kp().primary}>
            {t('ec.yourReadiness')}
          </T>
          <T k="h3">{daysLine ?? (score === null ? t('progress.readinessNone') : t('progress.readinessGuide'))}</T>
          <T k="sm" color={kp().sub}>
            {score === null ? t('progress.readinessNoneBody', { n: MIN_SESSIONS }) : strongest ? t('ec.strongest', { subject: strongest }) : t('progress.readinessGuide')}
          </T>
        </Col>
      </Row>
    </KCard>
  );
}

/** The last seven days of questions answered. */
export function WeekChart({ days }: { days: { day: string; questions: number }[] }) {
  const t = useT();
  const p = kp();
  const max = Math.max(10, ...days.map((d) => d.questions));
  const total = days.reduce((n, d) => n + d.questions, 0);
  const best = days.reduce((a, d) => (d.questions > a.questions ? d : a), days[0]);
  const at = (d: { day: string }) => new Date(`${d.day}T12:00:00`);
  return (
    <KCard flat style={{ gap: 12, borderWidth: 1.5 }}>
      <T k="h3" accessibilityRole="header">
        {t('progress.thisWeek')}
      </T>
      <View accessible accessibilityRole="image" accessibilityLabel={t('progress.weekA11y', { list: days.map((d) => d.questions).join(', ') })} style={{ height: 96, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        {days.map((d, i) => {
          const today = i === days.length - 1;
          return (
            <View key={d.day} style={{ flex: 1, gap: 4, alignItems: 'stretch' }}>
              <View style={{ height: d.questions ? Math.max(8, Math.round((d.questions / max) * 72)) : 6, borderRadius: 8, backgroundColor: today ? (d.questions ? K.blue : p.track) : d.questions ? p.tintEdge : p.track }} />
              <T k="tag" center color={today ? p.primary : p.sub}>
                {at(d).toLocaleDateString(undefined, { weekday: 'narrow' })}
              </T>
            </View>
          );
        })}
      </View>
      <T k="sm" color={p.sub}>
        {t('ec.weekTotal', { n: total })}
        {best && best.questions > 0 ? ` ${t('ec.weekBest', { day: at(best).toLocaleDateString(undefined, { weekday: 'long' }) })}` : ''}
      </T>
    </KCard>
  );
}

/** One subject: a small ring with its score, the exams behind it, and where it stands. */
export function ReadinessCard({ r, index, onTakeExam }: { r: Readiness; index: number; onTakeExam: () => void }) {
  const t = useT();
  const p = kp();
  const tone = SUBJECT_TONES[index % SUBJECT_TONES.length];
  if (r.score === null) {
    const left = Math.max(1, MIN_SESSIONS - r.sessions);
    return (
      <KCard lock onPress={onTakeExam} accessibilityLabel={`${r.name}. ${t('progress.takeExam')}`}>
        <Row gap={12}>
          <Ico tone="grey" icon={getSubject(r.subjectId)?.icon ?? 'target'} iconFill={false} />
          <Col f1>
            <T w="800" numberOfLines={2}>
              {r.name}
            </T>
            <T k="sm" color={p.sub}>
              {r.sessions === 0 ? t('progress.noneYet') : left === 1 ? t('progress.oneMore') : t('progress.moreNeeded', { n: left })}
            </T>
          </Col>
          <KPill label={t('progress.notEnough')} />
        </Row>
      </KCard>
    );
  }
  const b = band(r.score);
  const line = [r.sessions === 1 ? t('ec.examsOne') : t('progress.sittings', { n: r.sessions }), r.trend ? t(`progress.trend.${r.trend}`) : null, r.weakest ? t('progress.weakest', { topic: r.weakest.topic }) : null].filter(Boolean).join(' · ');
  return (
    <KCard onPress={onTakeExam} accessibilityLabel={`${r.name}. ${t('progress.readinessA11y', { n: r.score })}. ${line}`}>
      <Row gap={12}>
        <Ring size="sm" value={r.score} color={tintInk(tone)}>
          <T k="lbl">{r.score}</T>
        </Ring>
        <Col gap={2} f1>
          <T w="800" numberOfLines={2}>
            {r.name}
          </T>
          <T k="sm" color={p.sub}>
            {line}
          </T>
        </Col>
        <KPill tone={BAND_TONE[b]} label={t(`ec.band.${b}`)} />
      </Row>
    </KCard>
  );
}

const TONE_INK: Record<string, string> = { blue: K.blue, violet: K.violet, pink: '#EC4899', orange: K.orange, teal: '#14B8A6', lime: '#84CC16' };
const tintInk = (tone: Tone) => TONE_INK[tone] ?? K.blue;

const pctOf = (e: Evidence) => Math.round((e.right / Math.max(1, e.total)) * 100);
const nameOf = (e: Evidence) => (e.label ?? '').split(' · ')[0];

/** The last exams as bars, oldest to newest. */
export function ScoresChart({ exams }: { exams: Evidence[] }) {
  const t = useT();
  const p = kp();
  const shown = exams.slice(0, 6).reverse();
  if (shown.length < 2) return null;
  const change = pctOf(shown[shown.length - 1]) - pctOf(shown[0]);
  return (
    <KCard flat style={{ gap: 12, borderWidth: 1.5 }}>
      <Row between>
        <T k="h3" accessibilityRole="header">
          {t('ec.yourScores')}
        </T>
        {change !== 0 ? (
          <T k="tag" color={change > 0 ? p.mintInk : p.roseInk}>
            {t(change > 0 ? 'ec.up' : 'ec.down', { n: Math.abs(change) })}
          </T>
        ) : null}
      </Row>
      <View accessible accessibilityRole="image" accessibilityLabel={t('progress.overTimeA11y', { list: shown.map((e) => `${pctOf(e)}%`).join(', ') })} style={{ height: 120, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        {shown.map((e, i) => (
          <View key={e.clientId ?? i} style={{ flex: 1, gap: 4, alignItems: 'stretch' }}>
            <T k="lbl" center>
              {pctOf(e)}%
            </T>
            <View style={{ height: Math.max(8, Math.round((pctOf(e) / 100) * 70)), borderRadius: 10, backgroundColor: i === shown.length - 1 ? K.blue : p.tintEdge }} />
            <T k="tag" center color={p.sub} numberOfLines={1}>
              {nameOf(e).slice(0, 6)}
            </T>
          </View>
        ))}
      </View>
    </KCard>
  );
}

/** The exams handed in, newest first, each opening its results. */
export function RecentExams({ exams, now, onSitAnother }: { exams: Evidence[]; now: number; onSitAnother: () => void }) {
  const t = useT();
  const router = useRouter();
  if (!exams.length) return null;
  const when = (at: number) => {
    const days = Math.floor((now - at) / 86_400_000);
    return days <= 0 ? t('progress.today') : days === 1 ? t('progress.yesterday') : t('progress.daysAgo', { n: days });
  };
  return (
    <Col gap={10}>
      <T k="h3" accessibilityRole="header">
        {t('ec.recent')}
      </T>
      <List>
        {exams.slice(0, 5).map((e, i, all) => {
          const pct = pctOf(e);
          return (
            <RowI key={e.clientId} last={i === all.length - 1} onPress={() => e.clientId && router.push({ pathname: '/exam-results', params: { attempt: e.clientId } })} accessibilityLabel={`${e.label}. ${pct}%`}>
              <Ico size="sm" tone={SUBJECT_TONES[i % SUBJECT_TONES.length]} icon={getSubject(e.subjectId)?.icon ?? 'target'} iconFill={false} />
              <Col f1>
                <T w="800" numberOfLines={1}>
                  {e.label}
                </T>
                <T k="sm" color={kp().sub}>
                  {t('ec.marks', { right: e.right, total: e.total, when: when(e.at) })}
                </T>
              </Col>
              <KPill tone={BAND_TONE[band(pct)]} label={`${pct}%`} />
            </RowI>
          );
        })}
      </List>
      <Btn tone="soft" label={t('ec.sitAnother')} trailingIcon="arrow_forward" onPress={onSitAnother} />
    </Col>
  );
}

/** The honest note under the readiness list. */
export function GuideNote() {
  const t = useT();
  return <Note icon="info">{t('progress.guideNote')}</Note>;
}

import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { StateCard } from '@/components/hnd/HndUi';
import { Bar, Btn, Col, Foot, Hdr, Hero, Ico, K, KCard, KPill, LinkBtn, Ms, Note, Ring, Rise, Row, Sect, Seg, T, kp } from '@/components/kit';
import { GameIcon, gamePicture } from '@/components/ui/GameIcon';
import { Screen } from '@/components/layout/Screen';
import { ExamMarkedMoment, type ExamRow } from '@/components/moments/PracticeMoments';
import { getPaper } from '@/data/past-questions';
import { resultSound } from '@/data/quiz-progress';
import { explainMistakePrompt } from '@/data/tutor-handoff';
import { rewardAttempt } from '@/exams/rewards';
import { examXp, percent } from '@/exams/rules';
import { useExams } from '@/exams/store';
import { syncAttempt } from '@/exams/sync';
import { useT } from '@/i18n';
import { playSound } from '@/lib/sounds';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useAcademicProfile } from '@/store/academic';
import { useOnceMoment } from '@/store/appMoments';
import { useSettingsStore } from '@/store/settings';

/**
 * A handed-in exam's result: the score, right / wrong / blank, the time used, topics where the paper names them, XP, and every
 * question with the right answer and the working. Shown at once from the phone's own marking; the server marks the same
 * answers and its result replaces it ("Not confirmed yet" until then).
 */

const TROPHY_PCT = 70;
const OOPS_PCT = 40;

export default function ExamResultsScreen() {
  const t = useT();
  const router = useRouter();
  const { attempt: clientId } = useLocalSearchParams<{ attempt?: string }>();
  const path = useAcademicProfile().path;
  const attempt = useExams((s) => (clientId ? s.attempts[clientId] : undefined));
  const paper = getPaper(path, attempt?.paperRef);
  const [mistakesOnly, setMistakesOnly] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  // The red pen marks the paper once, the first time this result is shown (canvas "BoshPlus more app moments", board 1).
  const [marking, doneMarking] = useOnceMoment(clientId && useExams.getState().attempts[clientId]?.result ? `exam:${clientId}` : null);
  const home = () => router.navigate('/past-questions');

  // XP, the best score and the mistake bank, once; then the server's result, asked for until it arrives.
  useEffect(() => {
    if (!clientId || !paper) return;
    rewardAttempt(clientId, paper);
    void syncAttempt(clientId);
    const timer = setInterval(() => {
      const a = useExams.getState().attempts[clientId];
      if (!a || a.confirmed || a.localOnly) clearInterval(timer);
      else void syncAttempt(clientId);
    }, 10_000);
    return () => clearInterval(timer);
  }, [clientId, paper]);

  // The result arrives with a sound that says how it went (all right, a pass, or a kind "try again"), once.
  const score = attempt?.result?.score;
  const max = attempt?.result?.max;
  const sounded = useRef(false);
  useEffect(() => {
    if (sounded.current || score === undefined || max === undefined) return;
    sounded.current = true;
    playSound(resultSound(score, max));
  }, [score, max]);

  const p = kp();
  const language = useSettingsStore((st) => st.language);
  if (!attempt || !paper || !attempt.result) {
    return (
      <Screen tabBar={false}>
        <Hdr inset={false} title={t('exams.resultsTitle')} onBack={home} />
        <View style={{ paddingHorizontal: 16 }}>
          <StateCard image={images.thinking} title={t('exams.resultGone')} action={t('exams.backToExams')} onAction={home} />
        </View>
      </Screen>
    );
  }

  const r = attempt.result;
  const pct = percent(r);
  const minutes = Math.max(1, Math.round(((attempt.handedInAt ?? attempt.startedAt) - attempt.startedAt) / 60000));
  const status = attempt.confirmed ? null : attempt.localOnly ? t('exams.phoneOnly') : t('exams.notConfirmed');
  const toFix = r.answers.filter((m) => !m.right).length;
  const shown = r.answers.filter((m) => !mistakesOnly || !m.right);

  // Each past-paper question is worth one mark (as markLocal counts them).
  const rows: ExamRow[] = r.answers.slice(0, 4).map((m) => ({ right: m.right, got: m.right ? 1 : 0, max: 1 }));
  const verdict = pct >= TROPHY_PCT ? t('mo.examVerdict.great') : pct >= OOPS_PCT ? t('mo.examVerdict.good') : t('mo.examVerdict.keep');

  return (
    <>
    <Screen
      tabBar={false}
      bottomPad={24}
      footer={
        toFix > 0 ? (
          <Foot>
            <Btn tone="gold" label={t('xr.fixThese', { n: toFix })} onPress={() => router.push('/mistakes')} />
          </Foot>
        ) : undefined
      }
    >
      <Hdr inset={false} title={t('exams.resultsTitle')} onBack={home} backLabel={t('exams.backToExams')} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Rise>
          <Hero style={{ gap: 12 }}>
            <Row gap={14}>
              <Ring size="md" value={pct} color={K.gold} track="rgba(255,255,255,0.18)" hole={p.hero} accessibilityLabel={`${pct}%`}>
                <T k="h3" color="#ffffff" accessibilityRole="header">{`${pct}%`}</T>
              </Ring>
              <Col gap={4} f1>
                <T k="tag" color={K.gold} numberOfLines={2}>
                  {paper.subject} · {paper.label}
                </T>
                <T k="h2" color="#ffffff">
                  {t('exams.marksOf', { n: r.score, total: r.max })}
                </T>
                <Row gap={6} wrap>
                  <KPill xp icon="bolt" label={t('exams.xpEarned', { n: examXp(r) })} />
                  <KPill bg="rgba(255,255,255,0.16)" fg="#ffffff" label={t('xr.minUsed', { n: minutes })} />
                  {attempt.by === 'time' ? <KPill fill="gold" label={t('exams.timeUp')} /> : null}
                </Row>
              </Col>
              <Image source={pct >= TROPHY_PCT ? images.trophy : pct < OOPS_PCT ? images.oops : images.celebrate} contentFit="contain" style={{ width: 56, height: 56 }} accessibilityLabel={pct >= TROPHY_PCT ? t('exams.ollieTrophy') : t('exams.ollieCheer')} />
            </Row>
            <Row gap={8} wrap>
              <SourceBadge source="ai" />
              {status ? <KPill bg="rgba(255,255,255,0.16)" fg="#ffffff" icon={attempt.localOnly ? 'smartphone' : 'cloud_sync'} label={status} /> : null}
            </Row>
          </Hero>
        </Rise>

        <Row gap={8}>
          <Stat icon="check_circle" fill tone="mint" value={String(r.right)} label={t('exams.right')} />
          <Stat icon="cancel" fill tone="rose" value={String(r.wrong)} label={t('exams.wrong')} />
          <Stat icon="do_not_disturb_on" tone="grey" value={String(r.blank)} label={t('exams.blank')} />
          <Stat icon="schedule" fill tone="blue" value={t('exams.minutes', { n: minutes })} label={t('exams.timeUsed')} />
        </Row>

        <Row gap={8}>
          <View style={{ flex: 1 }}>
            <Btn sm tone="soft" label={t('exams.tryAgain')} onPress={() => router.replace({ pathname: '/exam', params: { paper: paper.id } })} />
          </View>
          <View style={{ flex: 1 }}>
            <Btn sm tone="ghost" label={t('exams.backToExams')} onPress={home} />
          </View>
        </Row>

        {r.topics.length ? (
          <KCard style={{ gap: 12 }}>
            <T k="h3" accessibilityRole="header">
              {t('exams.byTopic')}
            </T>
            {r.topics.map((topic) => {
              const share = Math.round((topic.right / Math.max(1, topic.total)) * 100);
              return (
                <Col key={topic.topic} gap={6}>
                  <Row between gap={8}>
                    <T w="700" style={{ flex: 1 }}>
                      {topic.topic}
                    </T>
                    <T k="lbl" color={share >= 70 ? p.mintInk : share >= 50 ? p.goldInk : p.roseInk}>
                      {`${topic.right}/${topic.total}`}
                    </T>
                  </Row>
                  <Bar tone={share >= 70 ? 'mint' : share >= 50 ? 'gold' : 'rose'} value={share} accessibilityLabel={`${topic.right}/${topic.total}`} />
                </Col>
              );
            })}
          </KCard>
        ) : null}

        <Sect title={t('xr.goThrough')} right={toFix > 0 ? <T k="tag" color={p.sub}>{t('xr.toFix', { n: toFix })}</T> : undefined} />
        <Seg accessibilityLabel={t('exams.review')} value={mistakesOnly ? 'bad' : 'all'} onChange={(v) => setMistakesOnly(v === 'bad')} items={[{ key: 'all', label: t('xr.all', { n: r.answers.length }) }, { key: 'bad', label: t('exams.mistakesOnly') }]} />

        {shown.length === 0 ? (
          <T k="b" color={p.sub}>
            {t('exams.noMistakes')}
          </T>
        ) : null}
        {shown.map((m, i) => {
          const q = paper.questions[m.idx];
          if (!q) return null;
          const blank = m.choice === null;
          return (
            <Rise key={m.idx} delay={Math.min(i, 5) * 40}>
              <KCard style={{ gap: 10 }}>
                <Row gap={8}>
                  <Ico size="sm" round tone={m.right ? 'mint' : blank ? 'grey' : 'rose'}>
                    <T k="lbl" color={m.right ? p.mintInk : blank ? p.sub : p.roseInk}>
                      {m.idx + 1}
                    </T>
                  </Ico>
                  <T k="tag" color={p.sub} numberOfLines={1} style={{ flex: 1 }}>
                    {q.topic ?? paper.subject}
                  </T>
                  <KPill tone={m.right ? 'mint' : blank ? 'grey' : 'rose'} icon={m.right ? 'check' : blank ? undefined : 'close'} label={m.right ? t('xr.right') : blank ? t('xr.blank') : t('xr.wrong')} />
                </Row>
                <T w="800">{q.prompt}</T>
                {!blank && !m.right ? (
                  <Row gap={8} top>
                    <Ms name="cancel" size={18} color={p.roseInk} fill />
                    <T k="sm" w="700" color={p.roseInk} style={{ flex: 1 }}>
                      {t('exams.yourAnswer', { a: q.options[m.choice as number] ?? '' })}
                    </T>
                  </Row>
                ) : null}
                {blank ? (
                  <T k="sm" color={p.sub}>
                    {t('exams.notAnswered')}
                  </T>
                ) : null}
                {!m.right ? (
                  <Row gap={8} top>
                    <Ms name="check_circle" size={18} color={p.mintInk} fill />
                    <T k="sm" w="800" color={p.mintInk} style={{ flex: 1 }}>
                      {t('exams.rightAnswer', { a: q.options[m.correct] ?? '' })}
                    </T>
                  </Row>
                ) : null}
                <Note icon="lightbulb" iconColor={p.violetInk} style={{ backgroundColor: p.violetBg }}>
                  <T k="sm" color={p.violetInk}>
                    <T k="sm" w="900" color={p.violetInk}>
                      {t('xr.working')}{' '}
                    </T>
                    {q.explanation.map((x) => x.text).join('')}
                  </T>
                </Note>
                <Row between>
                  <LinkBtn icon="auto_awesome" label={t('xr.askOllie')} onPress={() => openTutorWith(explainMistakePrompt({ ...q, xp: 0 }, m.choice ?? undefined, language))} />
                  <LinkBtn
                    icon="flag"
                    color={p.sub}
                    label={t('paperReport.titleQuestion')}
                    onPress={() => setReport({ source: 'ai', ref: `${paper.id}#${q.id}`.slice(0, 200), title: `${paper.subject} · ${paper.label} · ${t('exams.questionN', { n: m.idx + 1 })}`, what: 'question' })}
                  />
                </Row>
              </KCard>
            </Rise>
          );
        })}
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
    {marking ? <ExamMarkedMoment paper={`${paper.subject} · ${paper.label}`} rows={rows} more={Math.max(0, r.answers.length - rows.length)} score={r.score} max={r.max} pct={pct} verdict={verdict} onDone={doneMarking} /> : null}
    </>
  );
}

function Stat({ icon, fill, tone, value, label }: { icon: string; fill?: boolean; tone: 'mint' | 'rose' | 'grey' | 'blue'; value: string; label: string }) {
  const p = kp();
  const ink = tone === 'mint' ? p.mintInk : tone === 'rose' ? p.roseInk : tone === 'blue' ? p.primary : p.sub;
  const bg = tone === 'mint' ? p.mintBg : tone === 'rose' ? p.roseBg : tone === 'blue' ? p.tint : p.track;
  return (
    <View style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, backgroundColor: bg }}>
      {gamePicture(icon) ? <GameIcon name={icon} size={22} /> : <Ms name={icon} size={20} color={ink} fill={fill} />}
      <T k="num" color={ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" center color={ink} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

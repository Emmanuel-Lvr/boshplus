import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import Svg from 'react-native-svg';

import { images } from '@/assets';
import { SoftFoot, SoftState, Tag, softPage } from '@/components/exam-centre/ExamParts';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { Bar, Btn, Col, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { ExamMarkedMoment, type ExamRow } from '@/components/moments/PracticeMoments';
import { DrawStroke } from '@/components/onboarding/introMotion';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { PopIn } from '@/components/ui/motion';
import { getPaper } from '@/data/past-questions';
import { resultSound } from '@/data/quiz-progress';
import { resultLine } from '@/exam-centre/result';
import { usePaperMistakes } from '@/exam-centre/usePaperMistakes';
import { rewardAttempt } from '@/exams/rewards';
import { examXp, percent } from '@/exams/rules';
import { useExams } from '@/exams/store';
import { syncAttempt } from '@/exams/sync';
import { useT } from '@/i18n';
import { playSound } from '@/lib/sounds';
import { useAcademicProfile } from '@/store/academic';
import { useOnceMoment } from '@/store/appMoments';
import { useUserStore } from '@/store/user';
import { isDark } from '@/theme';

/**
 * A handed-in exam as a marked paper: the score ringed in red, one honest line about it, right / wrong / empty, the time used
 * and the topics where the paper names them. The questions are on the next page (exam-answers). Shown at once from the phone's
 * own marking; the server marks the same answers and its result replaces it ("Not confirmed yet" until then).
 */

const TROPHY_PCT = 70;
const OOPS_PCT = 40;
/** The red ring round the score, as if drawn by hand, and how long the line is. */
const RING = 'M30 20C62 2 120 4 138 30c14 24-14 50-62 54C34 87 6 70 8 46 10 26 36 10 84 9';
const RING_LENGTH = 440;

export default function ExamResultsScreen() {
  const t = useT();
  const router = useRouter();
  const { attempt: clientId } = useLocalSearchParams<{ attempt?: string }>();
  const path = useAcademicProfile().path;
  const attempts = useExams((s) => s.attempts);
  const attempt = clientId ? attempts[clientId] : undefined;
  const paper = getPaper(path, attempt?.paperRef);
  const name = useUserStore((st) => st.name).trim().split(/\s+/)[0] ?? '';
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

  // The exams handed in before this one in the same subject, for "your best score so far".
  const earlier = useMemo(() => {
    if (!attempt || !paper) return [];
    const at = attempt.handedInAt ?? attempt.startedAt;
    return Object.values(attempts).flatMap((a) => (a.clientId !== attempt.clientId && a.result && (a.handedInAt ?? a.startedAt) < at && getPaper(path, a.paperRef)?.subject === paper.subject ? [percent(a.result)] : []));
  }, [attempts, attempt, paper, path]);
  const toFix = usePaperMistakes(paper, attempt?.result ?? null);

  const p = kp();
  const s = soft();
  if (!attempt || !paper || !attempt.result) {
    return (
      <Screen tabBar={false} background={s.page}>
        <TitleRow title={t('xn.marked')} onBack={home} icon="close" label={t('exams.backToExams')} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={images.paperProblem} title={t('exams.resultGone')}>
            <Btn tone="violet" label={t('exams.backToExams')} onPress={home} />
          </SoftState>
        </View>
      </Screen>
    );
  }

  const r = attempt.result;
  const pct = percent(r);
  const minutes = Math.max(1, Math.round(((attempt.handedInAt ?? attempt.startedAt) - attempt.startedAt) / 60000));
  const status = attempt.confirmed ? null : attempt.localOnly ? t('exams.phoneOnly') : t('exams.notConfirmed');
  const missed = r.wrong + r.blank;
  const level = pct >= TROPHY_PCT ? 'great' : pct >= OOPS_PCT ? 'good' : 'keep';
  const verdict = t(`mo.examVerdict.${level}`);
  const line = resultLine({ pct, missed, earlier, topics: r.topics });
  const sub = line.kind === 'topic' ? t('xn.line.topic', { topic: line.topic }) : line.kind === 'best' ? t('xn.line.best', { subject: paper.subject }) : t(`xn.line.${line.kind}`);
  const answers = () => router.push({ pathname: '/exam-answers', params: { attempt: attempt.clientId } });
  const again = () => router.replace({ pathname: '/exam', params: { paper: paper.id } });

  // Each past-paper question is worth one mark (as markLocal counts them).
  const rows: ExamRow[] = r.answers.slice(0, 4).map((m) => ({ right: m.right, got: m.right ? 1 : 0, max: 1 }));

  return (
    <>
      <Screen
        tabBar={false}
        bottomPad={24}
        {...softPage()}
        footer={
          <SoftFoot style={{ gap: 12 }}>
            {toFix.count > 0 ? (
              <>
                <Btn tone="gold" label={toFix.count === 1 ? t('xn.fixOne') : t('xr.fixThese', { n: toFix.count })} trailingIcon="arrow_forward" onPress={() => router.push(toFix.href)} />
                <Row gap={10}>
                  <Btn flex sm tone="lilac" label={t('xn.seeAnswers')} onPress={answers} />
                  <Btn flex sm tone="lilac" label={t('xn.sitAgain')} onPress={again} />
                </Row>
              </>
            ) : (
              <>
                <Btn tone="gold" label={t('xn.seeAnswers')} trailingIcon="arrow_forward" onPress={answers} />
                <Btn sm tone="lilac" label={t('xn.sitAgain')} onPress={again} />
              </>
            )}
          </SoftFoot>
        }
      >
        <TitleRow title={t('xn.marked')} onBack={home} icon="close" label={t('exams.backToExams')} />
        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          <Rise>
            <SoftCard
              big
              head={
                <Row gap={10} style={{ paddingVertical: 11, paddingHorizontal: 16 }}>
                  <T lh={20} w="900" color="#ffffff" style={{ flex: 1 }}>
                    {`${paper.subject} · ${paper.label}`}
                  </T>
                  <T size={14} lh={19} w="700" color="#ffffff">
                    {t(attempt.mode === 'exam' ? 'exams.modeExam' : 'exams.modeLearning')}
                  </T>
                </Row>
              }
            >
              <Row gap={6} style={{ paddingTop: 14, paddingLeft: 16, paddingRight: 10, paddingBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <View accessible accessibilityLabel={t('exams.marksOf', { n: r.score, total: r.max })} style={{ width: 150, height: 92, alignItems: 'center', justifyContent: 'center' }}>
                    {/* Drawn again once the marking animation has gone, so it is seen. */}
                    <Svg key={String(marking)} width={150} height={92} viewBox="0 0 150 92" style={{ position: 'absolute', left: 0, top: 0 }}>
                      <DrawStroke d={RING} length={RING_LENGTH} color="#e11d48" width={4} delay={350} duration={700} />
                    </Svg>
                    <T size={r.max > 99 ? 32 : 40} lh={48} w="900" color={isDark() ? p.roseInk : '#c2183f'} maxFontSizeMultiplier={1} style={{ transform: [{ rotate: '-4deg' }] }}>
                      {r.score}
                      <T size={22} lh={48} w="900" color={isDark() ? p.roseInk : '#c2183f'} maxFontSizeMultiplier={1}>{`/${r.max}`}</T>
                    </T>
                  </View>
                </View>
                <PopIn delay={200}>
                  <Image source={level === 'great' ? images.trophy : level === 'good' ? images.celebrate : images.keepGoing} contentFit="contain" style={{ width: 104, height: 104 }} accessibilityLabel={level === 'great' ? t('exams.ollieTrophy') : t('exams.ollieCheer')} accessibilityIgnoresInvertColors />
                </PopIn>
              </Row>
              <Col style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
                <T size={25} lh={31} w="900" accessibilityRole="header">
                  {name ? t(`xn.verdict.${level}`, { name }) : verdict}
                </T>
                <T lh={21} w="700" color={p.sub} style={{ marginTop: 3, marginBottom: 11 }}>
                  {sub}
                </T>
                <Row gap={8} wrap>
                  <Tag label={`${pct}%`} />
                  <Tag art="ui-xp" tone="gold" label={t('exams.xpEarned', { n: examXp(r) })} />
                  {attempt.by === 'time' ? <Tag tone="rose" label={t('xn.timeRanOut')} accessibilityLabel={t('exams.timeUp')} /> : null}
                </Row>
              </Col>
              {/* The dashed line of a ticket: iOS only draws dashes on a whole box, so the box is cut down to its top edge. */}
              <View style={{ height: 2, overflow: 'hidden' }}>
                <View style={{ height: 10, marginHorizontal: -4, borderWidth: 2, borderStyle: 'dashed', borderColor: s.lip }} />
              </View>
              <View style={{ flexDirection: 'row', paddingVertical: 11, paddingHorizontal: 8 }}>
                <Count art="ui-done" n={r.right} label={t('exams.right')} />
                <Count art="ui-wrong" n={r.wrong} label={t('exams.wrong')} />
                <Count art="ui-blank" n={r.blank} label={t(r.blank === 1 ? 'xn.empty' : 'xn.emptyMany')} />
                <Count art="ui-clock" n={minutes} label={t(minutes === 1 ? 'xn.minute' : 'xn.minutes')} />
              </View>
            </SoftCard>
          </Rise>

          <Row gap={8} wrap>
            <SourceBadge source="ai" />
            {status ? <Tag small tone="amber" label={status} /> : null}
          </Row>

          {r.topics.length ? (
            <Col gap={10}>
              <T size={18} lh={24} w="900" accessibilityRole="header" style={{ marginHorizontal: 2 }}>
                {t('exams.byTopic')}
              </T>
              <SoftCard style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
                {r.topics.map((topic) => {
                  const share = Math.round((topic.right / Math.max(1, topic.total)) * 100);
                  const of = t('xn.nOf', { n: topic.right, total: topic.total });
                  return (
                    <Row key={topic.topic} accessible accessibilityLabel={`${topic.topic}: ${of}`} gap={10} style={{ minHeight: 38, paddingVertical: 4 }}>
                      <T lh={20} w="800" style={{ width: '36%' }}>
                        {topic.topic}
                      </T>
                      <Bar value={share} color={share >= 70 ? '#22c55e' : share >= 50 ? '#FFC93C' : '#ff4d6d'} track={s.track} style={{ flex: 1 }} />
                      <T lh={20} w="900" style={{ minWidth: 52, textAlign: 'right' }}>
                        {of}
                      </T>
                    </Row>
                  );
                })}
              </SoftCard>
            </Col>
          ) : null}
        </View>
      </Screen>
      {marking ? <ExamMarkedMoment paper={`${paper.subject} · ${paper.label}`} rows={rows} more={Math.max(0, r.answers.length - rows.length)} score={r.score} max={r.max} pct={pct} verdict={verdict} onDone={doneMarking} /> : null}
    </>
  );
}

function Count({ art, n, label }: { art: ArtName; n: number; label: string }) {
  return (
    <View accessible accessibilityLabel={`${n} ${label}`} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
      <Row gap={4}>
        <ArtIcon name={art} size={22} />
        <T size={21} lh={27} w="900" maxFontSizeMultiplier={1.15}>
          {n}
        </T>
      </Row>
      <T size={13} lh={17} w="700" color={kp().sub} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { Bar, Btn, Col, K, Ms, Ring, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { MockHomeCard } from '@/components/mock/MockHomeCard';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { examDaysLeft } from '@/data/home';
import { continuePaper, type LibraryContext } from '@/data/library';
import { getPastPapers, type PastPaper } from '@/data/past-questions';
import { nextSubject, readyJob, stuckJob } from '@/exam-centre/home';
import { MIN_SESSIONS } from '@/exam-centre/readiness';
import { EXAM_SECTIONS, sectionFrom, type ExamSection } from '@/exam-centre/summary';
import { useReadiness } from '@/exam-centre/useReadiness';
import { clock, secondsLeft } from '@/exams/rules';
import { openAttempts, useExams, type LocalAttempt } from '@/exams/store';
import { syncAll } from '@/exams/sync';
import { followJob, jobsInProgress, useExamJobs, type LocalJob } from '@/exams/writer';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { usePapersStore } from '@/store/papers';

import { ExamCatalogue } from './ExamCatalogue';
import { ExamHero, PartHead, RowCard, SoftRow, SoftState, Tag } from './ExamParts';
import { GuideNote, RecentExams, SubjectReadiness, WeekChart } from './ProgressParts';

/**
 * The Exam Centre: the Papers tab when its switch is on (src/exam-centre/flag.ts); canvas "BoshPlus Exams redesign". Three parts
 * along the top: Home (one big card with the next step, readiness, choosing a paper), Papers (the catalogue) and Progress. Short
 * daily practice (revision cards, the mistake pile, topic drills) lives on the Practice tab only. The open part is the
 * `section` link parameter, so other screens can open a part directly.
 */
export function ExamCentre() {
  const t = useT();
  const router = useRouter();
  const section = sectionFrom(useLocalSearchParams<{ section?: string }>().section);
  const open = (next: ExamSection) => {
    if (next === section) return;
    haptic.select();
    router.setParams({ section: next });
  };

  return (
    <Screen bottomPad={24} background={soft().page}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 16 }}>
        <Col gap={10}>
          <T k="h1" size={28} lh={36} w="900" accessibilityRole="header" style={{ marginHorizontal: 2 }}>
            {t('exams.title')}
          </T>
          <PartTabs value={section} onChange={open} />
        </Col>
        {section === 'home' ? <HomePart onOpen={open} /> : null}
        {section === 'exams' ? <ExamCatalogue /> : null}
        {section === 'progress' ? <ProgressPart onOpen={open} /> : null}
      </View>
    </Screen>
  );
}

function PartTabs({ value, onChange }: { value: ExamSection; onChange: (s: ExamSection) => void }) {
  const t = useT();
  const s = soft();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('exams.title')} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: s.track }}>
      {EXAM_SECTIONS.map((key) => {
        const on = key === value;
        return (
          <Pressable key={key} accessibilityRole="tab" accessibilityLabel={t(`exams.section.${key}`)} accessibilityState={{ selected: on }} onPress={() => onChange(key)} style={{ flex: 1, minWidth: 0 }}>
            <View style={{ height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? K.violet : 'transparent', boxShadow: on ? `0 3px 0 0 ${K.violetEdge}` : undefined }}>
              <T w="900" lh={20} color={on ? '#ffffff' : s.ink} numberOfLines={1}>
                {t(`exams.section.${key}`)}
              </T>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The student's practice papers on their path, and an old practice paper left half done. */
function usePapers() {
  const profile = useAcademicProfile();
  const aiPapers = useAiPapers((s) => s.papers);
  const saved = usePapersStore((s) => s.saved);
  const downloads = usePapersStore((s) => s.downloads);
  const sessions = usePapersStore((s) => s.sessions);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store is read through `getPastPapers`; `aiPapers` says when to read it again.
  const papers = useMemo(() => getPastPapers(profile.path), [profile.path, aiPapers]);
  const ctx: LibraryContext = useMemo(() => ({ academicPath: profile.path, papers, subjectIds: profile.subjects, saved, downloads, sessions }), [profile.path, papers, profile.subjects, saved, downloads, sessions]);
  return { papers, sessions, resume: continuePaper(ctx), path: profile.path };
}

function HomePart({ onOpen }: { onOpen: (s: ExamSection) => void }) {
  const t = useT();
  const router = useRouter();
  const premium = usePremium();
  const { papers, sessions, resume, path } = usePapers();
  const progress = useReadiness();
  const attempts = useExams((s) => s.attempts);
  const best = usePapersStore((s) => s.best);
  const jobs = useExamJobs((s) => s.jobs);

  const open = useMemo(
    () =>
      openAttempts(attempts).flatMap((a) => {
        const paper = papers.find((x) => x.id === a.paperRef);
        return paper ? [{ a, paper }] : [];
      })[0],
    [attempts, papers],
  );
  const writing = useMemo(() => jobsInProgress(jobs)[0], [jobs]);
  const stuck = useMemo(() => stuckJob(jobs, progress.now), [jobs, progress.now]);
  const ready = useMemo(() => {
    const job = readyJob(jobs, attempts, best);
    return job ? papers.find((x) => x.id === job.paperRef) : undefined;
  }, [jobs, attempts, best, papers]);
  const next = useMemo(() => nextSubject(progress.list), [progress.list]);
  const started = Object.keys(attempts).length > 0 || progress.list.some((r) => r.sessions > 0);

  // Anything not yet sent (answers given offline, a hand-in waiting for a connection) goes now, and a paper Ollie was writing
  // when the app was closed carries on.
  useEffect(() => {
    void syncAll();
  }, []);
  const writingId = writing?.clientId;
  useEffect(() => {
    if (writingId) void followJob(writingId);
  }, [writingId]);

  const openPaper = (paper: PastPaper) => router.push({ pathname: '/exam', params: { paper: paper.id } });
  const openWriting = (job: LocalJob) => router.push({ pathname: '/exam-writing', params: { job: job.clientId } });

  const top = open ? 'open' : ready ? 'ready' : writing ? 'writing' : resume ? 'resume' : !started ? 'first' : 'next';
  const hero =
    top === 'open' && open ? (
      <OpenExamHero attempt={open.a} paper={open.paper} />
    ) : top === 'ready' && ready ? (
      <ExamHero green tag={t('xn.readyTag')} title={ready.subject} sub={t('xn.sizeLine', { n: ready.questions.length, m: ready.durationMin })} image={images.celebrate}>
        <Btn tone="gold" label={t('xn.openPaper')} trailingIcon="arrow_forward" onPress={() => openPaper(ready)} />
      </ExamHero>
    ) : top === 'writing' && writing ? (
      <ExamHero tag={t('xn.writingTag')} title={writing.subject} sub={t('xn.readyCount', countOf(writing))} image={images.writing}>
        <Bar tone="gold" track="rgba(255,255,255,0.28)" value={(countOf(writing).n / Math.max(1, countOf(writing).total)) * 100} style={{ marginBottom: 14 }} />
        <Btn tone="white" label={t('xn.seeWriting')} trailingIcon="arrow_forward" onPress={() => openWriting(writing)} />
      </ExamHero>
    ) : top === 'resume' && resume ? (
      <ExamHero tag={t('xn.paperOpenTag')} title={resume.subject} sub={t('exams.answeredOf', { n: sessions[resume.id].answers.length, total: resume.questions.length })} image={images.exam}>
        <Bar tone="gold" track="rgba(255,255,255,0.28)" value={(sessions[resume.id].answers.length / Math.max(1, resume.questions.length)) * 100} style={{ marginBottom: 14 }} />
        <Btn tone="gold" label={t('xn.continuePaper')} trailingIcon="arrow_forward" onPress={() => (!resume.free && !premium ? router.push('/paywall') : router.push({ pathname: '/quiz', params: { paper: resume.id } }))} />
      </ExamHero>
    ) : top === 'first' || !next ? (
      <ExamHero tag={t('xn.firstTag')} title={t('xn.firstTitle')} sub={premium ? t('xn.makeOwnBody') : t('exams.planFree')} image={images.exam} size={120}>
        <Btn tone="gold" label={t('xn.makeFirst')} trailingIcon="arrow_forward" onPress={() => router.push('/exam-create')} />
      </ExamHero>
    ) : (
      <ExamHero tag={t('xn.nextTag')} title={next.name} sub={next.why === 'weakest' ? t('xn.weakest') : next.why === 'new' ? t('xn.notSatYet') : next.why === 'more' ? (next.left === 1 ? t('xn.oneMore') : t('xn.nMore', { n: next.left })) : t('xn.keepUp')} image={images.thinking}>
        <Btn tone="gold" label={t('xn.makeThis')} trailingIcon="arrow_forward" onPress={() => router.push({ pathname: '/exam-create', params: { subject: next.subjectId } })} />
      </ExamHero>
    );

  // What the big card is not about still gets a line, so nothing Ollie is doing goes unseen.
  const also = [
    ready && top !== 'ready' ? { key: 'ready', title: t('xn.alsoReady'), sub: `${ready.subject} · ${ready.label}`, art: 'ui-done' as const, go: () => openPaper(ready) } : null,
    writing && top !== 'writing' ? { key: 'writing', title: t('exams.writingTile'), sub: `${writing.subject} · ${t('xn.readyCount', countOf(writing))}`, art: 'exam-ai-write' as const, go: () => openWriting(writing) } : null,
    stuck ? { key: 'stuck', title: t('xn.stuck'), sub: `${stuck.subject} · ${t('xn.stuckSub')}`, art: 'ui-wrong' as const, go: () => openWriting(stuck) } : null,
  ].filter((x) => x !== null);

  return (
    <View style={{ gap: 14 }}>
      <MockHomeCard />
      {hero}
      {also.length ? (
        <RowCard>
          {also.map((x, i) => (
            <SoftRow key={x.key} first={i === 0} pic={<ArtIcon name={x.art} size={36} />} title={x.title} sub={x.sub} onPress={x.go} />
          ))}
        </RowCard>
      ) : null}

      <Rise delay={60}>
        <ReadinessRow score={progress.overall} strongest={strongestOf(progress.list)} onOpen={() => onOpen('progress')} />
      </Rise>

      <Col gap={10} style={{ marginTop: 8 }}>
        <PartHead title={top === 'first' ? t('xn.orChoose') : t('xn.choose')} />
        <RowCard>
          <SoftRow first pic={<ArtIcon name="exam-ai-write" size={42} />} title={t('xn.makeOwn')} sub={t('xn.makeOwnBody')} onPress={() => router.push('/exam-create')} />
          <SoftRow pic={<ArtIcon name="exam-practice" size={42} />} title={t('exams.sourceAi')} sub={t('xn.olliesBody')} onPress={() => router.setParams({ section: 'exams', source: 'ai' })} />
          <SoftRow pic={<ArtIcon name="premium-papers" size={42} />} title={t('exams.officialTitle')} sub={t('xn.officialBody')} onPress={() => router.setParams({ section: 'exams', source: 'official' })} />
          {path === 'HND' ? <SoftRow pic={<ArtIcon name="plan-paper" size={42} />} title={t('exams.typedTitle')} sub={t('exams.typedNote')} onPress={() => router.setParams({ section: 'exams', source: 'typed' })} /> : null}
        </RowCard>
      </Col>
    </View>
  );
}

const countOf = (job: LocalJob) => {
  const total = job.snapshot?.questionCount ?? job.input.count;
  return { n: Math.min(total, job.snapshot?.written ?? 0), total };
};

const strongestOf = (list: ReturnType<typeof useReadiness>['list']) => list.filter((r) => r.score !== null).sort((a, b) => (b.score as number) - (a.score as number))[0]?.name ?? null;

/** An exam that was left open. In Exam mode the clock goes on without the student, so the card says so and counts it down. */
function OpenExamHero({ attempt, paper }: { attempt: LocalAttempt; paper: PastPaper }) {
  const t = useT();
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const timed = attempt.deadline !== null;
  useEffect(() => {
    if (!timed) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [timed]);
  const left = secondsLeft(attempt.deadline, now);
  const over = left === 0;
  const total = paper.questions.length;
  const answered = attempt.answers.filter((a) => a !== null).length;
  const at = t('exams.questionOf', { n: attempt.current + 1, total });
  return (
    <ExamHero tag={timed ? t('xn.openTag') : t('xn.paperOpenTag')} title={paper.subject} sub={over ? t('xn.timeOver') : timed ? `${at}.\n${t('xn.clockRunning')}` : `${at}.`} image={images.exam}>
      <Row gap={10} style={{ marginBottom: 14 }}>
        <Bar tone="gold" track="rgba(255,255,255,0.28)" value={(answered / Math.max(1, total)) * 100} accessibilityLabel={t('exams.answeredOf', { n: answered, total })} style={{ flex: 1 }} />
        {left !== null && !over ? <Tag tone="white" art="ui-clock" label={t('xn.left', { time: clock(left) })} accessibilityLabel={t('exams.timeLeftA11y', { time: clock(left) })} /> : null}
      </Row>
      <Btn tone="gold" label={over ? t('xn.seeMarks') : timed ? t('xn.continueExam') : t('xn.continuePaper')} trailingIcon="arrow_forward" onPress={() => router.push({ pathname: '/exam', params: { attempt: attempt.clientId } })} />
    </ExamHero>
  );
}

/** How ready the student is and how long is left, in one row that opens Progress. */
function ReadinessRow({ score, strongest, onOpen }: { score: number | null; strongest: string | null; onOpen: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const days = useDaysLine();
  const title = score === null ? t('xn.howReady') : (days ?? t('exams.section.progress'));
  const sub = score === null ? t('xn.howReadyBody', { n: MIN_SESSIONS }) : strongest ? t('ec.strongest', { subject: strongest }) : t('progress.readinessGuide');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={score === null ? `${title}. ${sub}` : t('ec.readinessA11y', { n: score, days: days ?? '' }).replace('  ', ' ')}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
    >
      {({ pressed }) => (
        <SoftCard style={{ padding: 14, opacity: pressed ? 0.8 : 1 }}>
          <Row gap={14}>
            <Ring size="sm" value={score ?? 0} color={K.violet} track={s.track}>
              <T size={score === null ? 20 : 15} lh={22} w="900" color={score === null ? s.ink : p.text} maxFontSizeMultiplier={1.1}>
                {score === null ? '?' : `${score}%`}
              </T>
            </Ring>
            <Col f1>
              <T size={17} lh={23} w="900">
                {title}
              </T>
              <T size={14} lh={19} w="600" color={p.sub}>
                {sub}
              </T>
            </Col>
            <Ms name="chevron_right" size={24} color={s.ink} />
          </Row>
        </SoftCard>
      )}
    </Pressable>
  );
}

/** "155 days to your A Level exam", or null without a date ahead. */
function useDaysLine() {
  const t = useT();
  const profile = useAcademicProfile();
  const days = examDaysLeft(profile.examDate);
  const short = pathInfo(profile.path).short;
  if (days === null) return null;
  // A word joiner keeps "A/L" on one line.
  return (days === 1 ? t('home.examDay', { short }) : t('home.examDays', { n: days, short })).replace(/\//g, '/\u2060');
}

function ProgressPart({ onOpen }: { onOpen: (s: ExamSection) => void }) {
  const t = useT();
  const router = useRouter();
  const r = useReadiness();
  const days = useDaysLine();
  const done = r.recent.length;

  return (
    <View style={{ gap: 16 }}>
      <Rise>
        <View style={{ padding: 16, borderRadius: 24, backgroundColor: K.violet, marginBottom: 5, boxShadow: `0 5px 0 0 ${K.violetEdge}` }}>
          <Row gap={14}>
            <View style={{ padding: 5, borderRadius: 999, backgroundColor: '#ffffff' }}>
              <Ring size="sm" value={r.overall ?? 0} color={K.violet} track="#ece8ff" hole="#ffffff" accessibilityLabel={r.overall === null ? t('progress.readinessNone') : t('progress.readinessA11y', { n: r.overall })}>
                <T size={r.overall === null ? 20 : 15} lh={22} w="900" color={r.overall === null ? '#4a2bd1' : '#191930'} maxFontSizeMultiplier={1.1}>
                  {r.overall === null ? '?' : `${r.overall}%`}
                </T>
              </Ring>
            </View>
            <Col gap={3} f1>
              <T k="tag" w="900" color="#ffffff" style={{ letterSpacing: 1.2 }}>
                {t('xn.readyFor')}
              </T>
              <T size={21} lh={27} w="900" color="#ffffff" accessibilityRole="header">
                {days ?? (r.overall === null ? t('progress.readinessNone') : t('exams.section.progress'))}
              </T>
              <T size={14} lh={20} w="700" color="#ffffff">
                {done === 0 ? t('xn.howReadyBody', { n: MIN_SESSIONS }) : done === 1 ? t('xn.handedInOne') : t('xn.handedIn', { n: done })}
              </T>
            </Col>
          </Row>
        </View>
      </Rise>

      {r.list.length ? (
        <Col gap={10}>
          <PartHead title={t('exams.bySubject')} />
          <RowCard>
            {r.list.map((x, i) => (
              <SubjectReadiness key={x.subjectId} r={x} first={i === 0} onTakeExam={() => router.push({ pathname: '/exam-create', params: { subject: x.subjectId } })} />
            ))}
          </RowCard>
          <GuideNote />
        </Col>
      ) : null}

      {done ? (
        <RecentExams exams={r.recent} now={r.now} />
      ) : (
        <SoftState image={images.thinking} title={t('exams.noScoresTitle')} body={t('exams.noScoresBody')}>
          <Btn tone="violet" label={t('exams.findPaper')} trailingIcon="arrow_forward" onPress={() => onOpen('exams')} />
        </SoftState>
      )}

      <WeekChart days={r.week} />

      <RowCard>
        <SoftRow first pic={<ArtIcon name="icon-saved" size={42} />} title={t('studyLibrary.title')} sub={t('studyLibrary.tileBody')} onPress={() => router.push('/study-library')} />
      </RowCard>
    </View>
  );
}

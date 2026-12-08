import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { Bar, Btn, Col, Grid, Hero, Ico, K, KCard, KPill, Row, Rise, Seg, T, kp, type Tone } from '@/components/kit';
import { Pulse } from '@/components/kit/motion';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { MascotImage } from '@/components/ollie/MascotImage';
import { Image } from 'expo-image';
import { pathInfo } from '@/academic';
import { examDaysLeft } from '@/data/home';
import { continuePaper, type LibraryContext } from '@/data/library';
import { getPastPapers, type PastPaper } from '@/data/past-questions';
import { EXAM_SECTIONS, sectionFrom, type ExamSection } from '@/exam-centre/summary';
import { useReadiness } from '@/exam-centre/useReadiness';
import { counts } from '@/exams/rules';
import { openAttempts, useExams } from '@/exams/store';
import { syncAll } from '@/exams/sync';
import { jobsInProgress, useExamJobs } from '@/exams/writer';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { usePapersStore } from '@/store/papers';
import { useProgress } from '@/store/user';

import { ExamCatalogue } from './ExamCatalogue';
import { GuideNote, ReadinessCard, ReadinessSummary, RecentExams, ScoresChart, WeekChart } from './ProgressParts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { GameIcon, gamePicture } from '@/components/ui/GameIcon';

/**
 * The Exam Centre: the Papers tab when its switch is on (src/exam-centre/flag.ts); boards "Exam Centre", "Papers" and "Exam
 * Progress". Three parts along the top: Home (readiness, the exam to carry on, creating one), Exams (the catalogue) and
 * Progress. Short daily practice (revision cards, the mistake bank, topic drills, Smart Revision) lives on the Practice tab only.
 * The open part is the `section` link parameter, so other screens can open a part directly.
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
  const icons: Record<ExamSection, string> = { home: 'home', exams: 'edit_note', progress: 'insights' };

  return (
    <Screen bottomPad={24}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 16 }}>
        <Col gap={4}>
          <T k="h1" accessibilityRole="header">
            {t('exams.title')}
          </T>
          <T k="sm" color={kp().sub}>
            {t('exams.intro')}
          </T>
        </Col>
        <Seg accessibilityLabel={t('exams.title')} value={section} onChange={open} items={EXAM_SECTIONS.map((s) => ({ key: s, label: t(`exams.section.${s}`), icon: icons[s] }))} />
        {section === 'home' ? <HomePart onOpen={open} /> : null}
        {section === 'exams' ? <ExamCatalogue /> : null}
        {section === 'progress' ? <ProgressPart onOpen={open} /> : null}
      </View>
    </Screen>
  );
}

/** The student's practice papers on their path, and what is needed to start or resume one. */
function usePapers() {
  const router = useRouter();
  const premium = usePremium();
  const profile = useAcademicProfile();
  const aiPapers = useAiPapers((s) => s.papers);
  const saved = usePapersStore((s) => s.saved);
  const downloads = usePapersStore((s) => s.downloads);
  const sessions = usePapersStore((s) => s.sessions);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the store is read through `getPastPapers`; `aiPapers` says when to read it again.
  const papers = useMemo(() => getPastPapers(profile.path), [profile.path, aiPapers]);
  const ctx: LibraryContext = useMemo(() => ({ academicPath: profile.path, papers, subjectIds: profile.subjects, saved, downloads, sessions }), [profile.path, papers, profile.subjects, saved, downloads, sessions]);
  const practice = (paper: PastPaper) => {
    if (!paper.free && !premium) router.push('/paywall');
    else router.push({ pathname: '/quiz', params: { paper: paper.id } });
  };
  return { papers, sessions, resume: continuePaper(ctx), practice, path: profile.path };
}

function HomePart({ onOpen }: { onOpen: (s: ExamSection) => void }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const { papers, sessions, resume, practice, path } = usePapers();
  const progress = useReadiness();
  const profile = useAcademicProfile();
  const short = pathInfo(path).short;
  const days = examDaysLeft(profile.examDate);
  const attempts = useExams((s) => s.attempts);
  const open = useMemo(() => openAttempts(attempts).flatMap((a) => {
    const paper = papers.find((x) => x.id === a.paperRef);
    return paper ? [{ a, paper }] : [];
  })[0], [attempts, papers]);

  const jobs = useExamJobs((s) => s.jobs);
  const writing = useMemo(() => jobsInProgress(jobs)[0], [jobs]);
  const strongest = useMemo(() => progress.list.filter((r) => r.score !== null).sort((a, b) => (b.score as number) - (a.score as number))[0], [progress.list]);

  // Anything not yet sent (answers given offline, a hand-in waiting for a connection) goes now.
  useEffect(() => {
    void syncAll();
  }, []);

  const carry = open
    ? { title: t('exams.continueExam'), name: `${open.paper.subject} · ${open.paper.label}`, answered: counts(open.a.answers, open.a.flags).answered, total: open.paper.questions.length, go: () => router.push({ pathname: '/exam', params: { attempt: open.a.clientId } }) }
    : resume
      ? { title: t('exams.continueExam'), name: `${resume.subject} · ${resume.label}`, answered: sessions[resume.id].answers.length, total: resume.questions.length, go: () => practice(resume) }
      : null;

  return (
    <View style={{ gap: 16 }}>
      <Rise>
        <ReadinessSummary score={progress.overall} daysLine={days !== null ? t('home.examDays', { n: days, short }) : null} strongest={strongest?.name ?? null} onOpen={() => onOpen('progress')} />
      </Rise>

      {carry ? (
        <Rise delay={60}>
          <Hero style={{ gap: 12 }}>
            <Row gap={12}>
              <Image source={images.exam} contentFit="contain" style={{ width: 72, height: 76 }} accessibilityLabel={t('papers.ollieThinking')} />
              <Col gap={4} f1>
                <T k="tag" color={K.gold}>
                  {carry.title}
                </T>
                <T k="h3" color="#ffffff" numberOfLines={2}>
                  {carry.name}
                </T>
                <T k="sm" color={p.heroSub}>
                  {t('exams.answeredOf', { n: carry.answered, total: carry.total })}
                </T>
              </Col>
            </Row>
            <Bar tone="gold" track="rgba(255,255,255,0.18)" value={Math.round((carry.answered / Math.max(1, carry.total)) * 100)} />
            <Btn tone="gold" label={t('ec.continue')} trailingIcon="arrow_forward" onPress={carry.go} />
          </Hero>
        </Rise>
      ) : null}

      {writing ? (
        <Rise delay={120}>
          <KCard onPress={() => router.push({ pathname: '/exam-writing', params: { job: writing.clientId } })} accessibilityLabel={`${t('exams.writingTile')}. ${t('exams.writingTileBody', { subject: writing.subject, n: writing.snapshot?.written ?? 0, total: writing.snapshot?.questionCount ?? writing.input.count })}`}>
            <Row gap={12}>
              <View>
                <Pulse size={44} color="rgba(124,77,255,0.35)" spread={10} style={{ position: 'absolute' }} />
                <ArtIcon name="exam-ai-write" size={44} />
              </View>
              <Col gap={6} f1>
                <T w="800">{t('exams.writingTile')}</T>
                <T k="sm" color={p.sub}>
                  {t('exams.writingTileBody', { subject: writing.subject, n: writing.snapshot?.written ?? 0, total: writing.snapshot?.questionCount ?? writing.input.count })}
                </T>
                <Bar tone="violet" thin value={Math.round(((writing.snapshot?.written ?? 0) / Math.max(1, writing.snapshot?.questionCount ?? writing.input.count)) * 100)} />
              </Col>
              <Icon name="chevron_right" size={24} color={p.mute} />
            </Row>
          </KCard>
        </Rise>
      ) : null}

      <Col gap={10}>
        <T k="h3" accessibilityRole="header">
          {t('ec.challenge')}
        </T>
        <Grid cols={2}>
          <Challenge icon="auto_awesome" art="exam-ai-write" tone="violet" title={t('exams.createExam')} body={t('exams.createExamBody')} pill={t('ec.madeForYou')} violet onPress={() => router.push('/exam-create')} />
          <Challenge icon="edit_note" art="exam-practice" tone="blue" title={t('exams.tilePractice')} body={t('exams.tilePracticeBody')} onPress={() => router.setParams({ section: 'exams', source: 'ai' })} />
          <Challenge icon="picture_as_pdf" art="premium-papers" tone="rose" title={t('papers.originalsTitle')} body={t('papers.originalsBody', { short })} onPress={() => router.setParams({ section: 'exams', source: 'official' })} />
          {path === 'HND' ? <Challenge icon="history_edu" art="plan-paper" tone="teal" title={t('papers.typedTitle')} body={t('papers.typedBody')} onPress={() => router.setParams({ section: 'exams', source: 'typed' })} /> : null}
        </Grid>
      </Col>

      <WeekChart days={progress.week} />

      <KCard onPress={() => router.push('/study-library')} accessibilityLabel={`${t('studyLibrary.title')}. ${t('studyLibrary.tileBody')}`}>
        <Row gap={12}>
          <ArtIcon name="icon-saved" size={44} />
          <Col f1>
            <T w="800">{t('studyLibrary.title')}</T>
            <T k="sm" color={p.sub}>
              {t('studyLibrary.tileBody')}
            </T>
          </Col>
          <Icon name="chevron_right" size={24} color={p.mute} />
        </Row>
      </KCard>
    </View>
  );
}

function Challenge({ icon, art, tone, title, body, pill, violet, onPress }: { icon: string; /** A picture, shown instead of the icon. */ art?: ArtName; tone: Tone; title: string; body: string; pill?: string; violet?: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <KCard tight onPress={onPress} accessibilityLabel={`${title}. ${body}`} borderColor={violet ? K.violet : undefined} lipColor={violet ? K.violet : undefined} style={{ gap: 8, minHeight: 150 }}>
      {art ? <ArtIcon name={art} size={48} /> : <Ico tone={tone} icon={icon} iconFill={!!violet} />}
      <T w="800">{title}</T>
      <T k="sm" color={p.sub}>
        {body}
      </T>
      {pill ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <KPill tone="violet" label={pill} />
        </View>
      ) : null}
    </KCard>
  );
}

function ProgressPart({ onOpen }: { onOpen: (s: ExamSection) => void }) {
  const t = useT();
  const router = useRouter();
  const progress = useProgress();
  const r = useReadiness();
  const p = kp();

  return (
    <View style={{ gap: 16 }}>
      <Grid cols={3}>
        <Stat index={0} icon="local_fire_department" color={K.orange} value={String(progress.streak)} label={t('exams.statStreak')} />
        <Stat index={1} icon="bolt" color={K.xp} value={progress.totalXp.toLocaleString('en-US')} label={t('exams.statXp')} />
        <Stat index={2} icon="check_circle" color={K.mint} value={String(r.recent.length)} label={t('progress.statExams')} />
      </Grid>

      {r.list.length ? (
        <Col gap={10}>
          <T k="h3" accessibilityRole="header">
            {t('ec.bySubject')}
          </T>
          {r.list.map((x, i) => (
            <Rise key={x.subjectId} delay={i * 40}>
              <ReadinessCard r={x} index={i} onTakeExam={() => router.push({ pathname: '/exam-create', params: { subject: x.subjectId } })} />
            </Rise>
          ))}
          <GuideNote />
        </Col>
      ) : null}

      <ScoresChart exams={r.recent} />
      <RecentExams exams={r.recent} now={r.now} onSitAnother={() => router.push('/exam-create')} />

      {r.recent.length === 0 ? (
        <KCard flat style={{ alignItems: 'center', gap: 8 }}>
          <MascotImage source={images.thinking} contentFit="contain" style={{ width: 118, height: 128 }} accessibilityLabel={t('papers.ollieThinking')} />
          <T k="h3" center>
            {t('exams.noScoresTitle')}
          </T>
          <T k="b" center color={p.sub}>
            {t('exams.noScoresBody')}
          </T>
          <View style={{ alignSelf: 'stretch', marginTop: 4 }}>
            <Btn label={t('exams.findPaper')} trailingIcon="arrow_forward" onPress={() => onOpen('exams')} />
          </View>
        </KCard>
      ) : null}
    </View>
  );
}

function Stat({ index, icon, color, value, label }: { index: number; icon: string; color: string; value: string; label: string }) {
  const p = kp();
  return (
    <Rise delay={index * 50}>
      <KCard tight style={{ alignItems: 'center', gap: 4 }}>
        {gamePicture(icon) ? <GameIcon name={icon} size={28} /> : <Icon name={icon} size={28} color={color} fill />}
        <T k="num" numberOfLines={1}>
          {value}
        </T>
        <T k="tag" center color={p.sub} numberOfLines={2}>
          {label}
        </T>
      </KCard>
    </Rise>
  );
}

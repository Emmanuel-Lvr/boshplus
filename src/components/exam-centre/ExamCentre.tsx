import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { ContinueCard, SmartPracticeCard } from '@/components/library/LibraryCards';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { continuePaper, type LibraryContext } from '@/data/library';
import { REVIEW_BATCH, resolveMistakes } from '@/data/mistakes';
import { getPastPapers, type PastPaper } from '@/data/past-questions';
import { EXAM_SECTIONS, scoreSummary, sectionFrom, type ExamSection } from '@/exam-centre/summary';
import { counts } from '@/exams/rules';
import { openAttempts, useExams } from '@/exams/store';
import { syncAll } from '@/exams/sync';
import { jobsInProgress, useExamJobs } from '@/exams/writer';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useProgress } from '@/store/user';
import { colors } from '@/theme';

import { ExamCatalogue } from './ExamCatalogue';

/**
 * The Exam Centre: the Papers tab when its switch is on (src/exam-centre/flag.ts). Four parts along the top. For now each one
 * gathers what the app already has (Ollie's practice papers, the PDF library, the typed HND papers, the mistake bank, the scores
 * kept on this phone); later phases add the unified catalogue, the new exam screen, readiness and the study library.
 * The open part is the `section` link parameter, so other screens can open a part directly.
 */
export function ExamCentre() {
  const t = useT();
  const router = useRouter();
  const progress = useProgress();
  const section = sectionFrom(useLocalSearchParams<{ section?: string }>().section);
  const open = (next: ExamSection) => {
    if (next === section) return;
    haptic.select();
    router.setParams({ section: next });
  };

  return (
    <Screen header={<AppHeader streak={progress.streak} level={progress.level} showStats={false} />} bottomPad={24}>
      <View className="gap-space-md px-margin pt-space-md">
        <View>
          <Text variant="headline-lg-mobile" className="tracking-tight" accessibilityRole="header">
            {t('exams.title')}
          </Text>
          <Text variant="body-md" className="text-on-surface-variant">
            {t('exams.intro')}
          </Text>
        </View>
        <SectionNav section={section} onOpen={open} />
        {section === 'home' ? <HomePart onOpen={open} /> : null}
        {section === 'exams' ? <ExamCatalogue /> : null}
        {section === 'revise' ? <RevisePart /> : null}
        {section === 'progress' ? <ProgressPart onOpen={open} /> : null}
      </View>
    </Screen>
  );
}

function SectionNav({ section, onOpen }: { section: ExamSection; onOpen: (s: ExamSection) => void }) {
  const t = useT();
  return (
    <View accessibilityRole="tablist" className="flex-row gap-1 rounded-2xl bg-surface-container p-1">
      {EXAM_SECTIONS.map((s) => {
        const on = s === section;
        return (
          <Pressable
            key={s}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onOpen(s)}
            className="h-11 min-w-0 flex-1 items-center justify-center rounded-xl px-1"
            style={on ? { backgroundColor: colors['surface-container-lowest'], boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : undefined}
          >
            <Text variant="label-md" weight={on ? '900' : '800'} numberOfLines={1} style={{ color: on ? colors.primary : colors['on-surface-variant'] }}>
              {t(`exams.section.${s}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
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

/** Smart Practice from the mistake bank: subjects with the most missed questions first. */
function useSmartPractice() {
  const router = useRouter();
  const path = useAcademicProfile().path;
  const items = useMistakesStore((s) => s.items);
  const smart = useMemo(() => {
    const entries = resolveMistakes(path, items);
    const counts = new Map<string, number>();
    entries.forEach((e) => counts.set(e.subject.name, (counts.get(e.subject.name) ?? 0) + 1));
    const weak = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
    const questions = Math.min(REVIEW_BATCH, entries.length);
    return { weak, questions, minutes: Math.max(1, Math.round(questions * 1.25)), xp: questions * 10, total: entries.length };
  }, [path, items]);
  const start = () => {
    useMistakesStore.getState().setLastReview(null);
    router.push({ pathname: '/quiz', params: { mode: 'mistakes' } });
  };
  return { ...smart, start };
}

function HomePart({ onOpen }: { onOpen: (s: ExamSection) => void }) {
  const t = useT();
  const router = useRouter();
  const { papers, sessions, resume, practice, path } = usePapers();
  const smart = useSmartPractice();
  const best = usePapersStore((s) => s.best);
  const summary = useMemo(() => scoreSummary(papers, best), [papers, best]);
  const short = pathInfo(path).short;
  const attempts = useExams((s) => s.attempts);
  const open = useMemo(() => openAttempts(attempts).flatMap((a) => {
    const paper = papers.find((p) => p.id === a.paperRef);
    return paper ? [{ a, paper }] : [];
  })[0], [attempts, papers]);

  const jobs = useExamJobs((s) => s.jobs);
  const writing = useMemo(() => jobsInProgress(jobs)[0], [jobs]);

  // Anything not yet sent (answers given offline, a hand-in waiting for a connection) goes now.
  useEffect(() => {
    void syncAll();
  }, []);

  return (
    <View className="gap-space-md">
      {open ? (
        <Reveal index={0}>
          <LinkTile
            index={0}
            icon={open.a.mode === 'exam' ? 'timer' : 'school'}
            tone="primary"
            title={t('exams.continueExam')}
            body={t('exams.continueExamBody', { subject: open.paper.subject, label: open.paper.label, n: counts(open.a.answers, open.a.flags).answered, total: open.paper.questions.length })}
            onPress={() => router.push({ pathname: '/exam', params: { attempt: open.a.clientId } })}
          />
        </Reveal>
      ) : null}
      {writing ? (
        <LinkTile
          index={0}
          icon="edit_note"
          tone="tertiary"
          title={t('exams.writingTile')}
          body={t('exams.writingTileBody', { subject: writing.subject, n: writing.snapshot?.written ?? 0, total: writing.snapshot?.questionCount ?? writing.input.count })}
          onPress={() => router.push({ pathname: '/exam-writing', params: { job: writing.clientId } })}
        />
      ) : null}
      {!open && resume ? (
        <Reveal index={0}>
          <ContinueCard paper={resume} answered={sessions[resume.id].answers.length} onContinue={() => practice(resume)} />
        </Reveal>
      ) : null}

      <View className="gap-space-sm">
        <Text variant="headline-sm">{t('exams.explore')}</Text>
        <LinkTile index={1} icon="auto_awesome" tone="tertiary" title={t('exams.createExam')} body={t('exams.createExamBody')} onPress={() => router.push('/exam-create')} />
        <LinkTile index={1} icon="edit_note" tone="primary" title={t('exams.tilePractice')} body={t('exams.tilePracticeBody')} onPress={() => router.setParams({ section: 'exams', source: 'ai' })} />
        <LinkTile index={2} icon="picture_as_pdf" tone="secondary" title={t('papers.originalsTitle')} body={t('papers.originalsBody', { short })} onPress={() => router.setParams({ section: 'exams', source: 'official' })} />
        {path === 'HND' ? <LinkTile index={3} icon="history_edu" tone="tertiary" title={t('papers.typedTitle')} body={t('papers.typedBody')} onPress={() => router.setParams({ section: 'exams', source: 'typed' })} /> : null}
      </View>

      {smart.questions > 0 ? <SmartPracticeCard weak={smart.weak} questions={smart.questions} minutes={smart.minutes} xp={smart.xp} onStart={smart.start} /> : null}

      {summary.papers > 0 ? (
        <LinkTile
          index={4}
          icon="insights"
          tone="primary"
          title={t('exams.scoresTitle')}
          body={summary.papers === 1 ? t('exams.scoresOne', { pct: summary.pct }) : t('exams.scoresMany', { n: summary.papers, pct: summary.pct })}
          onPress={() => onOpen('progress')}
        />
      ) : null}
    </View>
  );
}

function RevisePart() {
  const t = useT();
  const router = useRouter();
  const smart = useSmartPractice();
  return (
    <View className="gap-space-md">
      <SmartPracticeCard weak={smart.weak} questions={smart.questions} minutes={smart.minutes} xp={smart.xp} onStart={smart.start} />
      <View className="gap-space-sm">
        <LinkTile index={0} icon="bookmarks" tone="primary" title={t('studyLibrary.title')} body={t('studyLibrary.tileBody')} onPress={() => router.push('/study-library')} />
        <LinkTile index={0} icon="fact_check" tone="tertiary" title={t('exams.mistakesTitle')} body={smart.total === 1 ? t('exams.mistakesOne') : smart.total > 0 ? t('exams.mistakesMany', { n: smart.total }) : t('exams.mistakesNone')} onPress={() => router.push('/mistakes')} />
        <LinkTile index={1} icon="style" tone="primary" title={t('exams.cardsTitle')} body={t('exams.cardsBody')} onPress={() => router.push('/revise')} />
        <LinkTile index={2} icon="quiz" tone="secondary" title={t('exams.topicsTitle')} body={t('exams.topicsBody')} onPress={() => router.push('/practice-topic')} />
      </View>
    </View>
  );
}

function ProgressPart({ onOpen }: { onOpen: (s: ExamSection) => void }) {
  const t = useT();
  const progress = useProgress();
  const { papers } = usePapers();
  const best = usePapersStore((s) => s.best);
  const summary = useMemo(() => scoreSummary(papers, best), [papers, best]);

  return (
    <View className="gap-space-md">
      <View className="flex-row gap-2">
        <Stat icon="local_fire_department" iconColor="#FF8F1F" value={String(progress.streak)} label={t('exams.statStreak')} />
        <Stat icon="bolt" iconColor={colors.secondary} value={progress.totalXp.toLocaleString('en-US')} label={t('exams.statXp')} />
        <Stat icon="task_alt" iconColor={colors.primary} value={String(summary.papers)} label={t('exams.statPapers')} />
      </View>

      {summary.subjects.length ? (
        <View className="gap-space-sm">
          <View>
            <Text variant="headline-sm">{t('exams.bySubject')}</Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('exams.bySubjectNote')}
            </Text>
          </View>
          {summary.subjects.map((s, i) => (
            <Reveal key={s.subjectId} index={i}>
              <Surface elevation="sm" className="gap-2 rounded-2xl bg-surface-container-lowest p-space-md">
                <View className="flex-row items-baseline gap-2">
                  <Text variant="body-lg" weight="800" className="min-w-0 flex-1" numberOfLines={2}>
                    {s.subject}
                  </Text>
                  <Text variant="headline-sm">{s.pct}%</Text>
                </View>
                <ProgressBar value={s.pct} height={10} />
                <Text variant="body-sm" className="text-on-surface-variant">
                  {s.papers === 1 ? t('exams.papersOne') : t('exams.papersMany', { n: s.papers })}
                </Text>
              </Surface>
            </Reveal>
          ))}
        </View>
      ) : (
        <View className="items-center gap-2 rounded-3xl bg-surface-container-lowest p-space-lg" style={{ borderWidth: 2, borderColor: colors['surface-container-high'] }}>
          <Image source={images.thinking} contentFit="contain" style={{ width: 118, height: 128 }} accessibilityLabel={t('papers.ollieThinking')} />
          <Text variant="headline-sm" className="text-center">
            {t('exams.noScoresTitle')}
          </Text>
          <Text variant="body-md" className="text-center text-on-surface-variant">
            {t('exams.noScoresBody')}
          </Text>
          <View className="mt-1 self-stretch">
            <TactileButton label={t('exams.findPaper')} radius={14} labelWeight="800" trailingIcon="arrow_forward" onPress={() => onOpen('exams')} />
          </View>
        </View>
      )}
    </View>
  );
}

function Stat({ icon, iconColor, value, label }: { icon: string; iconColor: string; value: string; label: string }) {
  return (
    <View className="min-w-0 flex-1 items-center gap-0.5 rounded-2xl bg-surface-container-lowest px-2 py-3" style={{ borderWidth: 2, borderColor: colors['surface-container-high'] }}>
      <Icon name={icon} size={22} color={iconColor} />
      <Text variant="headline-sm" numberOfLines={1}>
        {value}
      </Text>
      <Text variant="body-sm" className="text-center text-on-surface-variant" numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const TILE_TONE = {
  primary: { bg: 'bg-primary-container', fg: 'on-primary-container' },
  secondary: { bg: 'bg-secondary-container', fg: 'on-secondary-container' },
  tertiary: { bg: 'bg-tertiary-container', fg: 'on-tertiary-container' },
} as const;

function LinkTile({ index, icon, tone, title, body, onPress }: { index: number; icon: string; tone: keyof typeof TILE_TONE; title: string; body: string; onPress: () => void }) {
  const c = TILE_TONE[tone];
  return (
    <Reveal index={index}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} onPress={onPress}>
        <Surface elevation="sm" className="flex-row items-center gap-space-md rounded-2xl bg-surface-container-lowest p-space-md">
          <View className={`h-12 w-12 items-center justify-center rounded-xl ${c.bg}`}>
            <Icon name={icon} size={26} color={colors[c.fg]} />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="body-lg" weight="800">
              {title}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {body}
            </Text>
          </View>
          <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
        </Surface>
      </Pressable>
    </Reveal>
  );
}

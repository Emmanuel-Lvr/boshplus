import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Bar, Btn, Col, Confetti, Hero, K, LinkBtn, Pop, Ring, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, SoftCard } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useCountUp } from '@/components/ui/motion';
import { currentLesson, getActiveCourse } from '@/content';
import { rewardCopy } from '@/data/feedback';
import { levelTitle, resumeFor } from '@/data/home';
import { resultSound } from '@/data/quiz-progress';
import { useT } from '@/i18n';
import { isPerfect } from '@/lib/new-moments';
import { haptic } from '@/lib/haptics';
import { xpAtLevel, xpToNext } from '@/lib/progress';
import { playSound } from '@/lib/sounds';
import { PerfectQuizMoment } from '@/components/moments/NewMoments';
import { QuizRewardMoment } from '@/components/moments/QuizReward';
import { rankArt } from '@/ranks';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useProgress, useUserStore, type Reward } from '@/store/user';
import { isDark } from '@/theme';

/** Six pieces of confetti that pop in around the top of the screen. */
const PIECES = [
  { c: '#FFC93C', style: { left: 40, top: 40 } },
  { c: '#22C55E', style: { left: 90, top: 110 } },
  { c: '#7C4DFF', style: { right: 50, top: 50 } },
  { c: '#FF8F1F', style: { right: 96, top: 120 } },
  { c: '#3d5afe', style: { left: 30, top: 170 } },
  { c: '#EC4899', style: { right: 28, top: 180 } },
];

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

/** The result on one ticket (canvas "BoshPlus Lesson + Quiz redesign"): the score, what it earned, and the way to the next level. */
function ResultTicket({ reward, name }: { reward: Reward; name: string }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const copy = rewardCopy(reward, name, t);
  const into = reward.totalXp - xpAtLevel(reward.toLevel);
  const toNext = xpToNext(reward.toLevel) - into;
  // The XP earned counts up as the card appears.
  const earned = useCountUp(reward.xp, 900);
  const scored = reward.answered > 0;
  const stat = (art: ArtName, value: string, label: string) => (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, alignItems: 'center', paddingTop: 12, paddingBottom: 10, paddingHorizontal: 4, borderRadius: 16, backgroundColor: isDark() ? s.wash : '#f6f3ff' }}>
      <ArtIcon name={art} size={32} />
      <T k="num" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 4 }}>
        {value}
      </T>
      <T k="lbl" size={12} lh={16} center color={p.sub} numberOfLines={2}>
        {label}
      </T>
    </View>
  );
  const toLevel = t('profile.xpToLevel', { n: toNext.toLocaleString('en-US'), level: reward.toLevel + 1 });
  return (
    <SoftCard
      big
      headStyle={{ paddingVertical: 18, paddingLeft: 18, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}
      head={
        <>
          {scored ? (
            <Ring size="md" value={(reward.correct / reward.answered) * 100} color={K.gold} track="rgba(255,255,255,0.24)" hole="#7c4dff" accessibilityLabel={t('fb.scoreA11y', { n: reward.correct, total: reward.answered })}>
              <T k="num" size={28} lh={30} color="#ffffff">
                {reward.correct}
              </T>
              <T k="lbl" color="#ffffff">
                {t('px.of', { goal: reward.answered })}
              </T>
            </Ring>
          ) : null}
          <Col gap={4} f1>
            <Eyebrow color="#ffffff">{copy.tag}</Eyebrow>
            <T k="h2" size={21} lh={26} color="#ffffff" accessibilityRole="header">
              {copy.title}
            </T>
            {copy.body ? (
              <T k="sm" w="700" color={s.onViolet}>
                {copy.body}
              </T>
            ) : null}
          </Col>
          <Pop>
            <View>
              <Image source={copy.leveledUp || (scored && reward.correct === reward.answered) ? images.celebrate : scored && reward.correct * 2 < reward.answered ? images.mascot : images.trophy} contentFit="contain" style={{ width: 78, height: 84 }} accessible={false} />
              {copy.leveledUp ? <Image source={rankArt(reward.toLevel)} contentFit="contain" accessibilityLabel={levelTitle(reward.toLevel).title} style={{ position: 'absolute', right: -4, bottom: -8, width: 44, height: 44 }} /> : null}
            </View>
          </Pop>
        </>
      }
    >
      <View style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 16, gap: 14 }}>
        <Row gap={8} style={{ alignItems: 'stretch' }}>
          {stat('ui-xp', `+${earned}`, t('fb.xpEarned'))}
          {stat('ui-streak', t(reward.streak === 1 ? 'fb.dayOne' : 'fb.days', { n: reward.streak }), t('fb.streak'))}
          {reward.seconds !== undefined ? stat('ui-clock', clock(reward.seconds), t('fb.time')) : null}
        </Row>
        <Col gap={6} style={{ paddingHorizontal: 4 }}>
          <Row between gap={8}>
            <T k="lbl">{t('fb.level', { n: reward.toLevel })}</T>
            <T k="lbl" color={s.ink}>
              {toLevel}
            </T>
          </Row>
          <Bar tone="gold" value={Math.min(100, Math.round((into / Math.max(1, into + toNext)) * 100))} track={s.track} accessibilityLabel={toLevel} style={{ height: 12 }} />
        </Col>
      </View>
    </SoftCard>
  );
}

/** The questions that went wrong are already in Fix my mistakes: one tap to try them again. */
function ToFixCard({ count, onPress }: { count: number; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const title = count === 1 ? t('fb.fixOne') : t('fb.fixMany', { n: count });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${t('fb.fixIt')}`} onPress={onPress}>
      <SoftCard style={{ paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <ArtIcon name="mistakes" size={44} />
        <Col f1>
          <T w="900" size={16} lh={21}>
            {title}
          </T>
          <T k="sm" w="600" color={p.sub}>
            {t('fb.fixBody')}
          </T>
        </Col>
        <View style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: s.wash }}>
          <T k="lbl" w="900" size={14} lh={18} color={s.ink}>
            {t('fb.fixIt')}
          </T>
        </View>
      </SoftCard>
    </Pressable>
  );
}

/** After a lesson or practice session the result leads somewhere: the next lesson, one tap away. */
function UpNextCard({ title, subtitle, minutes, onStart }: { title: string; subtitle: string; minutes: number; onStart: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <Hero style={{ gap: 14, borderRadius: 24, padding: 16 }}>
      <Row gap={12}>
        <ArtIcon name="quest-lesson" size={56} />
        <Col f1 gap={2}>
          <Eyebrow color={K.gold}>{t('fb.upNext')}</Eyebrow>
          <T k="h3" size={20} lh={26} color="#ffffff">
            {title}
          </T>
          <T k="sm" color={p.heroSub}>
            {minutes > 0 ? `${subtitle} · ${t('fb.minutes', { n: minutes }).replace(' ', '\u00a0')}` : subtitle}
          </T>
        </Col>
      </Row>
      <Btn tone="gold" label={t('fb.startNext')} trailingIcon="arrow_forward" onPress={onStart} />
    </Hero>
  );
}

export default function FeedbackScreen() {
  const router = useRouter();
  const t = useT();
  const { to } = useLocalSearchParams<{ to?: string }>();
  const reward = useUserStore((st) => st.lastReward);
  const name = useUserStore((st) => st.name);
  const clearReward = useUserStore((st) => st.clearReward);
  const claimStreakMilestone = useUserStore((st) => st.claimStreakMilestone);
  // A streak milestone worked out when the streak was updated (see src/lib/streak-milestones.ts). Read once on arrival.
  const [milestone] = useState(() => reward?.milestone ?? null);
  const celebrate = !!milestone;
  const hasReward = !!reward;
  const profile = useAcademicProfile();
  const { lessonIds } = useProgress();
  // The lesson the student is up to, when this reward is going back to the learning tabs (not to the Lab or another tool).
  const next = useMemo(() => {
    if (!profile || (to && to !== '/(tabs)' && to !== '/(tabs)/learn')) return null;
    const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
    if (!course) return null;
    const r = resumeFor(course, lessonIds, t);
    // Every lesson done: there is no next one to offer.
    return currentLesson(course, lessonIds) ? r : null;
  }, [profile, to, lessonIds, t]);
  const bankHasSome = useMistakesStore((st) => Object.keys(st.items).length > 0);

  const leveledUp = !!reward && reward.toLevel > reward.fromLevel;
  // The XP jar (canvas "BoshPlus app animations", board 3) plays over the reward once, when XP was earned. A streak milestone
  // has its own celebration instead.
  const [jar, setJar] = useState(() => !!reward && reward.xp > 0 && !reward.milestone);
  // Every answer right (canvas "BoshPlus new animation moments", board 3): the FLAWLESS stamp plays first, then the jar.
  const [perfect, setPerfect] = useState(() => !!reward && isPerfect(reward.correct, reward.answered));

  // A reward arrives with a success tick and a chime (a fanfare for a new level), once.
  const streakKept = !!reward && reward.streakExtended;
  // A new level is its own fanfare; otherwise the sound says how the questions went (a lesson alone has none: the chime).
  const finishSound = leveledUp ? 'levelUp' : resultSound(reward?.correct ?? 0, reward?.answered ?? 0);
  useEffect(() => {
    if (!hasReward) return;
    if (finishSound === 'tryAgain') haptic.tap();
    else haptic.success();
    playSound(finishSound);
    // The first activity of the day keeps the streak going: its own sound follows once the chime has faded.
    // On the day of the big streak the celebration screen plays it instead.
    if (!streakKept || celebrate) return;
    const id = setTimeout(() => playSound('streak'), leveledUp ? 2200 : 1300);
    return () => clearTimeout(id);
  }, [hasReward, finishSound, leveledUp, streakKept, celebrate]);

  // A streak milestone: a full-screen celebration rises over this screen once the reward has had a moment to land. It is
  // claimed only as it opens (leaving at once keeps it for the next session today), and not opened at all if it was
  // claimed meanwhile, here or on another phone through sync.
  const celebrated = useRef(false);
  useEffect(() => {
    if (!milestone || celebrated.current) return;
    const id = setTimeout(() => {
      celebrated.current = true;
      if (claimStreakMilestone(milestone)) router.push({ pathname: '/streak-celebration', params: { days: String(milestone.days) } });
    }, 700);
    return () => clearTimeout(id);
  }, [milestone, claimStreakMilestone, router]);

  // Opened without finishing anything (for example from a stale link): nothing to celebrate.
  if (!reward) return <Redirect href="/(tabs)" />;

  const done = () => {
    clearReward();
    router.replace((to ?? '/(tabs)') as never);
  };
  // Straight into the next lesson: the tabs stay underneath, so back still lands on them.
  const startNext = () => {
    if (!next) return done();
    clearReward();
    router.replace(next.href as never);
  };

  const wrong = reward.source === 'quiz' ? reward.answered - reward.correct : 0;
  const fixNow = () => {
    clearReward();
    router.replace('/mistakes');
  };

  return (
    <>
    <Screen tabBar={false} bottomPad={24} background={soft().page}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 14 }}>
        {leveledUp || reward.xp > 0 ? PIECES.map((c, i) => <Confetti key={i} color={c.c} width={8} height={12} style={c.style} delay={i * 90} driftDelay={i * 200} />) : null}
        <Rise>
          <ResultTicket reward={reward} name={name} />
        </Rise>
        {wrong > 0 && bankHasSome ? (
          <Rise delay={80}>
            <ToFixCard count={wrong} onPress={fixNow} />
          </Rise>
        ) : null}
        {next ? (
          <>
            <Rise delay={160}>
              <UpNextCard title={next.title} subtitle={next.subtitle} minutes={next.minutesLeft} onStart={startNext} />
            </Rise>
            <LinkBtn center color={soft().ink} label={t('fb.doneForNow')} onPress={done} />
          </>
        ) : (
          <Btn tone="violet" label={t('fb.continue')} onPress={done} />
        )}
      </View>
    </Screen>
    {perfect ? <PerfectQuizMoment total={reward.answered} title={t('nm.perfect.quiz')} onDone={() => setPerfect(false)} /> : jar ? <QuizRewardMoment reward={reward} onDone={() => setJar(false)} /> : null}
    </>
  );
}

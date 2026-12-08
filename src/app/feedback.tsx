import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { Bar, Btn, Col, Confetti, Hero, K, KCard, Ms, Pop, Rise, Row, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { useCountUp } from '@/components/ui/motion';
import { getActiveCourse } from '@/content';
import { rewardCopy, streakCopy } from '@/data/feedback';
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
import { useProgress, useUserStore, type Reward } from '@/store/user';

/** Six pieces of confetti that pop in around the top of the screen. */
const PIECES = [
  { c: '#FFC93C', style: { left: 40, top: 40 } },
  { c: '#22C55E', style: { left: 90, top: 110 } },
  { c: '#7C4DFF', style: { right: 50, top: 50 } },
  { c: '#FF8F1F', style: { right: 96, top: 120 } },
  { c: '#3d5afe', style: { left: 30, top: 170 } },
  { c: '#EC4899', style: { right: 28, top: 180 } },
];

/** The top of the reward (board "Reward"): Ollie cheering, what was done, and the line under it. A new level shows its rank too. */
function Cheer({ reward, name }: { reward: Reward; name: string }) {
  const p = kp();
  const copy = rewardCopy(reward, name);
  return (
    <Col gap={8} style={{ alignItems: 'center' }}>
      <Pop>
        <View>
          <Image source={copy.leveledUp ? images.celebrate : images.mascot} contentFit="contain" accessibilityLabel={copy.title} style={{ width: 150, height: 150 }} />
          {copy.leveledUp ? <Image source={rankArt(reward.toLevel)} contentFit="contain" accessibilityLabel={`${levelTitle(reward.toLevel).title} rank`} style={{ position: 'absolute', right: -10, bottom: -4, width: 64, height: 64 }} /> : null}
        </View>
      </Pop>
      <T k="tag" color={p.primary} center>
        {copy.tag}
      </T>
      <T k="big" center accessibilityRole="header">
        {copy.title}
      </T>
      <T k="b" center color={p.sub}>
        {copy.body}
      </T>
    </Col>
  );
}

/** What the session earned, in three tiles, and how far it is to the next level. */
function Summary({ reward }: { reward: Reward }) {
  const t = useT();
  const p = kp();
  const toNext = xpToNext(reward.toLevel) - (reward.totalXp - xpAtLevel(reward.toLevel));
  // The XP earned counts up as the card appears.
  const earned = useCountUp(reward.xp, 900);
  const into = reward.totalXp - xpAtLevel(reward.toLevel);
  const tile = (icon: string, tone: 'gold' | 'mint' | 'blue', value: string, label: string) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: tone === 'gold' ? p.goldBg : tone === 'mint' ? p.mintBg : p.tint }}>
      <Ms name={icon} color={tone === 'gold' ? p.goldInk : tone === 'mint' ? p.mintInk : p.primary} fill />
      <T k="num" color={tone === 'gold' ? p.goldInk : tone === 'mint' ? p.mintInk : p.primary} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </T>
      <T k="tag" center color={tone === 'gold' ? p.goldInk : tone === 'mint' ? p.mintInk : p.primary} numberOfLines={2}>
        {label}
      </T>
    </View>
  );
  return (
    <KCard style={{ gap: 12 }}>
      <T k="h3">{t('fb.summary')}</T>
      <Row gap={8}>
        {tile('bolt', 'gold', `+${earned}`, t('fb.xpEarned'))}
        {reward.answered ? tile('target', 'mint', `${reward.correct}/${reward.answered}`, t('fb.right')) : null}
        {tile('military_tech', 'blue', `${toNext}`, t('fb.toLevel', { n: reward.toLevel + 1 }))}
      </Row>
      <Col gap={6}>
        <Row between>
          <T k="lbl">{t('fb.level', { n: reward.toLevel })}</T>
          <T k="lbl" color={p.sub}>
            {t('profile.xpToLevel', { n: toNext.toLocaleString('en-US'), level: reward.toLevel + 1 })}
          </T>
        </Row>
        <Bar tone="gold" thick value={Math.min(100, Math.round((into / Math.max(1, into + toNext)) * 100))} accessibilityLabel={t('profile.xpToLevel', { n: toNext, level: reward.toLevel + 1 })} />
      </Col>
    </KCard>
  );
}

/** The streak, for information only: Continue is the one way on, so the screen has a single main button. */
function StreakCard({ streak, extended }: { streak: number; extended: boolean }) {
  const t = useT();
  const p = kp();
  const copy = streakCopy(streak, extended);
  return (
    <KCard bg={p.orangeBg} borderColor={K.orange} lipColor="#d97106" accessibilityLabel={`${copy.title}. ${copy.detail}`}>
      <Row gap={12}>
        <Image source={images.streak} contentFit="contain" style={{ width: 60, height: 60 }} accessibilityLabel="Ollie holding a streak flame" />
        <Col f1 gap={2}>
          <T k="h3" color={p.orangeInk}>
            {copy.title}
          </T>
          <T k="sm" w="700" color={p.orangeInk}>
            {copy.detail}
          </T>
          <T k="sm" color={p.orangeInk}>
            {streak >= 2 ? t('fb.streakDays', { n: streak }) : t('fb.dayOne')}
          </T>
        </Col>
      </Row>
    </KCard>
  );
}

/** After a lesson or practice session the reward screen leads somewhere: the next lesson, one tap away. */
function UpNextCard({ title, subtitle, minutes, onStart }: { title: string; subtitle: string; minutes: number; onStart: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <Hero style={{ gap: 12 }}>
      <T k="tag" color={K.gold}>
        {t('fb.upNext')}
      </T>
      <T k="h2" color="#ffffff">
        {title}
      </T>
      <T k="sm" color={p.heroSub}>
        {minutes > 0 ? `${subtitle} · ${t('fb.minutes', { n: minutes })}` : subtitle}
      </T>
      <Btn tone="gold" label={t('fb.startNext')} onPress={onStart} />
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
    const r = resumeFor(course, lessonIds);
    return r.cta === 'Continue' ? r : null;
  }, [profile, to, lessonIds]);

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

  return (
    <>
    <Screen tabBar={false} bottomPad={24}>
      <View style={{ paddingHorizontal: 16, paddingTop: 28, gap: 16 }}>
        {leveledUp || reward.xp > 0 ? PIECES.map((c, i) => <Confetti key={i} color={c.c} width={8} height={12} style={c.style} delay={i * 90} driftDelay={i * 200} />) : null}
        <Cheer reward={reward} name={name} />
        <Rise delay={60}>
          <Summary reward={reward} />
        </Rise>
        <Rise delay={120}>
          <StreakCard streak={reward.streak} extended={reward.streakExtended} />
        </Rise>
        {next ? (
          <Rise delay={180}>
            <UpNextCard title={next.title} subtitle={next.subtitle} minutes={next.minutesLeft} onStart={startNext} />
          </Rise>
        ) : null}
        <Btn tone="ghost" label={t('fb.continue')} onPress={done} />
      </View>
    </Screen>
    {perfect ? <PerfectQuizMoment total={reward.answered} title={t('nm.perfect.quiz')} onDone={() => setPerfect(false)} /> : jar ? <QuizRewardMoment reward={reward} onDone={() => setJar(false)} /> : null}
    </>
  );
}

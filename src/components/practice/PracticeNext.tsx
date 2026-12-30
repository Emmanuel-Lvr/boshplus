import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { SubjectTile } from '@/components/exam-centre/SubjectTile';
import { Av, Col, Grid, K, KCard, LinkBtn, List, Ms, Rise, Row, RowI, Sect, T, kp, usePressed, type Tone } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Screen } from '@/components/layout/Screen';
import { doneToday } from '@/components/practice/today';
import { FirstTrainingCard, GoalDoneCard, StreakCard, TrainingCard, WhatShowsUp, type PlanItem } from '@/components/practice/TrainingCards';
import { resolveMistakes } from '@/data/mistakes';
import { useExamCentre } from '@/exam-centre/flag';
import { band } from '@/exam-centre/readiness';
import { useReadiness } from '@/exam-centre/useReadiness';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { useRevisionSummary } from '@/srs/summary';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useTopicPractice } from '@/store/topicPractice';
import { useProgress, useUserStore } from '@/store/user';

/**
 * The Practice tab (canvas "BoshPlus Practice + Profile redesign"): short daily practice, and the only home of revision.
 * On top, one training card in one of three states: today's goal with the steps in order (review cards, mistakes to fix, a
 * drill on the weakest topic) and one Start button; the goal reached, with what was done; or a first training for a student
 * who has not practised yet. Then the three quick ways to practise, the student's topics with how strong each is, help from
 * Ollie, and one link to full papers. Everything shown comes from the student's own practice.
 */

/** Questions a day the ring measures today against. */
export const DAILY_QUESTIONS = 30;
/** Roughly how long one topic drill (5 questions) takes. */
const DRILL_MINUTES = 5;

/** Each strength: how many of the three segments are lit, in which colour, and its name. */
const BAND = {
  strong: { lit: 3, color: K.mint, ink: 'mintInk', label: 'practiceNext.strong' },
  getting: { lit: 2, color: K.gold, ink: 'goldInk', label: 'practiceNext.getting' },
  weak: { lit: 1, color: K.rose, ink: 'roseInk', label: 'practiceNext.weak' },
} as const;
/** Tile colours for topic rows without a subject picture, taken in turn so neighbours differ. */
const TOPIC_TONES: Tone[] = ['blue', 'violet', 'pink', 'teal', 'orange'];

export function PracticeNext() {
  const t = useT();
  const p = kp();
  const s = soft();
  const router = useRouter();
  const { streak, questionsAnswered } = useProgress();
  const profile = useAcademicProfile();
  const centre = useExamCentre();
  const revision = useRevisionSummary();
  const mistakeItems = useMistakesStore((m) => m.items);
  const fixed = useMistakesStore((m) => m.fixedToday);
  const cards = useRevisionStore((x) => x.cards);
  const drills = useTopicPractice((x) => x.history);
  const log = useUserStore((x) => x.daily[dayKey()]);
  const language = useSettingsStore((x) => x.language);
  const r = useReadiness();
  const mistakes = useMemo(() => resolveMistakes(profile.path, mistakeItems).length, [profile.path, mistakeItems]);
  const today = log?.questions ?? 0;
  const lessonsToday = log?.lessons ?? 0;
  const done = useMemo(() => doneToday({ cards, fixed, drills, lessons: lessonsToday }), [cards, fixed, drills, lessonsToday]);

  const plan: PlanItem[] = [];
  if (revision.due > 0 || revision.fresh > 0) {
    const n = revision.due || revision.fresh;
    plan.push({ key: 'review', minutes: Math.max(2, Math.round(n * 0.5)), art: 'review-cards', title: t(n === 1 ? 'practiceNext.planReviewOne' : 'practiceNext.planReview', { n }), go: '/revise' });
  }
  if (mistakes > 0) {
    const n = Math.min(mistakes, 10);
    plan.push({ key: 'mistakes', minutes: Math.max(2, Math.round(n * 1.25)), art: 'mistakes', title: t(n === 1 ? 'practiceNext.planMistakesOne' : 'practiceNext.planMistakes', { n }), go: { pathname: '/quiz', params: { mode: 'mistakes' } } });
  }
  if (r.pick) plan.push({ key: 'drill', minutes: DRILL_MINUTES, art: 'drill', title: t('practiceNext.planDrill', { topic: r.pick.topic }), go: { pathname: '/practice-topic', params: { subject: r.pick.subjectId, topic: r.pick.topic } } });

  const left = Math.max(0, DAILY_QUESTIONS - today);
  const planMinutes = plan.reduce((n, item) => n + item.minutes, 0);
  const state = left === 0 ? 'done' : !plan.length && today === 0 && questionsAnswered === 0 && revision.total === 0 && r.topics.length === 0 ? 'first' : 'training';
  // With nothing waiting, a quick drill starts the day (never "all caught up" beside 0 of 30).
  const title = !plan.length && today === 0 ? t('px.startDrill') : left === 1 ? t('px.leftOne') : t('px.left', { n: left });
  const sub = plan.length ? t(plan.length === 1 ? 'px.stepTime' : 'px.stepsTime', { n: plan.length, min: planMinutes }) : t(today === 0 ? 'px.startDrillBody' : 'px.drillNudge');
  const go = (href: Href) => {
    haptic.tap();
    router.push(href);
  };

  const locale = language === 'fr' ? 'fr-FR' : 'en-GB';
  const now = new Date();
  const date = `${now.toLocaleDateString(locale, { weekday: 'long' })} · ${now.toLocaleDateString(locale, { day: 'numeric', month: 'short' }).replace('.', '')}`;
  const cardCount = revision.due || revision.fresh;

  const boss = (
    <KCard onPress={() => router.navigate('/past-questions')} bg={p.hero} borderColor={p.hero} lipColor={p.heroEdge} accessibilityLabel={`${t('practiceNext.fullPaper')} ${centre ? t('px.openCentre') : t('px.openPapers')}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
      <Image source={images.boss} contentFit="contain" style={{ width: 66, height: 66 }} accessible={false} />
      <Col f1 gap={1}>
        <T k="tag" color={K.gold} style={{ letterSpacing: 1.2 }}>
          {t('px.bossTag')}
        </T>
        <T k="h3" size={17} lh={22} color="#ffffff">
          {t('practiceNext.fullPaper')}
        </T>
        <T k="sm" w="600" color={p.heroSub}>
          {centre ? t('px.openCentre') : t('px.openPapers')}
        </T>
      </Col>
      <Ms name="arrow_forward" color={K.gold} />
    </KCard>
  );

  const ollie = (
    <Col gap={10}>
      <Sect title={t('px.stuck')} />
      <OllieBubble title={t('practice.ollieTitle')} body={t('px.askHow')} onPress={() => go('/tutor')} />
    </Col>
  );

  return (
    <Screen bottomPad={24} background={s.page}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 22 }}>
        <Row gap={10} between style={{ minHeight: 52, marginBottom: -4 }}>
          <Col f1 gap={2}>
            <T k="tag" color={s.ink} style={{ letterSpacing: 1.2 }}>
              {date}
            </T>
            <T k="h1" size={30} lh={36} accessibilityRole="header">
              {t('practice.homeTitle')}
            </T>
          </Col>
          {state === 'first' ? null : (
            <View accessible accessibilityLabel={t('px.streak', { n: streak })} style={{ height: 38, paddingLeft: 7, paddingRight: 13, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${s.lip}` }}>
              <ArtIcon name="ui-streak" size={26} />
              <T k="lbl" size={15} lh={19} w="900">
                {streak}
              </T>
            </View>
          )}
        </Row>

        {state === 'first' ? (
          <>
            <FirstTrainingCard subjects={r.subjects} onStart={(subject) => router.push(subject ? { pathname: '/practice-topic', params: { subject } } : '/practice-topic')} />
            <WhatShowsUp />
          </>
        ) : state === 'done' ? (
          <>
            <GoalDoneCard today={today} done={done} onBonus={() => router.push(r.pick ? { pathname: '/practice-topic', params: { subject: r.pick.subjectId, topic: r.pick.topic } } : '/practice-topic')} />
            <StreakCard streak={streak} cards={done.cards > 0} />
            {boss}
          </>
        ) : (
          <TrainingCard today={today} goal={DAILY_QUESTIONS} title={title} sub={sub} plan={plan} startLabel={t(plan.length ? 'px.startTraining' : 'px.startADrill')} onStart={() => router.push(plan.length ? plan[0].go : '/practice-topic')} onStep={go} />
        )}

        {state === 'first' ? null : (
          <>
            <Col gap={10}>
              <Sect title={t('px.power')} />
              <Grid cols={3}>
                <Power
                  art="review-cards"
                  ink={p.violetInk}
                  name={t('practice.reviewTitle')}
                  count={cardCount}
                  label={cardCount ? t(revision.due ? (cardCount === 1 ? 'px.cardDue' : 'px.cardsDue') : cardCount === 1 ? 'px.cardNew' : 'px.cardsNew') : t(revision.total ? 'practice.caughtUp' : 'practice.learnFirst')}
                  onPress={() => go('/revise')}
                  delay={60}
                />
                <Power art="mistakes" ink={mistakes ? p.roseInk : p.mintInk} name={t('practiceNext.quickMistakes')} count={mistakes} label={mistakes ? t(mistakes === 1 ? 'px.mistakeToFix' : 'px.mistakesToFix') : t('practice.allClear')} onPress={() => go('/mistakes')} delay={120} />
                <Power art="drill" ink={p.primary} name={t('practice.card')} count={5} label={t('px.questionDrill')} onPress={() => go('/practice-topic')} delay={180} />
              </Grid>
            </Col>

            <Col gap={10}>
              <Sect title={t('px.topics')} right={<LinkBtn label={t('px.practiseOne')} color={s.ink} onPress={() => go('/practice-topic')} />} />
              {r.topics.length === 0 ? (
                <KCard tight borderColor={p.card}>
                  <T k="sm" color={p.sub}>
                    {t('practiceNext.topicsEmpty')}
                  </T>
                </KCard>
              ) : (
                <List style={{ borderColor: p.card }}>
                  {r.topics.slice(0, 5).map((x, i, all) => {
                    const pct = Math.round((x.right / Math.max(1, x.total)) * 100);
                    const look = BAND[band(pct)];
                    return (
                      <RowI
                        key={`${x.subjectId}|${x.topic}`}
                        last={i === all.length - 1}
                        accessibilityLabel={`${x.topic}, ${x.subject}. ${t(look.label)}, ${pct}%`}
                        onPress={() => go({ pathname: '/practice-topic', params: { subject: x.subjectId, topic: x.topic } })}
                      >
                        <SubjectTile size="md" subjectId={x.subjectId} tone={TOPIC_TONES[i % TOPIC_TONES.length]} fallback="target" />
                        <Col f1 gap={1}>
                          <T w="800" numberOfLines={1}>
                            {x.topic}
                          </T>
                          <T k="sm" w="700" color={p.sub} numberOfLines={1}>
                            {`${x.subject} · ${pct}%`}
                          </T>
                        </Col>
                        <Col gap={4} style={{ alignItems: 'flex-end' }}>
                          <Row gap={3}>
                            {[1, 2, 3].map((n) => (
                              <View key={n} style={{ width: 14, height: 8, borderRadius: 4, backgroundColor: n <= look.lit ? look.color : s.track }} />
                            ))}
                          </Row>
                          <T k="tag" color={p[look.ink]}>
                            {t(look.label)}
                          </T>
                        </Col>
                      </RowI>
                    );
                  })}
                </List>
              )}
            </Col>
          </>
        )}

        {ollie}
        {state === 'done' ? null : boss}
      </View>
    </Screen>
  );
}

/** One quick way to practise: its picture, how much is waiting there in big numbers, and what that number counts. */
function Power({ art, ink, name, count, label, onPress, delay }: { art: ArtName; ink: string; name: string; count: number; label: string; onPress: () => void; delay: number }) {
  return (
    <Rise delay={delay}>
      <KCard tight borderColor={kp().card} onPress={onPress} accessibilityLabel={`${name}. ${count} ${label}`} style={{ gap: 6, minHeight: 148, borderRadius: 20 }}>
        <ArtIcon name={art} size={44} />
        <T k="num" size={26} lh={29} color={ink}>
          {count}
        </T>
        <T k="lbl">{label}</T>
      </KCard>
    </Rise>
  );
}

/** Ollie beside a chat bubble; the whole thing opens the tutor. */
function OllieBubble({ title, body, onPress }: { title: string; body: string; onPress: () => void }) {
  const p = kp();
  const s = soft();
  const { pressed, ...press } = usePressed();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} onPress={onPress} {...press} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
      <Av source={images.mascotAvatar} px={52} />
      <View style={[{ flex: 1, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderBottomLeftRadius: 4, backgroundColor: p.card, marginBottom: 4 }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${s.lip}` }]}>
        <T w="900" color={s.ink}>
          {title}
        </T>
        <T k="sm" w="600" color={p.sub}>
          {body}
        </T>
      </View>
    </Pressable>
  );
}

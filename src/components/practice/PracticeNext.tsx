import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { SubjectTile } from '@/components/exam-centre/SubjectTile';
import { Av, Bar, Btn, Col, Grid, Hero, K, KCard, KPill, LinkBtn, List, Ms, Ring, Rise, Row, RowI, Sect, T, kp, usePressed, type Tone } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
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
import { useProgress, useUserStore } from '@/store/user';

/**
 * The Practice tab (board "Practice" of the app redesign): short daily practice, and the only home of revision. Today's
 * practice first (how many questions today, then what to do in order: review cards, mistakes to fix, a drill on the weakest
 * topic, one Start button), the three quick ways to practise, the student's topics with how strong each is, help from Ollie,
 * and one link to full papers. Everything shown comes from the student's own practice.
 */

/** Questions a day the ring measures today against. */
export const DAILY_QUESTIONS = 30;
/** Questions in one topic drill. */
const DRILL_QUESTIONS = 5;

interface PlanItem {
  key: string;
  /** Roughly how long it takes, for the total under the title. */
  minutes: number;
  /** Its illustrated icon (components/ui/ArtIcon). */
  art: ArtName;
  title: string;
  /** The short line beside or under it: how long, or how many questions. */
  detail: string;
  go: Href;
}

const BAND = {
  strong: { tone: 'mint', ink: 'mintInk', label: 'practiceNext.strong' },
  getting: { tone: 'gold', ink: 'goldInk', label: 'practiceNext.getting' },
  weak: { tone: 'rose', ink: 'roseInk', label: 'practiceNext.weak' },
} as const;
/** Tile colours for the topic rows, taken in turn so neighbours differ. */
const TOPIC_TONES: Tone[] = ['blue', 'violet', 'pink', 'teal', 'orange'];

export function PracticeNext() {
  const t = useT();
  const p = kp();
  const router = useRouter();
  const { streak } = useProgress();
  const profile = useAcademicProfile();
  const centre = useExamCentre();
  const revision = useRevisionSummary();
  const mistakeItems = useMistakesStore((m) => m.items);
  const today = useUserStore((s) => s.daily[dayKey()]?.questions ?? 0);
  const r = useReadiness();
  const mistakes = useMemo(() => resolveMistakes(profile.path, mistakeItems).length, [profile.path, mistakeItems]);

  const plan: PlanItem[] = [];
  if (revision.due > 0 || revision.fresh > 0) {
    const n = revision.due || revision.fresh;
    const minutes = Math.max(2, Math.round(n * 0.5));
    plan.push({ key: 'review', minutes, art: 'review-cards', title: t('practiceNext.planReview', { n }), detail: t('practiceNext.minutes', { n: minutes }), go: '/revise' });
  }
  if (mistakes > 0) {
    const n = Math.min(mistakes, 10);
    const minutes = Math.max(2, Math.round(n * 1.25));
    plan.push({ key: 'mistakes', minutes, art: 'mistakes', title: t('practiceNext.planMistakes', { n }), detail: t('practiceNext.minutes', { n: minutes }), go: { pathname: '/quiz', params: { mode: 'mistakes' } } });
  }
  if (r.pick) plan.push({ key: 'drill', minutes: DRILL_QUESTIONS, art: 'drill', title: t('practiceNext.planDrill', { topic: r.pick.topic }), detail: t('px.qs', { n: DRILL_QUESTIONS }), go: { pathname: '/practice-topic', params: { subject: r.pick.subjectId, topic: r.pick.topic } } });

  const left = Math.max(0, DAILY_QUESTIONS - today);
  const countLine = t('practiceNext.todayCount', { n: today, goal: DAILY_QUESTIONS });
  const planMinutes = plan.reduce((n, item) => n + item.minutes, 0);
  // "All caught up" only once today's goal is done, never beside 0 of 30. With nothing waiting, a quick drill starts the day.
  const title = left === 0 ? t('practiceNext.caughtUp') : plan.length ? (left === 1 ? t('px.toGoalOne') : t('px.toGoal', { n: left })) : today === 0 ? t('px.startDrill') : countLine;
  const sub = left === 0 ? t('px.goalDone') : plan.length ? t('px.fastest', { n: planMinutes }) : today === 0 ? t('px.startDrillBody') : left === 1 ? t('px.leftOne') : t('px.left', { n: left });
  const startLabel = plan.length ? t(plan[0].key === 'review' ? 'px.startCards' : plan[0].key === 'mistakes' ? 'px.startMistakes' : 'px.startTheDrill') : t('px.startADrill');
  const go = (href: Href) => {
    haptic.tap();
    router.push(href);
  };

  return (
    <Screen bottomPad={24}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 16 }}>
        <Row gap={10} style={{ minHeight: 56 }}>
          <Col f1>
            <T k="h1" accessibilityRole="header">
              {t('practice.homeTitle')}
            </T>
            <T k="sm" color={p.sub}>
              {t('practiceNext.sub')}
            </T>
          </Col>
          <View accessible accessibilityLabel={t('px.streak', { n: streak })} style={{ height: 44, paddingHorizontal: 14, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line }}>
            <Ms name="local_fire_department" size={20} color={K.orange} fill />
            <T k="lbl" size={14} lh={18} w="900">
              {streak}
            </T>
          </View>
        </Row>

        <Rise>
          <Hero style={{ gap: 14 }}>
            <Row gap={14}>
              <Ring size="md" value={Math.round((Math.min(today, DAILY_QUESTIONS) / DAILY_QUESTIONS) * 100)} color={K.gold} track="rgba(255,255,255,0.18)" hole={p.hero} accessibilityLabel={countLine}>
                <T k="num" color="#ffffff">
                  {today}
                </T>
                <T k="tag" color={p.heroSub}>
                  {t('px.of', { goal: DAILY_QUESTIONS })}
                </T>
              </Ring>
              <Col gap={4} f1>
                <T k="tag" color={K.gold}>
                  {t('practiceNext.today')}
                </T>
                <T k="h2" color="#ffffff" accessibilityRole="header">
                  {title}
                </T>
                <T k="sm" color={p.heroSub}>
                  {sub}
                </T>
              </Col>
            </Row>
            {plan.length ? (
              <View style={{ gap: 8 }}>
                {plan.map((item, i) => (
                  <PlanRow key={item.key} item={item} first={i === 0} onPress={() => go(item.go)} />
                ))}
              </View>
            ) : null}
            {left > 0 ? <Btn tone="gold" label={startLabel} trailingIcon="arrow_forward" onPress={() => router.push(plan.length ? plan[0].go : '/practice-topic')} /> : null}
          </Hero>
        </Rise>

        <Col gap={10}>
          <Sect title={t('px.power')} />
          <Grid cols={3}>
            <Power art="review-cards" ink={p.violetInk} title={t('practice.reviewTitle')} detail={revision.due ? t('practice.due', { n: revision.due }) : revision.fresh ? t('practice.newCards', { n: revision.fresh }) : revision.total ? t('practice.caughtUp') : t('practice.learnFirst')} onPress={() => go('/revise')} delay={60} />
            <Power art="mistakes" ink={mistakes ? p.roseInk : p.mintInk} title={t('practiceNext.quickMistakes')} detail={mistakes ? t('practice.toFix', { n: mistakes }) : t('practice.allClear')} onPress={() => go('/mistakes')} delay={120} />
            <Power art="drill" ink={p.primary} title={t('practice.card')} detail={t('px.fiveQuestions')} onPress={() => go('/practice-topic')} delay={180} />
          </Grid>
        </Col>

        <Col gap={10}>
          <Sect title={t('px.topics')} right={<LinkBtn label={t('px.practiseOne')} onPress={() => go('/practice-topic')} />} />
          {r.topics.length === 0 ? (
            <KCard tight flat>
              <T k="sm" color={p.sub}>
                {t('practiceNext.topicsEmpty')}
              </T>
            </KCard>
          ) : (
            <List>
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
                    <SubjectTile size="sm" subjectId={x.subjectId} tone={TOPIC_TONES[i % TOPIC_TONES.length]} fallback="target" />
                    <Col gap={6} f1>
                      <Row between gap={8}>
                        <T w="800" numberOfLines={1} style={{ flexShrink: 1 }}>
                          {x.topic}
                        </T>
                        <T k="tag" color={p[look.ink]}>
                          {t(look.label)}
                        </T>
                      </Row>
                      <Bar thin tone={look.tone} value={Math.max(3, pct)} />
                    </Col>
                  </RowI>
                );
              })}
            </List>
          )}
        </Col>

        <Col gap={10}>
          <Sect title={t('px.stuck')} />
          <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => go('/tutor')} accessibilityLabel={`${t('practice.ollieTitle')}. ${t('px.askHow')}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Av source={images.mascotAvatar} />
            <Col f1>
              <T w="900" color={p.violetInk}>
                {t('practice.ollieTitle')}
              </T>
              <T k="sm" color={p.sub}>
                {t('px.askHow')}
              </T>
            </Col>
            <Ms name="chevron_right" color={p.violetInk} />
          </KCard>
        </Col>

        <KCard onPress={() => router.navigate('/past-questions')} accessibilityLabel={`${t('practiceNext.fullPaper')} ${centre ? t('px.openCentre') : t('px.openPapers')}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image source={images.boss} contentFit="contain" style={{ width: 64, height: 64 }} />
          <Col f1>
            <T k="tag" color={p.primary}>
              {t('px.bossTag')}
            </T>
            <T w="800">{t('practiceNext.fullPaper')}</T>
            <T k="sm" color={p.sub}>
              {centre ? t('px.openCentre') : t('px.openPapers')}
            </T>
          </Col>
          <Ms name="arrow_forward" color={p.primary} />
        </KCard>
      </View>
    </Screen>
  );
}

/** One line of today's plan inside the hero; the first one is lit up and carries the NEXT UP pill. */
function PlanRow({ item, first, onPress }: { item: { art: ArtName; title: string; detail: string }; first: boolean; onPress: () => void }) {
  const p = kp();
  const t = useT();
  const { pressed, ...press } = usePressed();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.detail}`}
      onPress={onPress}
      {...press}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: first || pressed ? 'rgba(255,255,255,0.12)' : 'transparent' }}
    >
      <ArtIcon name={item.art} size={first ? 40 : 32} />
      {first ? (
        <Col f1>
          <T w="800" color="#ffffff">
            {item.title}
          </T>
          <T k="sm" color={p.heroSub}>
            {item.detail}
          </T>
        </Col>
      ) : (
        <T w="700" color="#ffffff" style={{ flex: 1, minWidth: 0 }}>
          {item.title}
        </T>
      )}
      {first ? (
        <KPill fill="gold" label={t('px.nextUp')} />
      ) : (
        <T k="tag" color={p.heroSub}>
          {item.detail}
        </T>
      )}
    </Pressable>
  );
}

/** One quick way to practise: a tinted icon, its name, and what is waiting there. */
function Power({ art, ink, title, detail, onPress, delay }: { art: ArtName; ink: string; title: string; detail: string; onPress: () => void; delay: number }) {
  return (
    <Rise delay={delay}>
      <KCard tight onPress={onPress} accessibilityLabel={`${title}. ${detail}`} style={{ gap: 8, minHeight: 116 }}>
        <ArtIcon name={art} size={48} />
        <T k="lbl">{title}</T>
        <T k="tag" color={ink}>
          {detail}
        </T>
      </KCard>
    </Rise>
  );
}

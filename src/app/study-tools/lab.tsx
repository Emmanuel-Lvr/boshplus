import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { Bar, Bob, Btn, Col, Grid, Hero, Ico, K, KCard, KPill, LinkBtn, List, Note, Rise, Row, RowI, Sect, T, kp, type Tone } from '@/components/kit';
import { Stars, useLab, useStreak } from '@/components/studytools/lab';
import { ToolScreen } from '@/components/studytools/parts';
import { labRankArt } from '@/studytools/game/rank-art';
import { haptic } from '@/lib/haptics';
import {
  badgeProgress,
  BADGES,
  BADGE_XP,
  CHEST_XP,
  collections,
  DISCOVERY_TOTAL,
  MAX_TRIAL_XP,
  questCount,
  questsFinished,
  RANKS,
  trialStars,
  TRIAL_LENGTH,
  type BadgeDef,
  type Collection,
  type QuestDef,
} from '@/studytools/game/lab';
import { useLabStore } from '@/studytools/game/store';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';

/** Each daily quest shows the picture of the tool it sends the student to. */
/** The collection rows' pictures: the tool each collection is found in. */
const COLLECTION_ART: Record<string, ArtName | undefined> = { tools: 'study-tools', elements: 'periodic-table', formulas: 'formulas', units: 'unit-converter' };
const QUEST_ART: Record<string, ArtName | undefined> = { trial: 'daily-trial', calc: 'calculator', element: 'periodic-table', convert: 'unit-converter', formula: 'formulas', balance: 'chemistry', molar: 'chemistry', plot: 'graph', solve: 'code' };

const COLLECTION_TONE: Record<Collection['id'], Tone> = { tools: 'blue', elements: 'pink', formulas: 'gold', units: 'cyan' };
const COLLECTION_BAR: Record<Collection['id'], 'blue' | 'gold' | 'mint' | 'violet' | 'orange' | 'rose'> = { tools: 'blue', elements: 'rose', formulas: 'gold', units: 'mint' };

function QuestRow({ quest, count, last, onOpen }: { quest: QuestDef; count: number; last: boolean; onOpen: () => void }) {
  const p = kp();
  const done = count >= quest.target;
  return (
    <RowI
      last={last}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${quest.title}, ${count} of ${quest.target}${done ? ', done' : ''}`}
    >
      {done ? <Ico size="sm" icon="check" fill="mint" /> : QUEST_ART[quest.id] ? <ArtIcon name={QUEST_ART[quest.id]!} size={40} /> : <Ico size="sm" icon={quest.icon} tone="gold" iconFill={false} />}
      <Col gap={4} f1>
        <T k="b" w="800" numberOfLines={1}>
          {quest.title}
        </T>
        {done ? (
          <T k="sm" color={p.sub}>
            Done
          </T>
        ) : (
          <Bar thin tone="gold" value={(count / quest.target) * 100} />
        )}
      </Col>
      <T k="lbl" color={done ? p.mintInk : p.sub}>
        {count}/{quest.target}
      </T>
    </RowI>
  );
}

/**
 * The badges' medals (assets/images/lab-badges): full colour once earned, a faded grey copy of the same medal until then.
 * Every badge has its medal; a badge added later without one keeps its icon.
 */
const BADGE_ART: Record<string, { on: number; off: number } | undefined> = {
  'code-champion': { on: require('../../../assets/images/lab-badges/code-champion.webp'), off: require('../../../assets/images/lab-badges/code-champion-locked.webp') },
  'steady-focus': { on: require('../../../assets/images/lab-badges/steady-focus.webp'), off: require('../../../assets/images/lab-badges/steady-focus-locked.webp') },
  'deep-focus': { on: require('../../../assets/images/lab-badges/deep-focus.webp'), off: require('../../../assets/images/lab-badges/deep-focus-locked.webp') },
  'trial-rookie': { on: require('../../../assets/images/lab-badges/trial-rookie.webp'), off: require('../../../assets/images/lab-badges/trial-rookie-locked.webp') },
  'perfect-score': { on: require('../../../assets/images/lab-badges/perfect-score.webp'), off: require('../../../assets/images/lab-badges/perfect-score-locked.webp') },
  'lab-regular': { on: require('../../../assets/images/lab-badges/lab-regular.webp'), off: require('../../../assets/images/lab-badges/lab-regular-locked.webp') },
  'balancer': { on: require('../../../assets/images/lab-badges/balancer.webp'), off: require('../../../assets/images/lab-badges/balancer-locked.webp') },
  'element-collector': { on: require('../../../assets/images/lab-badges/element-collector.webp'), off: require('../../../assets/images/lab-badges/element-collector-locked.webp') },
  'element-hunter': { on: require('../../../assets/images/lab-badges/element-hunter.webp'), off: require('../../../assets/images/lab-badges/element-hunter-locked.webp') },
  'first-spark': { on: require('../../../assets/images/lab-badges/first-spark.webp'), off: require('../../../assets/images/lab-badges/first-spark-locked.webp') },
  'formula-fan': { on: require('../../../assets/images/lab-badges/formula-fan.webp'), off: require('../../../assets/images/lab-badges/formula-fan-locked.webp') },
  'formula-vault': { on: require('../../../assets/images/lab-badges/formula-vault.webp'), off: require('../../../assets/images/lab-badges/formula-vault-locked.webp') },
  'mole-master': { on: require('../../../assets/images/lab-badges/mole-master.webp'), off: require('../../../assets/images/lab-badges/mole-master-locked.webp') },
  'number-cruncher': { on: require('../../../assets/images/lab-badges/number-cruncher.webp'), off: require('../../../assets/images/lab-badges/number-cruncher-locked.webp') },
  'periodic-pro': { on: require('../../../assets/images/lab-badges/periodic-pro.webp'), off: require('../../../assets/images/lab-badges/periodic-pro-locked.webp') },
  'plotter': { on: require('../../../assets/images/lab-badges/plotter.webp'), off: require('../../../assets/images/lab-badges/plotter-locked.webp') },
  'problem-solver': { on: require('../../../assets/images/lab-badges/problem-solver.webp'), off: require('../../../assets/images/lab-badges/problem-solver-locked.webp') },
  'toolbox-tour': { on: require('../../../assets/images/lab-badges/toolbox-tour.webp'), off: require('../../../assets/images/lab-badges/toolbox-tour-locked.webp') },
  'unit-hopper': { on: require('../../../assets/images/lab-badges/unit-hopper.webp'), off: require('../../../assets/images/lab-badges/unit-hopper-locked.webp') },
  'unit-master': { on: require('../../../assets/images/lab-badges/unit-master.webp'), off: require('../../../assets/images/lab-badges/unit-master-locked.webp') },
};

function BadgeTile({ badge, have, unlocked }: { badge: BadgeDef; have: number; unlocked: boolean }) {
  const p = kp();
  return (
    <KCard tight lock={!unlocked} style={{ alignItems: 'center', gap: 6 }}>
      <View accessible accessibilityLabel={unlocked ? `${badge.title}, earned. ${badge.hint}.` : `${badge.title}, locked. ${badge.hint}. ${have} of ${badge.need}.`} style={{ alignItems: 'center', gap: 6 }}>
        {BADGE_ART[badge.id] ? (
          <Image source={unlocked ? BADGE_ART[badge.id]!.on : BADGE_ART[badge.id]!.off} contentFit="contain" style={{ width: 56, height: 56 }} accessible={false} accessibilityIgnoresInvertColors />
        ) : unlocked ? (
          <Ico round icon={badge.icon} fill="gold" />
        ) : (
          <Ico round icon="lock" tone="grey" iconFill={false} />
        )}
        <T k="lbl" center numberOfLines={2} color={unlocked ? p.text : p.mute}>
          {badge.title}
        </T>
        <T k="tag" center numberOfLines={2} color={unlocked ? p.mintInk : p.mute} style={unlocked ? undefined : { textTransform: 'none', letterSpacing: 0 }}>
          {unlocked ? 'Earned' : `${have}/${badge.need} · ${badge.hint}`}
        </T>
      </View>
    </KCard>
  );
}

/** The student's whole Lab: rank, Daily Trial, today's quests and chest, collections, badges. */
export default function LabScreen() {
  const router = useRouter();
  const p = kp();
  const { state, day, quests, rank, allDone } = useLab();
  const streak = useStreak();
  const openChest = useLabStore((s) => s.openChest);
  const opened = day.chestOpened;
  const finished = questsFinished(day, quests);
  const unlocked = BADGES.filter((b) => state.badges[b.id] !== undefined).length;
  const toNext = rank.next ? Math.max(0, rank.next.at - rank.have) : 0;
  const art = labRankArt(rank.rank.name);
  const nextArt = rank.next ? labRankArt(rank.next.name) : undefined;
  // Earned first, then the closest to being earned.
  const badges = [...BADGES].sort((a, b) => {
    const ea = state.badges[a.id] !== undefined ? 1 : 0;
    const eb = state.badges[b.id] !== undefined ? 1 : 0;
    return eb - ea || badgeProgress(state, b) / b.need - badgeProgress(state, a) / a.need;
  });
  const [allBadges, setAllBadges] = useState(false);
  const shownBadges = allBadges ? badges : badges.slice(0, 6);

  return (
    <ToolScreen title="Your Lab" subtitle="Rank, quests and badges" fallback="/study-tools">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Rise>
          <Hero style={{ gap: 12 }}>
            <Row gap={14}>
              <Bob>
                <Image source={art ?? images.mascot} contentFit="contain" style={{ width: 88, height: 88 }} accessibilityLabel={`Rank picture: ${rank.rank.name}`} />
              </Bob>
              <Col gap={2} f1>
                <T k="tag" color={K.gold}>
                  Lab rank {rank.index + 1} of {RANKS.length}
                </T>
                <T k="h1" color="#fff" numberOfLines={1} accessibilityRole="header">
                  {rank.rank.name}
                </T>
                <T k="sm" color="#c9ceff">
                  {rank.next ? `${toNext} more ${toNext === 1 ? 'discovery' : 'discoveries'} to reach ${rank.next.name}` : 'You reached the top rank. Professor!'}
                </T>
              </Col>
              {nextArt ? <Image source={nextArt} contentFit="contain" style={{ width: 44, height: 44, opacity: 0.55 }} accessibilityLabel={`Next rank: ${rank.next?.name}`} /> : null}
            </Row>
            <Bar thick tone="gold" value={rank.pct} track="rgba(255,255,255,0.18)" accessibilityLabel={`${rank.pct}% of the way to the next rank`} />
            <Grid cols={3}>
              {[
                [`${rank.have}`, 'Discoveries'],
                [`${streak}`, 'Day streak'],
                [`${unlocked} of ${BADGES.length}`, 'Badges'],
              ].map(([value, label]) => (
                <View key={label} accessible accessibilityLabel={`${value} ${label}`} style={{ alignItems: 'center' }}>
                  <T k="num" color="#fff">
                    {value}
                  </T>
                  <T k="tag" color="#c9ceff">
                    {label}
                  </T>
                </View>
              ))}
            </Grid>
          </Hero>
        </Rise>

        <KCard borderColor={K.gold} lipColor="#E0A800" style={{ gap: 12 }}>
          <Row gap={12}>
            <ArtIcon name="daily-trial" size={56} />
            <Col gap={2} f1>
              <T k="h3">Daily Trial</T>
              {day.trialDone ? (
                <Row gap={6}>
                  <Stars count={trialStars(day.trialScore)} size={16} />
                  <T k="sm" color={p.sub}>
                    {day.trialScore}/{TRIAL_LENGTH} today · best {state.bestTrial}/{TRIAL_LENGTH}
                  </T>
                </Row>
              ) : (
                <T k="sm" color={p.sub}>
                  {TRIAL_LENGTH} quick questions. The first one each day pays XP and keeps your streak going.
                </T>
              )}
            </Col>
          </Row>
          <Btn tone={day.trialDone ? 'soft' : 'gold'} label={day.trialDone ? 'Practise again (no XP)' : `Play today’s trial (up to +${MAX_TRIAL_XP} XP)`} onPress={() => router.push('/study-tools/trial')} />
        </KCard>

        <Col gap={10}>
          <Sect title="Today’s Quests" right={<KPill upper tone={finished === quests.length ? 'mint' : 'gold'} label={`${finished} of ${quests.length} done`} />} />
          <List>
            {quests.map((q, i) => (
              <QuestRow key={q.id} quest={q} count={questCount(day, q)} last={i === quests.length - 1} onOpen={() => router.push(q.href)} />
            ))}
          </List>
        </Col>

        <KCard borderColor={allDone && !opened ? K.gold : undefined} lipColor={allDone && !opened ? '#E0A800' : undefined} bg={allDone && !opened ? p.goldBg : undefined}>
          <Row gap={12}>
            <Wiggle on={allDone && !opened}>
              <Image source={images.chest} contentFit="contain" style={{ width: 80, height: 80, opacity: allDone || opened ? 1 : 0.6 }} accessibilityIgnoresInvertColors />
            </Wiggle>
            <Col gap={6} f1>
              <T k="h3">{opened ? 'Chest opened' : allDone ? 'Your chest is ready!' : 'Quest Chest'}</T>
              <T k="sm" color={p.sub}>
                {opened ? `You got +${CHEST_XP} XP today. New quests tomorrow.` : allDone ? `Open it for +${CHEST_XP} XP.` : `Finish all ${quests.length} quests today and the chest opens. +${CHEST_XP} XP.`}
              </T>
              {opened ? null : allDone ? (
                <Btn sm tone="gold" icon="redeem" label="Open" onPress={() => openChest()} style={{ alignSelf: 'flex-start', paddingHorizontal: 18 }} />
              ) : (
                <Btn sm tone="off" icon="lock" label="Open" disabled style={{ alignSelf: 'flex-start', paddingHorizontal: 18 }} />
              )}
            </Col>
          </Row>
        </KCard>

        <Col gap={10}>
          <Sect title="Collections" />
          <Grid cols={2}>
            {collections(state).map((c) => (
              <KCard
                key={c.id}
                tight
                style={{ gap: 8 }}
                onPress={() => {
                  haptic.tap();
                  router.push(c.href);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${c.title}: ${c.have} of ${c.total}`}
              >
                <Row between>
                  {COLLECTION_ART[c.id] ? <ArtIcon name={COLLECTION_ART[c.id]!} size={36} /> : <Ico size="sm" icon={c.icon} tone={COLLECTION_TONE[c.id]} />}
                  <T k="lbl">
                    {c.have} / {c.total}
                  </T>
                </Row>
                <T k="b" w="800" numberOfLines={1}>
                  {c.title}
                </T>
                <Bar thin tone={COLLECTION_BAR[c.id]} value={(c.have / c.total) * 100} />
              </KCard>
            ))}
          </Grid>
        </Col>

        <Col gap={10}>
          <Sect
            title="Badges"
            right={
              <T k="tag" color={p.sub}>
                {unlocked} of {BADGES.length}
              </T>
            }
          />
          <Grid cols={3}>
            {shownBadges.map((b) => (
              <BadgeTile key={b.id} badge={b} have={badgeProgress(state, b)} unlocked={state.badges[b.id] !== undefined} />
            ))}
          </Grid>
          {badges.length > 6 ? <LinkBtn center label={allBadges ? 'Show fewer' : `See all ${badges.length} badges`} trailingIcon={allBadges ? 'expand_less' : 'expand_more'} onPress={() => setAllBadges((v) => !v)} /> : null}
        </Col>

        <Note icon="info">{`A discovery is anything new you open in a tool: an element, a formula, a unit type, a tool. Each one counts once. Each badge gives +${BADGE_XP} XP, once.`}</Note>
        <T k="sm" color={p.mute} center>
          {rank.have} of {DISCOVERY_TOTAL} discoveries · {state.totals.trial} trials played · {state.perfectTrials} flawless
        </T>
      </Col>
    </ToolScreen>
  );
}

/** A gentle rocking while the chest is ready to open (still when the phone asks for less motion). */
function Wiggle({ on, children }: { on: boolean; children: ReactNode }) {
  const calm = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (on && !calm) turn.value = withRepeat(withSequence(withTiming(-8, { duration: 450 }), withTiming(8, { duration: 900 }), withTiming(0, { duration: 450 })), -1, false);
    else turn.value = 0;
  }, [on, calm, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

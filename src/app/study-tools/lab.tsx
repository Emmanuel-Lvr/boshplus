import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { images } from '@/assets';
import { Col, Grid, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useLab } from '@/components/studytools/lab';
import { QuestChest } from '@/components/tools/Chest';
import { QuestCard } from '@/components/tools/Quests';
import { Head, LinkRow, Quiet, ToolPage, toolInk } from '@/components/tools/ToolKit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { BADGE_ART } from '@/studytools/game/badge-art';
import { badgeHint, badgeProgress, BADGES, badgeTitle, CHEST_XP, collections, MAX_TRIAL_XP, questsFinished, rankName, RANKS, TRIAL_LENGTH, type BadgeDef, type Collection } from '@/studytools/game/lab';
import { labRankArt } from '@/studytools/game/rank-art';
import { useLabStore } from '@/studytools/game/store';

const COLLECTION_ART: Record<Collection['id'], ArtName> = { tools: 'study-tools', elements: 'periodic-table', formulas: 'formulas', units: 'unit-converter' };
const ORDER: readonly Collection['id'][] = ['elements', 'formulas', 'units', 'tools'];
/** Badges shown before "See all". */
const FIRST_BADGES = 6;

const RING = 2 * Math.PI * 56;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The rank's picture inside a gold ring that fills to how far the next rank is. */
function RankRing({ pct, art }: { pct: number; art: number | undefined }) {
  const calm = useReducedMotion();
  const to = Math.max(0, Math.min(1, pct / 100));
  const v = useSharedValue(calm ? to : 0);
  useEffect(() => {
    v.value = calm ? to : withDelay(200, withTiming(to, { duration: 1000, easing: Easing.out(Easing.cubic) }));
  }, [calm, to, v]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: RING * (1 - v.value) }));
  return (
    <View style={{ width: 124, height: 124, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={124} height={124} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={62} cy={62} r={56} fill="none" stroke="#6a3be8" strokeWidth={9} />
        {to > 0 ? <AnimatedCircle cx={62} cy={62} r={56} fill="none" stroke="#FFC93C" strokeWidth={9} strokeLinecap="round" strokeDasharray={`${RING} ${RING}`} animatedProps={props} /> : null}
      </Svg>
      <Image source={art ?? images.mascotAvatar} contentFit="contain" style={{ width: 92, height: 92 }} accessible={false} accessibilityIgnoresInvertColors />
    </View>
  );
}

/** A collection: its picture, how many of how many, a bar. Opens the tool it is found in. */
function CollectionCard({ item, onPress }: { item: Collection; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const title = t(`tl.col.${item.id}`);
  const count = t('tl.nOf', { n: item.have, total: item.total });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${count}`}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ flex: 1, marginBottom: 4 }}
    >
      {({ pressed }) => (
        <View style={[{ borderRadius: 20, padding: 12, gap: 6, backgroundColor: p.card }, pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: `0 4px 0 0 ${s.lip}` }]}>
          <Row gap={8} style={{ minHeight: 40 }}>
            <ArtIcon name={COLLECTION_ART[item.id]} size={34} />
            <T size={15} lh={19} w="900" numberOfLines={2} style={{ flex: 1 }}>
              {title}
            </T>
          </Row>
          <T size={14} lh={19} w="700" color={p.sub}>
            {count}
          </T>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: s.track, overflow: 'hidden' }}>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: '#7c4dff', width: `${item.have === 0 ? 0 : Math.max(6, (100 * item.have) / item.total)}%` }} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

function BadgeTile({ badge, have, earned }: { badge: BadgeDef; have: number; earned: boolean }) {
  const t = useT();
  const p = kp();
  const title = badgeTitle(badge, t);
  const hint = badgeHint(badge, t);
  const art = BADGE_ART[badge.id];
  return (
    <View accessible accessibilityLabel={earned ? t('tl.lab.badgeOn', { title, hint }) : t('tl.lab.badgeOff', { title, hint, n: have, total: badge.need })} style={{ flex: 1, alignItems: 'center', gap: 4, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 6, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
      {art ? <Image source={earned ? art.on : art.off} contentFit="contain" style={{ width: 58, height: 58 }} accessible={false} accessibilityIgnoresInvertColors /> : <ArtIcon name="ui-trophy" size={52} />}
      <T size={14} lh={18} w="900" center numberOfLines={2}>
        {title}
      </T>
      <T size={13} lh={17} w="700" center color={p.sub} numberOfLines={3}>
        {earned ? t('tl.lab.earned') : `${hint} (${have}/${badge.need})`}
      </T>
    </View>
  );
}

/** The student's whole Lab: rank, today's quests and their chest, everything discovered, badges. */
export default function LabScreen() {
  const router = useRouter();
  const t = useT();
  const c = toolInk();
  const { state, day, quests, rank, allDone } = useLab();
  const openChest = useLabStore((s) => s.openChest);
  const opened = day.chestOpened;
  const unlocked = BADGES.filter((b) => state.badges[b.id] !== undefined).length;
  const toNext = rank.next ? Math.max(0, rank.next.at - rank.have) : 0;
  const name = rankName(rank.index, t);
  // Earned first, then the closest to being earned.
  const badges = [...BADGES].sort((a, b) => {
    const ea = state.badges[a.id] !== undefined ? 1 : 0;
    const eb = state.badges[b.id] !== undefined ? 1 : 0;
    return eb - ea || badgeProgress(state, b) / b.need - badgeProgress(state, a) / a.need;
  });
  const [all, setAll] = useState(false);
  const cards = collections(state);
  const chestState = opened ? 'open' : allDone ? 'ready' : 'shut';
  const chestTitle = opened ? t('tl.lab.chestGot', { n: CHEST_XP }) : allDone ? t('tl.lab.chestReady') : t('tl.lab.chest');
  const chestNote = opened ? t('tl.lab.chestTomorrow') : allDone ? t('tl.lab.chestTap') : t('tl.lab.chestFinish', { n: quests.length });

  return (
    <ToolPage title={t('tl.lab.title')}>
      <Col gap={22}>
        <View style={{ borderRadius: 24, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: '#7c4dff', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6' }}>
          <RankRing pct={rank.next ? rank.pct : 100} art={labRankArt(rank.rank.name)} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={15} lh={20} w="800" color="#ffffff">
              {t('tl.lab.rankOf', { n: rank.index + 1, total: RANKS.length })}
            </T>
            <T size={27} lh={33} w="900" color="#ffffff" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
              {name}
            </T>
            <T size={15} lh={21} w="700" color="#ffffff" style={{ marginTop: 4 }}>
              {rank.next ? t(toNext === 1 ? 'tl.lab.toNextOne' : 'tl.lab.toNext', { n: toNext, rank: rankName(rank.index + 1, t) }) : t('tl.lab.top')}
            </T>
          </View>
        </View>

        <Col gap={14}>
          <Col gap={8}>
            <Head title={t('tl.wall.quests')} right={t('tl.nOf', { n: questsFinished(day, quests), total: quests.length })} />
            <QuestCard day={day} quests={quests} onOpen={(q) => router.push(q.href)} />
          </Col>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={allDone && !opened ? t('tl.lab.chestOpen') : `${chestTitle}. ${chestNote}`}
            accessibilityState={{ disabled: !allDone || opened }}
            disabled={!allDone || opened}
            onPress={() => openChest()}
            style={{ marginBottom: 4 }}
          >
            {({ pressed }) => (
              <View style={[{ borderRadius: 20, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.goldBg }, pressed ? { transform: [{ translateY: 4 }] } : { boxShadow: `0 4px 0 0 ${c.goldLip}` }]}>
                <QuestChest state={chestState} />
                <View accessibilityLiveRegion="polite" style={{ flex: 1, minWidth: 0 }}>
                  <T size={17} lh={22} w="900" color={c.goldInk}>
                    {chestTitle}
                  </T>
                  <T size={14} lh={19} w="700" color={c.goldInk}>
                    {chestNote}
                  </T>
                </View>
              </View>
            )}
          </Pressable>
          <LinkRow
            art="daily-trial"
            title={t('tl.wall.trial')}
            note={day.trialDone ? t('tl.wall.trialDone', { n: day.trialScore, total: TRIAL_LENGTH }) : t('tl.wall.trialNote', { n: TRIAL_LENGTH, xp: MAX_TRIAL_XP })}
            onPress={() => router.push('/study-tools/trial')}
          />
        </Col>

        <Col gap={8}>
          <Head title={t('tl.lab.discoveries')} right={String(rank.have)} />
          <Grid cols={2} gap={12}>
            {ORDER.map((id) => {
              const item = cards.find((x) => x.id === id)!;
              return <CollectionCard key={id} item={item} onPress={() => router.push(item.href)} />;
            })}
          </Grid>
          <T size={14} lh={20} w="700" color={kp().sub}>
            {t('tl.lab.discoveriesNote')}
          </T>
        </Col>

        <Col gap={8}>
          <Head title={t('tl.lab.badges')} right={t('tl.nOf', { n: unlocked, total: BADGES.length })} />
          <Grid cols={2} gap={12}>
            {(all ? badges : badges.slice(0, FIRST_BADGES)).map((b) => (
              <BadgeTile key={b.id} badge={b} have={Math.min(b.need, badgeProgress(state, b))} earned={state.badges[b.id] !== undefined} />
            ))}
          </Grid>
          {badges.length > FIRST_BADGES ? <Quiet label={all ? t('tl.lab.fewer') : t('tl.lab.allBadges', { n: badges.length })} icon={all ? 'expand_less' : 'expand_more'} onPress={() => setAll((v) => !v)} /> : null}
        </Col>
      </Col>
    </ToolPage>
  );
}

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import { images } from '@/assets';
import { BadgeMoment, ChestMoment, type MomentBadge } from '@/components/moments/LabMoments';
import { useMayPlay } from '@/components/moments/kit';
import { ICON_ART, type ArtName } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { DropIn, PopIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { dayKey, liveStreak } from '@/lib/progress';
import { playEvent } from '@/lib/sounds';
import { useUserStore } from '@/store/user';
import { BADGE_ART, labBadgeArt } from '@/studytools/game/badge-art';
import { BADGES, CHEST_XP, dayFor, discoveries, getBadge, questsFinished, questsFor, rankFor, type Celebration } from '@/studytools/game/lab';
import { labRankArt } from '@/studytools/game/rank-art';
import { labStateOf, useLabStore } from '@/studytools/game/store';
import { colors, game } from '@/theme';

/** Everything the Lab screens need about today, worked out from the saved state. */
export function useLab() {
  const store = useLabStore();
  const state = labStateOf(store);
  const today = dayKey();
  const day = dayFor(state, today);
  const quests = questsFor(today);
  return { state, today, day, quests, rank: rankFor(discoveries(state)), allDone: questsFinished(day, quests) === quests.length };
}

/** The streak the student has on the Home screen (a trial counts towards it, a calculation does not). */
export function useStreak(): number {
  return useUserStore((s) => liveStreak(s.streak, s.lastActive, dayKey(), s.frozenDays));
}

/* ------------------------------------------------------------------ toasts */

const TOAST_TONE: Record<Celebration['kind'], { bg: string; fg: string }> = {
  discovery: { bg: colors['primary-fixed'], fg: colors.primary },
  quest: { bg: 'rgba(34,197,94,0.18)', fg: game['mint-edge'] },
  'chest-ready': { bg: 'rgba(255,201,60,0.3)', fg: game['yellow-edge'] },
  chest: { bg: 'rgba(255,201,60,0.3)', fg: game['yellow-edge'] },
  badge: { bg: colors['tertiary-fixed'], fg: colors.tertiary },
  rank: { bg: colors['tertiary-fixed'], fg: colors.tertiary },
  level: { bg: 'rgba(255,143,31,0.2)', fg: game['orange-edge'] },
};

/** The app's own picture for what a Lab cheer is about (a tool, an element, a badge, a rank…), or undefined to keep its icon. */
export function celebrationPicture(c: Pick<Celebration, 'kind' | 'about'>): number | undefined {
  const about = c.about ?? '';
  if (about.startsWith('tool:')) {
    const id = about.slice(5);
    return id === 'practical' ? PRACTICAL_ART : ICON_ART[id as ArtName];
  }
  if (about.startsWith('badge:')) return labBadgeArt(about.slice(6));
  if (about.startsWith('rank:')) return labRankArt(about.slice(5));
  if (about === 'element') return ICON_ART['periodic-table'];
  if (about === 'formula') return ICON_ART.formulas;
  if (about === 'unit') return ICON_ART['unit-converter'];
  if (c.kind === 'quest') return ICON_ART['quest-done'];
  if (c.kind === 'chest' || c.kind === 'chest-ready') return images.chest;
  if (c.kind === 'level') return images.levelBadge;
  return undefined;
}

const PRACTICAL_ART: number = require('../../../assets/images/lab-tiles/lab-tile-practical.webp');

/**
 * Shows what the Lab just noticed (a new element, a finished quest, a badge) as a small card that drops in at the top of
 * whichever tool is open, one at a time. Mounted once in the Study Tools layout.
 */
export function LabToastHost() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const current = useLabStore((s) => s.celebrations[0]);
  const following = useLabStore((s) => s.celebrations[1]);
  const dismiss = useLabStore((s) => s.dismissCelebration);
  const id = current?.id;
  const kind = current?.kind;
  // A chest or a badge gets its full-screen moment (canvas "BoshPlus app animations", boards 5 and 6) instead of a toast;
  // under Reduce Motion it stays a toast.
  const big = useMayPlay() && (kind === 'chest' || kind === 'badge');

  useEffect(() => {
    if (!id || !kind) return;
    if (kind === 'discovery') haptic.tap();
    else haptic.success();
    if (kind === 'quest') playEvent('answer.right');
    else if (kind === 'badge') playEvent('badge.earned');
    else if (kind === 'chest') playEvent('chest.open');
    else if (kind === 'chest-ready') playEvent('xp.reward');
    else if (kind === 'rank') playEvent('achievement.unlocked');
    else if (kind === 'level') playEvent('level.up');
    if (big) return;
    const timer = setTimeout(dismiss, kind === 'discovery' ? 2200 : 3200);
    return () => clearTimeout(timer);
  }, [id, kind, dismiss, big]);

  if (!current) return null;
  if (big) return <LabBigMoment key={current.id} current={current} following={following} dismiss={dismiss} />;
  const tone = TOAST_TONE[current.kind];
  const picture = celebrationPicture(current);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 6, left: 12, right: 12, zIndex: 50 }}>
      <DropIn key={current.id}>
        <Pressable
          accessibilityRole="alert"
          accessibilityLabel={`${current.title}. ${current.detail}`}
          onPress={() => {
            dismiss();
            if (current.kind === 'chest-ready') router.push('/study-tools/lab');
          }}
          className="flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-2.5 pr-4"
          style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}, 0 10px 24px rgba(20,20,43,0.16)`, borderWidth: 1, borderColor: colors['outline-variant'] }}
        >
          {picture ? (
            <Image source={picture} contentFit="contain" style={{ width: 44, height: 44 }} accessible={false} accessibilityIgnoresInvertColors />
          ) : (
            <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: tone.bg }}>
              <Icon name={current.icon} size={26} color={tone.fg} />
            </View>
          )}
          <View className="min-w-0 flex-1">
            <Text variant="label-md" weight="900" numberOfLines={2}>
              {current.title}
            </Text>
            <Text variant="label-sm" numberOfLines={1} className="text-on-surface-variant">
              {current.detail}
            </Text>
          </View>
        </Pressable>
      </DropIn>
    </View>
  );
}

/** A Lab badge as the moments draw it. */
function momentBadge(id: string | undefined): MomentBadge | null {
  const def = id ? getBadge(id) : undefined;
  return def ? { title: def.title, art: labBadgeArt(def.id) } : null;
}

/** The chest or badge moment for the cheer at the front of the queue. A badge right behind a chest rides in the chest. */
function LabBigMoment({ current, following, dismiss }: { current: Celebration; following: Celebration | undefined; dismiss: () => void }) {
  const badges = useLabStore((s) => s.badges);
  const badgeId = (c: Celebration | undefined) => (c?.kind === 'badge' && c.about?.startsWith('badge:') ? c.about.slice(6) : undefined);
  const riding = current.kind === 'chest' ? badgeId(following) : undefined;
  const newId = current.kind === 'badge' ? badgeId(current) : riding;
  // The badge earned just before this one, and the next one still to earn (in the order the Lab lists them).
  const earlier = Object.entries(badges)
    .filter(([b]) => b !== newId)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  const nextDef = BADGES.find((b) => badges[b.id] === undefined && b.id !== newId);
  const done = () => {
    dismiss();
    if (riding) dismiss();
  };
  if (current.kind === 'chest') return <ChestMoment xp={CHEST_XP} badge={momentBadge(riding)} previous={momentBadge(earlier)} onDone={done} />;
  const badge = momentBadge(newId) ?? { title: current.title, art: undefined };
  return <BadgeMoment badge={badge} previous={momentBadge(earlier)} next={nextDef ? { title: nextDef.title, art: BADGE_ART[nextDef.id]?.off } : null} onDone={done} />;
}

/* ------------------------------------------------------------------ pieces */

/**
 * Stars out of three, drawn filled: the app's icon font only has an outlined star, which makes an earned star hard to tell from an
 * empty one. An earned star is gold, an empty one is the quiet line colour.
 */
export function Stars({ count, size = 22 }: { count: number; size?: number }) {
  return (
    <View className="flex-row gap-0.5" accessible accessibilityLabel={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <Svg key={n} width={size} height={size} viewBox="0 0 24 24">
          <Polygon
            points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
            fill={n <= count ? game.yellow : colors['surface-container-high']}
            stroke={n <= count ? game['yellow-edge'] : colors['outline-variant']}
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
        </Svg>
      ))}
    </View>
  );
}

/** Shown on a tool the first time something in it is found: a small pop that says it is new. */
export function NewBadge({ label = 'New!' }: { label?: string }) {
  return (
    <PopIn>
      <View className="flex-row items-center gap-1 self-start rounded-full px-2.5 py-1" style={{ backgroundColor: 'rgba(255,201,60,0.3)' }}>
        <Icon name="bolt" size={14} color={game['yellow-edge']} />
        <Text variant="label-sm" weight="900" style={{ color: game.ink }}>
          {label}
        </Text>
      </View>
    </PopIn>
  );
}

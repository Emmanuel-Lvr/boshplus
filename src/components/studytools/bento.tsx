import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { images } from '@/assets';
import { Stars, useLab, useStreak } from '@/components/studytools/lab';
import { accentColors } from '@/components/studytools/accents';
import { ELEMENT_TINT } from '@/components/studytools/elementColors';
import { MathView, usePressed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { PressScale, Pulse } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { CATEGORY_SINGULAR, ELEMENTS, getElementBySymbol } from '@/studytools/chemistry/elements';
import { safeMolarMass } from '@/studytools/chemistry/formula';
import { LANGUAGES } from '@/studytools/code/languages';
import { FORMULAS } from '@/studytools/formulas/data';
import { CHEST_XP, MAX_TRIAL_XP, questCount, questsFinished, TRIAL_LENGTH, trialStars } from '@/studytools/game/lab';
import { labRankArt } from '@/studytools/game/rank-art';
import { useLabStore } from '@/studytools/game/store';
import { getTool, type ToolId, type ToolInfo } from '@/studytools/tools';
import { UNIT_CATEGORIES } from '@/studytools/units/data';
import { colors, game } from '@/theme';

/** Text on the indigo hero colour: white for what matters, two softer tints for the rest (both pass on `hero`). */
const ON_HERO = '#ffffff';
const ON_HERO_SOFT = '#dfe2ff';
const ON_HERO_MUTED = '#c9cdf2';
const HERO_GLASS = 'rgba(255,255,255,0.1)';

/* ------------------------------------------------------------------ Lab card */

/**
 * The game around the tools in one indigo card: rank and streak (tap for the Lab progress screen), the Daily Trial, and
 * today's three quests with the chest they open.
 */
export function LabCard() {
  const router = useRouter();
  const { day, quests, rank, allDone } = useLab();
  const streak = useStreak();
  const openChest = useLabStore((s) => s.openChest);
  const toNext = rank.next ? Math.max(0, rank.next.at - rank.have) : 0;
  const finished = questsFinished(day, quests);
  const chestReady = allDone && !day.chestOpened;
  const art = labRankArt(rank.rank.name);

  const chest = (
    <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: chestReady ? game.yellow : day.chestOpened ? game.mint : HERO_GLASS }}>
      <Icon name={day.chestOpened ? 'check' : chestReady ? 'redeem' : 'lock'} size={22} color={chestReady || day.chestOpened ? game.ink : ON_HERO_MUTED} />
    </View>
  );

  return (
    <View className="gap-3.5 rounded-3xl p-space-md" style={{ backgroundColor: colors.hero, boxShadow: `0 5px 0 0 ${colors['hero-edge']}` }}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={`Your lab rank: ${rank.rank.name}. ${rank.next ? `${toNext} more discoveries to ${rank.next.name}.` : 'The top rank.'} ${streak} day streak. Open your progress.`}
        onPress={() => {
          haptic.tap();
          router.push('/study-tools/lab');
        }}
        scaleTo={0.985}
      >
        <View className="flex-row items-center gap-space-sm">
          <View className="h-[52px] w-[52px] items-center justify-center rounded-full bg-surface-container-lowest">
            <Image source={art ?? images.mascotAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
          </View>
          <View className="min-w-0 flex-1 gap-1.5">
            <View className="flex-row items-baseline gap-2">
              {/* The rank's name keeps its room; the small "LAB RANK" label gives way first on a narrow phone. */}
              <Text variant="headline-sm" weight="900" numberOfLines={1} style={{ color: ON_HERO, flexShrink: 0, maxWidth: '100%' }}>
                {rank.rank.name}
              </Text>
              <Text variant="label-sm" numberOfLines={1} className="shrink" style={{ color: ON_HERO_MUTED }}>
                LAB RANK
              </Text>
            </View>
            <ProgressBar value={rank.pct} height={10} gradient={[game.yellow, game.orange, game.orange]} trackColor="rgba(255,255,255,0.16)" />
            <Text variant="label-sm" weight="700" numberOfLines={1} style={{ color: ON_HERO_SOFT, letterSpacing: 0 }}>
              {rank.next ? `${toNext} more ${toNext === 1 ? 'discovery' : 'discoveries'} to ${rank.next.name}` : 'Top rank reached'}
            </Text>
          </View>
          <View className="items-center gap-0.5 rounded-2xl px-2.5 py-1.5" style={{ backgroundColor: HERO_GLASS }}>
            <Icon name="local_fire_department" size={22} color={streak > 0 ? game.orange : ON_HERO_MUTED} />
            <Text variant="label-lg" weight="900" style={{ color: ON_HERO }}>
              {streak}
            </Text>
          </View>
        </View>
      </PressScale>

      <View className="flex-row items-center gap-space-sm rounded-2xl p-3" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
        <View className="h-11 w-11 items-center justify-center rounded-[14px]" style={{ backgroundColor: day.trialDone ? game.mint : game.yellow }}>
          <Icon name={day.trialDone ? 'check' : 'quiz'} size={24} color={game.ink} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-lg" weight="900" numberOfLines={1} style={{ color: ON_HERO }}>
            {day.trialDone ? 'Daily Trial cleared' : 'Daily Trial'}
          </Text>
          {day.trialDone ? (
            <View className="flex-row items-center gap-1.5">
              <Stars count={trialStars(day.trialScore)} size={14} />
              <Text variant="label-sm" weight="700" style={{ color: ON_HERO_SOFT, letterSpacing: 0 }}>
                {day.trialScore}/{TRIAL_LENGTH} · new one tomorrow
              </Text>
            </View>
          ) : (
            <Text variant="label-sm" weight="700" numberOfLines={2} style={{ color: ON_HERO_SOFT, letterSpacing: 0 }}>
              {TRIAL_LENGTH} questions · up to +{MAX_TRIAL_XP} XP
            </Text>
          )}
        </View>
        <TactileButton label={day.trialDone ? 'Practice' : 'Play'} size="sm" fullWidth={false} tone="reward" leadingIcon={day.trialDone ? 'replay' : 'bolt'} onPress={() => router.push('/study-tools/trial')} />
      </View>

      <View className="gap-2">
        <Text variant="label-sm" style={{ color: ON_HERO_MUTED }}>
          Today&apos;s quests · {finished}/{quests.length}
        </Text>
        <View className="flex-row items-center gap-1.5">
          {quests.map((q) => {
            const count = questCount(day, q);
            const done = count >= q.target;
            return (
              <Pressable
                key={q.id}
                accessibilityRole="button"
                accessibilityLabel={`${q.title}, ${count} of ${q.target}${done ? ', done' : ''}`}
                onPress={() => {
                  haptic.tap();
                  router.push(q.href);
                }}
                className="min-w-0 flex-1 flex-row items-center justify-center gap-1 rounded-full px-2"
                style={{ height: 36, backgroundColor: done ? game.mint : 'rgba(255,255,255,0.12)' }}
              >
                <Icon name={done ? 'check' : q.icon} size={15} color={done ? game.ink : ON_HERO} />
                <Text variant="label-md" weight="800" numberOfLines={1} className="shrink" style={{ color: done ? game.ink : ON_HERO, fontSize: 12 }}>
                  {q.id === 'trial' ? 'Trial' : q.short}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={day.chestOpened ? `Chest opened, plus ${CHEST_XP} XP` : chestReady ? `Open your chest for ${CHEST_XP} XP` : `Chest: finish all ${quests.length} quests to open it`}
            onPress={() => {
              if (chestReady) openChest();
              else router.push('/study-tools/lab');
            }}
            hitSlop={4}
          >
            {chestReady ? <Pulse>{chest}</Pulse> : chest}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ continue */

/** The last tool the student used, one tap away. */
export function ContinueRow({ tool, meta, onOpen }: { tool: ToolInfo; meta: string; onOpen: () => void }) {
  const accent = accentColors(tool.accent);
  const { pressed, handlers } = usePressed();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Continue where you left off: ${tool.title}`}
      onPress={onOpen}
      {...handlers}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 20,
        backgroundColor: colors['surface-container-lowest'],
        transform: [{ translateY: pressed ? 4 : 0 }],
        boxShadow: pressed ? undefined : `0 4px 0 0 ${colors['surface-container-highest']}`,
      }}
    >
      <View className="h-11 w-11 items-center justify-center rounded-[14px]" style={{ backgroundColor: accent.bg }}>
        <Icon name={tool.icon} size={24} color={accent.fg} />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="label-sm" className="text-on-surface-variant">
          CONTINUE · {meta.toUpperCase()}
        </Text>
        <Text variant="label-lg" weight="900" numberOfLines={1}>
          {tool.title}
        </Text>
      </View>
      <Icon name="arrow_forward" size={22} color={colors.primary} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ tiles */

/** One raised tile of the grid. It sinks onto its lip when pressed; a tool outside the chosen category fades back. */
function Tile({
  tool,
  meta,
  dimmed,
  fresh,
  onOpen,
  dark = false,
  style,
  children,
}: {
  tool: ToolInfo;
  meta: string;
  dimmed: boolean;
  fresh: boolean;
  onOpen: () => void;
  dark?: boolean;
  style?: ViewStyle;
  children: ReactNode;
}) {
  const { pressed, handlers } = usePressed();
  const edge = dark ? colors['hero-edge'] : colors['surface-container-highest'];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tool.title}. ${tool.description} ${meta}.${fresh ? ' Not opened yet.' : ''}${dimmed ? ' Not in this category.' : ''}`}
      onPress={onOpen}
      {...handlers}
      style={{
        borderRadius: 20,
        padding: 14,
        gap: 10,
        overflow: 'hidden',
        backgroundColor: dark ? colors.hero : colors['surface-container-lowest'],
        opacity: dimmed ? 0.28 : 1,
        transform: [{ translateY: pressed ? 4 : 0 }],
        boxShadow: pressed ? undefined : `0 4px 0 0 ${edge}`,
        ...style,
      }}
    >
      {children}
    </Pressable>
  );
}

/**
 * A tile's icon in its tint, with a NEW pill on its corner until the tool is first opened. A wide tile (`title`) puts its name
 * beside the icon with the fact under it; a small tile keeps the fact on the right.
 */
function TileHead({ tool, fact, title, fresh = false, dark = false }: { tool: ToolInfo; fact?: string; title?: boolean; fresh?: boolean; dark?: boolean }) {
  const accent = accentColors(tool.accent);
  const factStyle = { color: dark ? ON_HERO_MUTED : colors['on-surface-variant'] };
  return (
    <View className="flex-row items-center gap-2.5">
      <View>
        <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: dark ? 'rgba(255,255,255,0.12)' : accent.bg }}>
          <Icon name={tool.icon} size={20} color={dark ? ON_HERO : accent.fg} />
        </View>
        {fresh ? (
          <View className="absolute items-center rounded-full" style={{ top: -7, left: 18, width: 38, backgroundColor: game.yellow, borderWidth: 2, borderColor: dark ? colors.hero : colors['surface-container-lowest'] }}>
            <Text variant="label-sm" weight="900" numberOfLines={1} style={{ color: game.ink, fontSize: 9, lineHeight: 12 }}>
              NEW
            </Text>
          </View>
        ) : null}
      </View>
      {title ? (
        <View className="min-w-0 flex-1" style={{ marginLeft: fresh ? 22 : 0 }}>
          <Text variant="label-lg" weight="900" numberOfLines={1} style={dark ? { color: ON_HERO } : undefined}>
            {tool.title}
          </Text>
          {fact ? (
            <Text variant="label-sm" numberOfLines={1} style={factStyle}>
              {fact.toUpperCase()}
            </Text>
          ) : null}
        </View>
      ) : (
        <>
          <View className="flex-1" />
          {fact ? (
            <Text variant="label-sm" numberOfLines={1} className="shrink" style={factStyle}>
              {fact.toUpperCase()}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

const TileTitle = ({ children }: { children: string }) => (
  <Text variant="label-lg" weight="900" numberOfLines={1} style={{ fontSize: 14, lineHeight: 18 }}>
    {children}
  </Text>
);

/** A few real elements, laid out as the top-left corner of the table, each in its family's tint. */
const MINI_TABLE = [
  ['H', '', '', '', '', 'He'],
  ['Li', 'Be', 'B', 'C', 'N', 'O'],
  ['Na', 'Mg', 'Al', 'Si', 'P', 'S'],
  ['K', 'Ca', 'Ga', 'Ge', 'As', 'Se'],
  ['Rb', 'Sr', 'In', 'Sn', 'Sb', 'Te'],
];

const SODIUM = getElementBySymbol('Na');
const WATER = safeMolarMass('H2O');
const QUADRATIC = FORMULAS.find((f) => f.id === 'quadratic-formula');
const ROW = 156;
const GAP = 12;

const KeyCap = ({ label, primary = false }: { label: string; primary?: boolean }) => (
  <View className="flex-1 items-center justify-center rounded-[10px]" style={{ backgroundColor: primary ? colors['primary-container'] : colors['surface-container'], boxShadow: `0 2px 0 0 ${primary ? game['blue-edge'] : colors['surface-container-highest']}` }}>
    <Text variant="label-md" weight={primary ? '900' : '800'} style={primary ? { color: '#ffffff', fontSize: 15 } : undefined}>
      {label}
    </Text>
  </View>
);

/**
 * Every tool as a tile of its own size, each showing a small, true preview of what it does. `dimmed` fades the tools
 * outside the chosen category without moving anything; `metaFor` gives each tile's one fact.
 */
export function BentoGrid({ dimmed, fresh, metaFor, onOpen }: { dimmed: (id: ToolId) => boolean; fresh: (id: ToolId) => boolean; metaFor: (tool: ToolInfo) => string; onOpen: (tool: ToolInfo) => void }) {
  const tile = (id: ToolId) => {
    const tool = getTool(id)!;
    return { tool, meta: metaFor(tool), dimmed: dimmed(id), fresh: fresh(id), onOpen: () => onOpen(tool) };
  };
  const calc = tile('calculator');
  const table = tile('periodic-table');
  const formulas = tile('formulas');
  const graph = tile('graph');
  const chem = tile('chemistry');
  const units = tile('unit-converter');
  const code = tile('code');
  const room = tile('room');

  return (
    <View style={{ gap: GAP }}>
      <Tile {...calc} style={{ height: ROW }}>
        <TileHead tool={calc.tool} fresh={calc.fresh} title fact={calc.meta} />
        <View className="flex-1 flex-row gap-2.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View className="flex-1 items-end justify-end rounded-[14px] bg-surface-container-low px-3 py-2.5">
            <Text variant="body-sm" className="text-on-surface-variant" style={{ fontFamily: 'Menlo' }}>
              sin(30°) + 2²
            </Text>
            <Text variant="headline-md" weight="900" style={{ fontSize: 28, lineHeight: 32 }}>
              = 4.5
            </Text>
          </View>
          <View className="gap-1.5" style={{ width: 104 }}>
            <View className="flex-1 flex-row gap-1.5">
              <KeyCap label="sin" />
              <KeyCap label="x²" />
            </View>
            <View className="flex-1 flex-row gap-1.5">
              <KeyCap label="√" />
              <KeyCap label="=" primary />
            </View>
          </View>
        </View>
      </Tile>

      <View className="flex-row" style={{ gap: GAP }}>
        <Tile {...table} style={{ flex: 1, height: ROW * 2 + GAP }}>
          <TileHead tool={table.tool} fresh={table.fresh} />
          <TileTitle>{table.tool.title}</TileTitle>
          <View className="gap-[3px]" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {MINI_TABLE.map((row, r) => (
              <View key={r} className="flex-row gap-[3px]">
                {row.map((symbol, c) => {
                  const el = symbol ? getElementBySymbol(symbol) : undefined;
                  const tint = el ? ELEMENT_TINT[el.category] : null;
                  return (
                    <View key={c} className="h-5 flex-1 items-center justify-center rounded-[5px]" style={{ backgroundColor: tint ? tint.bg : 'transparent', borderBottomWidth: tint ? 1.5 : 0, borderColor: tint?.lip }}>
                      {tint ? (
                        <Text weight="900" allowFontScaling={false} style={{ fontSize: 9, lineHeight: 11, color: tint.sym }}>
                          {symbol}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
          <View className="flex-1" />
          {SODIUM ? (
            <View className="flex-row items-center gap-2 rounded-xl bg-surface-container-low px-2.5 py-2" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View className="items-center justify-center rounded-lg" style={{ width: 34, height: 38, backgroundColor: ELEMENT_TINT[SODIUM.category].bg, boxShadow: `0 2px 0 0 ${ELEMENT_TINT[SODIUM.category].lip}` }}>
                <Text weight="800" allowFontScaling={false} style={{ fontSize: 8, lineHeight: 9, color: ELEMENT_TINT[SODIUM.category].num }}>
                  {SODIUM.number}
                </Text>
                <Text weight="900" allowFontScaling={false} style={{ fontSize: 15, lineHeight: 17, color: ELEMENT_TINT[SODIUM.category].sym }}>
                  {SODIUM.symbol}
                </Text>
              </View>
              <View className="min-w-0 flex-1">
                <Text variant="label-md" weight="900" numberOfLines={1}>
                  {SODIUM.name}
                </Text>
                <Text variant="label-sm" weight="600" numberOfLines={1} className="text-on-surface-variant" style={{ letterSpacing: 0 }}>
                  {CATEGORY_SINGULAR[SODIUM.category]}
                </Text>
              </View>
            </View>
          ) : null}
          <Text variant="label-sm" className="text-on-surface-variant">
            {`${ELEMENTS.length} ELEMENTS`}
          </Text>
        </Tile>

        <View className="flex-1" style={{ gap: GAP }}>
          <Tile {...formulas} style={{ height: ROW }}>
            <TileHead tool={formulas.tool} fresh={formulas.fresh} fact={String(FORMULAS.length)} />
            <View className="flex-1 items-center justify-center" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {QUADRATIC ? <MathView markup={QUADRATIC.equation} size={13} /> : null}
            </View>
            <TileTitle>{formulas.tool.title}</TileTitle>
          </Tile>
          <Tile {...graph} style={{ height: ROW }}>
            <TileHead tool={graph.tool} fresh={graph.fresh} fact="6 max" />
            <View className="flex-1 justify-center" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Svg width="100%" height={52} viewBox="0 0 140 58" preserveAspectRatio="none">
                <Line x1={0} y1={29} x2={140} y2={29} stroke={colors['surface-container-highest']} strokeWidth={1.5} />
                <Line x1={70} y1={0} x2={70} y2={58} stroke={colors['surface-container-highest']} strokeWidth={1.5} />
                <Path d="M0 29 C 12 4, 23 4, 35 29 S 58 54, 70 29 S 93 4, 105 29 S 128 54, 140 29" fill="none" stroke={colors['primary-container']} strokeWidth={3} strokeLinecap="round" />
                <Path d="M18 2 Q 70 100 122 2" fill="none" stroke={game.orange} strokeWidth={3} strokeLinecap="round" />
              </Svg>
            </View>
            <TileTitle>{graph.tool.title}</TileTitle>
          </Tile>
        </View>
      </View>

      <View className="flex-row" style={{ gap: GAP }}>
        <Tile {...chem} style={{ flex: 1, height: ROW }}>
          <TileHead tool={chem.tool} fresh={chem.fresh} fact="3 in 1" />
          <View className="flex-1 justify-center" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text variant="headline-md" weight="900">
              H₂O
            </Text>
            {WATER.ok ? (
              <Text variant="label-md" weight="800" className="text-on-surface-variant">
                {`= ${WATER.value.total.toFixed(2)} g/mol`}
              </Text>
            ) : null}
          </View>
          <TileTitle>{chem.tool.title}</TileTitle>
        </Tile>
        <Tile {...units} style={{ flex: 1, height: ROW }}>
          <TileHead tool={units.tool} fresh={units.fresh} fact={`${UNIT_CATEGORIES.length} types`} />
          <View className="flex-1 flex-row flex-wrap items-center gap-x-1.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text variant="headline-sm" weight="900">
              1 km
            </Text>
            <Icon name="arrow_forward" size={18} color={colors.outline} />
            <Text variant="headline-sm" weight="900" className="text-primary">
              0.621 mi
            </Text>
          </View>
          <TileTitle>{units.tool.title}</TileTitle>
        </Tile>
      </View>

      <Tile {...code} dark style={{ height: ROW + 8 }}>
        <TileHead tool={code.tool} fresh={code.fresh} title dark fact={`${LANGUAGES.length} languages run`} />
        <View className="self-start rounded-xl px-2.5 py-2" style={{ backgroundColor: colors['hero-edge'] }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={{ fontFamily: 'Menlo', fontSize: 12, lineHeight: 18, color: ON_HERO }}>
            <Text style={{ fontFamily: 'Menlo', color: '#c9b6ff' }}>for</Text> i <Text style={{ fontFamily: 'Menlo', color: '#c9b6ff' }}>in</Text> <Text style={{ fontFamily: 'Menlo', color: '#9fe0ff' }}>range</Text>(3):{'\n'}
            {'  '}
            <Text style={{ fontFamily: 'Menlo', color: '#9fe0ff' }}>print</Text>(<Text style={{ fontFamily: 'Menlo', color: '#ffd36b' }}>&quot;Hi&quot;</Text>, i)
          </Text>
        </View>
        <View className="flex-row gap-1.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {LANGUAGES.map((l) => (
            <View key={l.id} className="rounded-md px-1.5 py-0.5" style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}>
              <Text variant="label-sm" weight="900" style={{ color: ON_HERO, letterSpacing: 0 }}>
                {l.mark}
              </Text>
            </View>
          ))}
        </View>
        <Image source={images.coding} contentFit="contain" style={{ position: 'absolute', right: -8, bottom: -10, width: 112, height: 112 }} accessibilityIgnoresInvertColors />
      </Tile>

      <Tile {...room} style={{ height: ROW - 20, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Image source={images.friends} contentFit="contain" style={{ width: 120, height: '100%' }} accessibilityIgnoresInvertColors />
        <View className="min-w-0 flex-1 gap-1.5">
          <View className="flex-row items-center gap-1.5">
            <Icon name="groups" size={18} color={game['mint-edge']} />
            <Text variant="label-lg" weight="900">
              {room.tool.title}
            </Text>
          </View>
          <Text variant="body-sm" className="text-on-surface-variant">
            A shared focus timer with up to 8 friends, or on your own.
          </Text>
          <View className="self-start rounded-[10px] px-3 py-1.5" style={{ backgroundColor: 'rgba(34,197,94,0.16)' }}>
            <Text variant="label-md" weight="900" style={{ color: '#0f6b33' }}>
              START A ROOM
            </Text>
          </View>
        </View>
      </Tile>
    </View>
  );
}

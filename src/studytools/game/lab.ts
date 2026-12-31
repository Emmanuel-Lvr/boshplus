import { english, type StringKey, type Translate } from '@/i18n';

import { ELEMENTS } from '../chemistry/elements';
import { FORMULAS } from '../formulas/data';
import { TOOLS, type ToolId } from '../tools';
import { UNIT_CATEGORIES } from '../units/data';

import { seeded, shuffled } from './random';

/**
 * The Lab: the game around the Study Tools. Everything here is a pure rule over a small saved state, so it can be tested without
 * a phone. Nothing is invented: a discovery is a real element, formula or unit category the student opened, and every badge is
 * a count of something they did.
 */

/* ------------------------------------------------------------------ constants */

/** What a student can do in a tool that the Lab notices. */
export type LabAction = 'calc' | 'convert' | 'element' | 'formula' | 'balance' | 'molar' | 'plot' | 'run' | 'solve' | 'redo' | 'arrange' | 'predict' | 'focus' | 'trial';

export const TRIAL_LENGTH = 5;
export const TRIAL_XP_PER_CORRECT = 5;
export const TRIAL_PERFECT_BONUS = 10;
export const CHEST_XP = 15;
export const BADGE_XP = 15;
export const MAX_TRIAL_XP = TRIAL_LENGTH * TRIAL_XP_PER_CORRECT + TRIAL_PERFECT_BONUS;

/**
 * XP for everyday actions in the tools. Each pays once per distinct thing per day, and a discovery (a first element or formula)
 * pays more. All of it together stops at `DAILY_ACTION_XP_CAP` a day, so mashing the calculator cannot out-earn a lesson.
 */
export const DAILY_ACTION_XP_CAP = 30;
export const ACTION_XP: Record<Exclude<LabAction, 'trial'>, number> = { calc: 2, convert: 2, balance: 5, molar: 5, plot: 5, run: 5, solve: 10, redo: 0, arrange: 5, predict: 3, focus: 5, element: 0, formula: 0 };
export const DISCOVERY_XP = 10;

/** XP for a trial's score. Only the first trial of a day pays out (see `finishTrial`). */
export const trialXp = (score: number): number => {
  const s = Math.max(0, Math.min(TRIAL_LENGTH, Math.round(score)));
  return s * TRIAL_XP_PER_CORRECT + (s === TRIAL_LENGTH ? TRIAL_PERFECT_BONUS : 0);
};

/** One star for finishing, two for most right, three for a clean sheet. */
export const trialStars = (score: number): 1 | 2 | 3 => (score >= TRIAL_LENGTH ? 3 : score >= 3 ? 2 : 1);

/* ------------------------------------------------------------------ state */


export interface LabDay {
  /** Local day (`YYYY-MM-DD`). */
  key: string;
  counts: Partial<Record<LabAction, number>>;
  /** The distinct things done today (`calc:2+2`), so the same sum or element twice counts once. */
  items: string[];
  trialDone: boolean;
  trialScore: number;
  chestOpened: boolean;
  /** XP the tools paid today for everyday actions (not the trial, chest or badges). */
  xp: number;
}

export interface LabState {
  toolsOpened: ToolId[];
  seenElements: number[];
  seenFormulas: string[];
  convertedCategories: string[];
  /** Lifetime counts of distinct things done (the same thing twice in one day counts once). */
  totals: Record<LabAction, number>;
  chests: number;
  bestTrial: number;
  perfectTrials: number;
  /** Days with any Lab activity, newest last, trimmed. */
  activeDays: string[];
  day: LabDay;
  /** Badge id → when it was unlocked. */
  badges: Record<string, number>;
}

const MAX_ITEMS = 300;
const MAX_ACTIVE_DAYS = 120;

export const emptyDay = (key: string): LabDay => ({ key, counts: {}, items: [], trialDone: false, trialScore: 0, chestOpened: false, xp: 0 });

export const emptyTotals = (): Record<LabAction, number> => ({ calc: 0, convert: 0, element: 0, formula: 0, balance: 0, molar: 0, plot: 0, run: 0, solve: 0, redo: 0, arrange: 0, predict: 0, focus: 0, trial: 0 });

export const initialLabState = (today: string): LabState => ({
  toolsOpened: [],
  seenElements: [],
  seenFormulas: [],
  convertedCategories: [],
  totals: emptyTotals(),
  chests: 0,
  bestTrial: 0,
  perfectTrials: 0,
  activeDays: [],
  day: emptyDay(today),
  badges: {},
});

/** Today's counts: yesterday's do not carry over. */
export const dayFor = (state: LabState, today: string): LabDay => (state.day.key === today ? { ...state.day, xp: state.day.xp ?? 0 } : emptyDay(today));

/** XP an action would pay right now: what it is worth, limited by what is left of today's cap. */
export function actionXp(day: LabDay, action: LabAction, isDiscovery: boolean): number {
  if (action === 'trial') return 0;
  const worth = (action === 'element' || action === 'formula') ? (isDiscovery ? DISCOVERY_XP : 0) : ACTION_XP[action];
  return Math.max(0, Math.min(worth, DAILY_ACTION_XP_CAP - (day.xp ?? 0)));
}

const withToday = (state: LabState, today: string): LabState => (state.day.key === today ? state : { ...state, day: emptyDay(today) });

const markActive = (days: string[], today: string): string[] => (days.includes(today) ? days : [...days, today].slice(-MAX_ACTIVE_DAYS));

/** Counts one thing done in a tool. `key` says which thing (so repeats are not counted); `discovery` is what it adds to a collection. */
export function applyAction(input: LabState, action: LabAction, key: string, discovery: string | number | undefined, today: string): LabState {
  const state = withToday(input, today);
  const id = `${action}:${key}`;
  const next: LabState = { ...state, activeDays: markActive(state.activeDays, today) };

  let isDiscovery = false;
  if (action === 'element' && typeof discovery === 'number' && !state.seenElements.includes(discovery)) {
    next.seenElements = [...state.seenElements, discovery];
    isDiscovery = true;
  }
  if (action === 'formula' && typeof discovery === 'string' && !state.seenFormulas.includes(discovery)) {
    next.seenFormulas = [...state.seenFormulas, discovery];
    isDiscovery = true;
  }
  if (action === 'convert' && typeof discovery === 'string' && !state.convertedCategories.includes(discovery)) next.convertedCategories = [...state.convertedCategories, discovery];

  // The same thing twice in one day counts, and pays, once.
  if (state.day.items.includes(id)) return next;
  const day: LabDay = state.day;
  next.day = {
    ...day,
    counts: { ...day.counts, [action]: (day.counts[action] ?? 0) + 1 },
    items: [...day.items, id].slice(-MAX_ITEMS),
    xp: (day.xp ?? 0) + actionXp(day, action, isDiscovery),
  };
  // A state saved before an action existed has no count for it yet.
  next.totals = { ...state.totals, [action]: (state.totals[action] ?? 0) + 1 };
  return next;
}

export function applyToolOpened(input: LabState, tool: ToolId, today: string): LabState {
  const state = withToday(input, today);
  if (state.toolsOpened.includes(tool)) return state;
  return { ...state, toolsOpened: [...state.toolsOpened, tool], activeDays: markActive(state.activeDays, today) };
}

/** A finished trial round. Returns whether it was the first of the day (the only one that pays). */
export function applyTrial(input: LabState, score: number, today: string): { state: LabState; firstToday: boolean } {
  const state = withToday(input, today);
  const firstToday = !state.day.trialDone;
  const s = Math.max(0, Math.min(TRIAL_LENGTH, Math.round(score)));
  return {
    firstToday,
    state: {
      ...state,
      day: { ...state.day, trialDone: true, trialScore: Math.max(state.day.trialScore, s) },
      totals: { ...state.totals, trial: state.totals.trial + 1 },
      bestTrial: Math.max(state.bestTrial, s),
      perfectTrials: state.perfectTrials + (s === TRIAL_LENGTH ? 1 : 0),
      activeDays: markActive(state.activeDays, today),
    },
  };
}

export function applyChest(input: LabState, today: string): LabState {
  const state = withToday(input, today);
  return { ...state, chests: state.chests + 1, day: { ...state.day, chestOpened: true } };
}

/* ------------------------------------------------------------------ quests */

export type QuestId = 'trial' | 'calc' | 'element' | 'convert' | 'formula' | 'balance' | 'molar' | 'plot' | 'solve';

export interface QuestDef {
  id: QuestId;
  title: string;
  /** Fits a narrow tile. */
  short: string;
  icon: string;
  target: number;
  /** Where the quest is done. */
  href: '/study-tools/trial' | '/study-tools/calculator' | '/study-tools/periodic-table' | '/study-tools/unit-converter' | '/study-tools/formulas' | '/study-tools/chemistry' | '/study-tools/graph' | '/study-tools/code-challenges';
}

export const TRIAL_QUEST: QuestDef = { id: 'trial', title: 'Play the Daily Trial', short: 'Daily Trial', icon: 'quiz', target: 1, href: '/study-tools/trial' };

const QUEST_POOL: QuestDef[] = [
  { id: 'calc', title: 'Work out 3 calculations', short: '3 sums', icon: 'calculate', target: 3, href: '/study-tools/calculator' },
  { id: 'element', title: 'Look up 2 elements', short: '2 elements', icon: 'grid_view', target: 2, href: '/study-tools/periodic-table' },
  { id: 'convert', title: 'Convert 2 measurements', short: '2 units', icon: 'swap_horiz', target: 2, href: '/study-tools/unit-converter' },
  { id: 'formula', title: 'Read 2 formulas', short: '2 formulas', icon: 'functions', target: 2, href: '/study-tools/formulas' },
  { id: 'balance', title: 'Balance an equation', short: 'Balance one', icon: 'balance', target: 1, href: '/study-tools/chemistry' },
  { id: 'molar', title: 'Find a molar mass', short: 'Molar mass', icon: 'biotech', target: 1, href: '/study-tools/chemistry' },
  { id: 'plot', title: 'Plot a function', short: 'Plot one', icon: 'show_chart', target: 1, href: '/study-tools/graph' },
  { id: 'solve', title: 'Solve a coding challenge', short: 'Solve one', icon: 'task_alt', target: 1, href: '/study-tools/code-challenges' },
];

export const QUEST_DEFS: readonly QuestDef[] = [TRIAL_QUEST, ...QUEST_POOL];
export const QUESTS_PER_DAY = 3;

/** Today's quests: the Daily Trial and two others, the same all day and different tomorrow. */
export function questsFor(today: string): QuestDef[] {
  const picks = shuffled(QUEST_POOL, seeded(`quests:${today}`)).slice(0, QUESTS_PER_DAY - 1);
  return [TRIAL_QUEST, ...picks];
}

export function questCount(day: LabDay, quest: QuestDef): number {
  // A challenge solved again on another day does not pay XP ('redo'), but it is still a challenge solved today.
  const raw = quest.id === 'trial' ? (day.trialDone ? 1 : 0) : quest.id === 'solve' ? (day.counts.solve ?? 0) + (day.counts.redo ?? 0) : (day.counts[quest.id] ?? 0);
  return Math.min(quest.target, raw);
}

export const questDone = (day: LabDay, quest: QuestDef): boolean => questCount(day, quest) >= quest.target;

export function questsFinished(day: LabDay, quests: readonly QuestDef[]): number {
  return quests.filter((q) => questDone(day, q)).length;
}

/* ------------------------------------------------------------------ collections and ranks */

export const DISCOVERY_TOTAL = TOOLS.length + ELEMENTS.length + FORMULAS.length + UNIT_CATEGORIES.length;

export interface Collection {
  id: 'tools' | 'elements' | 'formulas' | 'units';
  title: string;
  icon: string;
  have: number;
  total: number;
  href: '/study-tools' | '/study-tools/periodic-table' | '/study-tools/formulas' | '/study-tools/unit-converter';
}

export function collections(state: LabState): Collection[] {
  return [
    { id: 'tools', title: 'Tools opened', icon: 'handyman', have: state.toolsOpened.length, total: TOOLS.length, href: '/study-tools' },
    { id: 'elements', title: 'Elements found', icon: 'grid_view', have: state.seenElements.length, total: ELEMENTS.length, href: '/study-tools/periodic-table' },
    { id: 'formulas', title: 'Formulas read', icon: 'functions', have: state.seenFormulas.length, total: FORMULAS.length, href: '/study-tools/formulas' },
    { id: 'units', title: 'Unit types tried', icon: 'swap_horiz', have: state.convertedCategories.length, total: UNIT_CATEGORIES.length, href: '/study-tools/unit-converter' },
  ];
}

export const discoveries = (state: LabState): number => state.toolsOpened.length + state.seenElements.length + state.seenFormulas.length + state.convertedCategories.length;

export interface Rank {
  name: string;
  /** Discoveries needed. */
  at: number;
  icon: string;
}

export const RANKS: readonly Rank[] = [
  { name: 'Lab Rookie', at: 0, icon: 'science' },
  { name: 'Tinkerer', at: 8, icon: 'handyman' },
  { name: 'Explorer', at: 25, icon: 'explore' },
  { name: 'Analyst', at: 50, icon: 'analytics' },
  { name: 'Researcher', at: 90, icon: 'psychology' },
  { name: 'Scientist', at: 150, icon: 'biotech' },
  { name: 'Professor', at: DISCOVERY_TOTAL, icon: 'school' },
];

export interface RankProgress {
  index: number;
  rank: Rank;
  next: Rank | null;
  /** Discoveries so far. */
  have: number;
  /** 0-100 of the way from this rank to the next. */
  pct: number;
}

export function rankFor(have: number): RankProgress {
  let index = 0;
  RANKS.forEach((r, i) => {
    if (have >= r.at) index = i;
  });
  const rank = RANKS[index];
  const next = RANKS[index + 1] ?? null;
  const pct = next ? Math.round(((have - rank.at) / (next.at - rank.at)) * 100) : 100;
  return { index, rank, next, have, pct };
}

/* ------------------------------------------------------------------ badges */

export interface BadgeDef {
  id: string;
  title: string;
  /** What to do, in a few words ("Look up 20 elements"). */
  hint: string;
  icon: string;
  need: number;
  have: (state: LabState) => number;
}

export const BADGES: readonly BadgeDef[] = [
  { id: 'first-spark', title: 'First Spark', hint: 'Open any tool', icon: 'bolt', need: 1, have: (s) => s.toolsOpened.length },
  { id: 'toolbox-tour', title: 'Toolbox Tour', hint: `Open all ${TOOLS.length} tools`, icon: 'handyman', need: TOOLS.length, have: (s) => s.toolsOpened.length },
  { id: 'number-cruncher', title: 'Number Cruncher', hint: 'Work out 25 calculations', icon: 'calculate', need: 25, have: (s) => s.totals.calc },
  { id: 'element-hunter', title: 'Element Hunter', hint: 'Look up 20 elements', icon: 'search', need: 20, have: (s) => s.seenElements.length },
  { id: 'element-collector', title: 'Element Collector', hint: 'Look up 60 elements', icon: 'grid_view', need: 60, have: (s) => s.seenElements.length },
  { id: 'periodic-pro', title: 'Periodic Pro', hint: `Look up all ${ELEMENTS.length} elements`, icon: 'workspace_premium', need: ELEMENTS.length, have: (s) => s.seenElements.length },
  { id: 'formula-fan', title: 'Formula Fan', hint: 'Read 15 formulas', icon: 'menu_book', need: 15, have: (s) => s.seenFormulas.length },
  { id: 'formula-vault', title: 'Formula Vault', hint: 'Read 40 formulas', icon: 'functions', need: 40, have: (s) => s.seenFormulas.length },
  { id: 'unit-hopper', title: 'Unit Hopper', hint: 'Convert in 5 unit types', icon: 'swap_horiz', need: 5, have: (s) => s.convertedCategories.length },
  { id: 'unit-master', title: 'Unit Master', hint: 'Convert in 10 unit types', icon: 'straighten', need: 10, have: (s) => s.convertedCategories.length },
  { id: 'balancer', title: 'Balancer', hint: 'Balance 5 equations', icon: 'balance', need: 5, have: (s) => s.totals.balance },
  { id: 'mole-master', title: 'Mole Master', hint: 'Find 5 molar masses', icon: 'biotech', need: 5, have: (s) => s.totals.molar },
  { id: 'plotter', title: 'Plotter', hint: 'Plot 5 functions', icon: 'show_chart', need: 5, have: (s) => s.totals.plot },
  { id: 'problem-solver', title: 'Problem Solver', hint: 'Solve 3 coding challenges', icon: 'task_alt', need: 3, have: (s) => s.totals.solve ?? 0 },
  { id: 'code-champion', title: 'Code Champion', hint: 'Solve 10 coding challenges', icon: 'military_tech', need: 10, have: (s) => s.totals.solve ?? 0 },
  { id: 'steady-focus', title: 'Steady Focus', hint: 'Finish 5 focus blocks in a study room', icon: 'timer', need: 5, have: (s) => s.totals.focus ?? 0 },
  { id: 'deep-focus', title: 'Deep Focus', hint: 'Finish 20 focus blocks in a study room', icon: 'self_improvement', need: 20, have: (s) => s.totals.focus ?? 0 },
  { id: 'trial-rookie', title: 'Trial Taker', hint: 'Finish a Daily Trial', icon: 'quiz', need: 1, have: (s) => s.totals.trial },
  { id: 'perfect-score', title: 'Flawless', hint: 'Score 5 out of 5 in a trial', icon: 'stars', need: 1, have: (s) => s.perfectTrials },
  { id: 'lab-regular', title: 'Lab Regular', hint: 'Use the tools on 7 different days', icon: 'calendar_month', need: 7, have: (s) => s.activeDays.length },
  { id: 'chest-champ', title: 'Chest Champion', hint: 'Open 3 quest chests', icon: 'redeem', need: 3, have: (s) => s.chests },
];

export const getBadge = (id: string): BadgeDef | undefined => BADGES.find((b) => b.id === id);

export const badgeProgress = (state: LabState, badge: BadgeDef): number => Math.min(badge.need, badge.have(state));

/** Badges whose goal is met but that have not been given yet. */
export function earnedBadges(state: LabState): BadgeDef[] {
  return BADGES.filter((b) => state.badges[b.id] === undefined && b.have(state) >= b.need);
}

/* ------------------------------------------------------------------ celebrations */

export type CelebrationKind = 'discovery' | 'quest' | 'chest-ready' | 'chest' | 'badge' | 'rank' | 'level';

export interface Celebration {
  id: string;
  kind: CelebrationKind;
  title: string;
  detail: string;
  icon: string;
  /** What it is about, for its picture: `tool:<id>`, `element`, `formula`, `unit`, `badge:<id>` or `rank:<name>`. */
  about?: string;
}

/** A quest, badge or rank in the student's language. */
export const questTitle = (q: Pick<QuestDef, 'id'>, t: Translate): string => t(`tl.quest.${q.id}`);
export const badgeTitle = (b: Pick<BadgeDef, 'id'>, t: Translate): string => t(`tl.badge.${b.id}` as StringKey);
export const badgeHint = (b: Pick<BadgeDef, 'id' | 'need'>, t: Translate): string => t(`tl.hint.${b.id}` as StringKey, { n: b.need });
export const rankName = (index: number, t: Translate): string => t(`tl.rank.${index}` as StringKey);
export const toolName = (id: ToolId, t: Translate): string => t(`tl.tool.${id}`);

export interface CheerNames {
  element: (n: number) => string | undefined;
  formula: (id: string) => string | undefined;
  unit?: (id: string) => string | undefined;
}

/** Everything worth a cheer between two states: new discoveries, finished quests, a badge, a new rank. */
export function celebrationsBetween(before: LabState, after: LabState, today: string, names: CheerNames, t: Translate = english): Celebration[] {
  const out: Celebration[] = [];
  const gained = dayFor(after, today).xp - dayFor(before, today).xp;
  const xpNote = gained > 0 ? ` · +${gained} XP` : '';
  const push = (kind: CelebrationKind, title: string, detail: string, icon: string, about?: string) => out.push({ id: `${kind}:${title}:${out.length}`, kind, title, detail, icon, ...(about ? { about } : {}) });

  after.toolsOpened.filter((x) => !before.toolsOpened.includes(x)).forEach((x) => {
    const info = TOOLS.find((y) => y.id === x);
    push('discovery', t('tl.ch.tool', { name: info ? toolName(info.id, t) : x }), t('tl.ch.toolNote', { n: after.toolsOpened.length, total: TOOLS.length }), info?.icon ?? 'handyman', `tool:${x}`);
  });
  after.seenElements.filter((n) => !before.seenElements.includes(n)).forEach((n) => {
    push('discovery', t('tl.ch.element', { name: names.element(n) ?? `No. ${n}` }), `${t('tl.ch.elementNote', { n: after.seenElements.length, total: ELEMENTS.length })}${xpNote}`, 'grid_view', 'element');
  });
  after.seenFormulas.filter((f) => !before.seenFormulas.includes(f)).forEach((f) => {
    push('discovery', t('tl.ch.formula', { name: names.formula(f) ?? f }), `${t('tl.ch.formulaNote', { n: after.seenFormulas.length, total: FORMULAS.length })}${xpNote}`, 'functions', 'formula');
  });
  after.convertedCategories.filter((c) => !before.convertedCategories.includes(c)).forEach((c) => {
    const cat = UNIT_CATEGORIES.find((x) => x.id === c);
    push('discovery', t('tl.ch.unit', { name: names.unit?.(c) ?? cat?.name ?? c }), t('tl.ch.unitNote', { n: after.convertedCategories.length, total: UNIT_CATEGORIES.length }), cat?.icon ?? 'swap_horiz', 'unit');
  });

  const quests = questsFor(today);
  const dayBefore = dayFor(before, today);
  const dayAfter = dayFor(after, today);
  quests.forEach((q) => {
    if (!questDone(dayBefore, q) && questDone(dayAfter, q)) push('quest', t('tl.ch.quest', { name: questTitle(q, t) }), t('tl.ch.questNote', { n: questsFinished(dayAfter, quests), total: quests.length }), 'check_circle');
  });
  if (questsFinished(dayBefore, quests) < quests.length && questsFinished(dayAfter, quests) === quests.length && !dayAfter.chestOpened) {
    push('chest-ready', t('tl.ch.chestReady'), t('tl.ch.chestReadyNote', { n: CHEST_XP }), 'redeem');
  }

  earnedBadges(after).forEach((b) => push('badge', t('tl.ch.badge', { name: badgeTitle(b, t) }), `${badgeHint(b, t)} · +${BADGE_XP} XP`, b.icon, `badge:${b.id}`));

  const rankBefore = rankFor(discoveries(before));
  const rankAfter = rankFor(discoveries(after));
  if (rankAfter.index > rankBefore.index) push('rank', t('tl.ch.rank', { name: rankName(rankAfter.index, t) }), t('tl.ch.rankNote', { n: rankAfter.have }), rankAfter.rank.icon, `rank:${rankAfter.rank.name}`);
  return out;
}

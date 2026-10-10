import { beforeEach, describe, expect, it } from '@jest/globals';

import codepoints from '@/components/ui/material-symbols.json';
import { levelFor } from '@/lib/progress';
import { useUserStore } from '@/store/user';
import { ELEMENTS } from '@/studytools/chemistry/elements';
import { balanceEquation } from '@/studytools/chemistry/balance';
import { safeMolarMass } from '@/studytools/chemistry/formula';
import { FORMULAS } from '@/studytools/formulas/data';
import {
  applyAction,
  applyChest,
  applyToolOpened,
  applyTrial,
  BADGES,
  BADGE_XP,
  CHEST_XP,
  collections,
  DISCOVERY_TOTAL,
  dayFor,
  discoveries,
  earnedBadges,
  initialLabState,
  QUEST_DEFS,
  questCount,
  questDone,
  questsFor,
  RANKS,
  rankFor,
  trialStars,
  trialXp,
  TRIAL_LENGTH,
  MAX_TRIAL_XP,
  type LabState,
} from '@/studytools/game/lab';
import { seeded, shuffled } from '@/studytools/game/random';
import { useLabStore } from '@/studytools/game/store';
import { BALANCE_POOL, buildTrial, MOLAR_POOL, TRIAL_KINDS, UNIT_POOL } from '@/studytools/game/trial';
import { convert, findQuantity, getCategory } from '@/studytools/units/convert';
import { TOOLS } from '@/studytools/tools';

const TODAY = '2026-10-10';
const TOMORROW = '2026-10-11';
const act = (s: LabState, action: Parameters<typeof applyAction>[1], key: string, discovery?: string | number, day = TODAY) => applyAction(s, action, key, discovery, day);

describe('lab rules', () => {
  it('counts the same thing once a day, and again the next day', () => {
    let s = initialLabState(TODAY);
    s = act(s, 'calc', '2+2');
    s = act(s, 'calc', '2+2');
    expect(s.day.counts.calc).toBe(1);
    expect(s.totals.calc).toBe(1);
    s = act(s, 'calc', '3+3');
    expect(s.day.counts.calc).toBe(2);
    s = act(s, 'calc', '2+2', undefined, TOMORROW);
    expect(s.day.key).toBe(TOMORROW);
    expect(s.day.counts.calc).toBe(1);
    expect(s.totals.calc).toBe(3);
  });

  it('adds discoveries once, and a repeat does not add to the day count', () => {
    let s = initialLabState(TODAY);
    s = act(s, 'element', 'e26', 26);
    s = act(s, 'element', 'e26', 26);
    s = act(s, 'formula', 'ohm', 'ohm');
    s = act(s, 'convert', 'length:km:m:1', 'length');
    s = act(s, 'convert', 'length:km:m:2', 'length');
    expect(s.seenElements).toEqual([26]);
    expect(s.seenFormulas).toEqual(['ohm']);
    expect(s.convertedCategories).toEqual(['length']);
    expect(s.day.counts.element).toBe(1);
    expect(s.day.counts.convert).toBe(2);
    expect(discoveries(s)).toBe(3);
  });

  it('counts a discovery even when the same item was already counted today', () => {
    // Opening an element again tomorrow still counts for tomorrow's quest, and never re-adds the discovery.
    let s = act(initialLabState(TODAY), 'element', 'e1', 1);
    s = act(s, 'element', 'e1', 1, TOMORROW);
    expect(s.seenElements).toEqual([1]);
    expect(s.day.counts.element).toBe(1);
  });

  it('tracks tools opened once each', () => {
    let s = applyToolOpened(initialLabState(TODAY), 'calculator', TODAY);
    s = applyToolOpened(s, 'calculator', TODAY);
    expect(s.toolsOpened).toEqual(['calculator']);
  });

  it('pays only the first trial of the day, and keeps the best score', () => {
    const first = applyTrial(initialLabState(TODAY), 3, TODAY);
    expect(first.firstToday).toBe(true);
    const second = applyTrial(first.state, 5, TODAY);
    expect(second.firstToday).toBe(false);
    expect(second.state.day.trialScore).toBe(5);
    expect(second.state.perfectTrials).toBe(1);
    expect(second.state.totals.trial).toBe(2);
    const tomorrow = applyTrial(second.state, 1, TOMORROW);
    expect(tomorrow.firstToday).toBe(true);
    expect(tomorrow.state.bestTrial).toBe(5);
  });

  it('scores a trial in XP and stars', () => {
    expect(trialXp(0)).toBe(0);
    expect(trialXp(3)).toBe(15);
    expect(trialXp(TRIAL_LENGTH)).toBe(MAX_TRIAL_XP);
    expect(trialXp(99)).toBe(MAX_TRIAL_XP);
    expect([0, 2, 3, 4, 5].map(trialStars)).toEqual([1, 1, 2, 2, 3]);
  });
});

describe('daily quests', () => {
  it('are the trial plus two others, the same all day', () => {
    const quests = questsFor(TODAY);
    expect(quests).toHaveLength(3);
    expect(quests[0].id).toBe('trial');
    expect(new Set(quests.map((q) => q.id)).size).toBe(3);
    expect(questsFor(TODAY).map((q) => q.id)).toEqual(quests.map((q) => q.id));
  });

  it('change from day to day', () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 20; d += 1) seen.add(questsFor(`2026-10-${String(d).padStart(2, '0')}`).map((q) => q.id).join());
    expect(seen.size).toBeGreaterThan(5);
  });

  it('progress and finish from the day counts', () => {
    const quest = QUEST_DEFS.find((q) => q.id === 'calc')!;
    let s = initialLabState(TODAY);
    ['1+1', '2+2', '3+3', '4+4'].forEach((e) => {
      s = act(s, 'calc', e);
    });
    expect(questCount(s.day, quest)).toBe(quest.target);
    expect(questDone(s.day, quest)).toBe(true);
    // Yesterday's work does not count today.
    expect(questCount(dayFor(s, TOMORROW), quest)).toBe(0);
  });

  it('count the trial as done once it is played', () => {
    const trial = QUEST_DEFS.find((q) => q.id === 'trial')!;
    const s = applyTrial(initialLabState(TODAY), 0, TODAY).state;
    expect(questDone(s.day, trial)).toBe(true);
  });
});

describe('ranks, badges and collections', () => {
  it('have strictly rising rank thresholds that end at the full collection', () => {
    RANKS.forEach((r, i) => {
      if (i > 0) expect(r.at).toBeGreaterThan(RANKS[i - 1].at);
    });
    expect(RANKS[RANKS.length - 1].at).toBe(DISCOVERY_TOTAL);
    expect(DISCOVERY_TOTAL).toBe(TOOLS.length + ELEMENTS.length + FORMULAS.length + getCategoryCount());
  });

  it('finds the rank and the way to the next', () => {
    expect(rankFor(0)).toMatchObject({ index: 0, pct: 0 });
    expect(rankFor(RANKS[1].at)).toMatchObject({ index: 1, pct: 0 });
    expect(rankFor(DISCOVERY_TOTAL)).toMatchObject({ index: RANKS.length - 1, next: null, pct: 100 });
    const mid = rankFor(Math.floor((RANKS[1].at + RANKS[2].at) / 2));
    expect(mid.index).toBe(1);
    expect(mid.pct).toBeGreaterThan(0);
    expect(mid.pct).toBeLessThan(100);
  });

  it('only unlock a badge once its goal is met', () => {
    let s = initialLabState(TODAY);
    expect(earnedBadges(s)).toHaveLength(0);
    s = applyToolOpened(s, 'graph', TODAY);
    expect(earnedBadges(s).map((b) => b.id)).toEqual(['first-spark']);
    s = { ...s, badges: { 'first-spark': 1 } };
    expect(earnedBadges(s)).toHaveLength(0);
  });

  it('can all be earned: every goal is within what exists', () => {
    const everything: LabState = {
      ...initialLabState(TODAY),
      toolsOpened: TOOLS.map((t) => t.id),
      seenElements: ELEMENTS.map((e) => e.number),
      seenFormulas: FORMULAS.map((f) => f.id),
      convertedCategories: Array.from({ length: getCategoryCount() }, (_, i) => String(i)),
      totals: { calc: 99, convert: 99, element: 99, formula: 99, balance: 99, molar: 99, plot: 99, trial: 9 },
      chests: 9,
      perfectTrials: 9,
      activeDays: Array.from({ length: 9 }, (_, i) => `2026-09-0${i + 1}`),
    };
    expect(earnedBadges(everything)).toHaveLength(BADGES.length);
  });

  it('reports each collection against what exists', () => {
    const s = act(initialLabState(TODAY), 'element', 'e8', 8);
    const c = Object.fromEntries(collections(s).map((x) => [x.id, x]));
    expect(c.elements).toMatchObject({ have: 1, total: ELEMENTS.length });
    expect(c.formulas.total).toBe(FORMULAS.length);
    expect(c.tools.total).toBe(TOOLS.length);
  });

  it('use badge, quest and rank icons the font has', () => {
    const names = [...BADGES.map((b) => b.icon), ...QUEST_DEFS.map((q) => q.icon), ...RANKS.map((r) => r.icon), 'check_circle', 'redeem', 'military_tech', 'lock', 'quiz', 'local_fire_department', 'trophy', 'handyman', 'grid_view', 'functions', 'swap_horiz', 'arrow_forward', 'bolt', 'star', 'close', 'check', 'replay', 'emoji_objects'];
    const missing = names.filter((n) => !(n in (codepoints as Record<string, number>)));
    expect(missing).toEqual([]);
  });
});

function getCategoryCount(): number {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('@/studytools/units/data') as { UNIT_CATEGORIES: unknown[] }).UNIT_CATEGORIES.length;
}

describe('the daily trial generator', () => {
  const seeds = Array.from({ length: 60 }, (_, i) => `seed-${i}`);

  it('makes the same questions for the same seed', () => {
    expect(buildTrial('daily:2026-10-10')).toEqual(buildTrial('daily:2026-10-10'));
    expect(buildTrial('a')).not.toEqual(buildTrial('b'));
  });

  it('makes five well-formed questions of different kinds', () => {
    seeds.forEach((seed) => {
      const trial = buildTrial(seed);
      expect(trial).toHaveLength(TRIAL_LENGTH);
      expect(new Set(trial.map((q) => q.kind)).size).toBe(TRIAL_LENGTH);
      trial.forEach((q) => {
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(4);
        expect(q.prompt.length).toBeGreaterThan(5);
        expect(q.explain.length).toBeGreaterThan(5);
        q.options.forEach((o) => expect(o.trim()).not.toBe(''));
      });
    });
  });

  it('asks one question per topic: one element question, molar mass, units, a formula and balancing', () => {
    const elementKinds = ['symbol', 'element-number', 'atomic-number'];
    seeds.forEach((seed) => {
      const kinds = buildTrial(seed).map((q) => q.kind);
      expect(kinds.filter((k) => elementKinds.includes(k))).toHaveLength(1);
      ['molar-mass', 'units', 'formula', 'balance'].forEach((k) => expect(kinds.filter((x) => x === k)).toHaveLength(1));
    });
  });

  it('covers every kind of question', () => {
    const kinds = new Set(seeds.flatMap((s) => buildTrial(s).map((q) => q.kind)));
    expect([...kinds].sort()).toEqual([...TRIAL_KINDS].sort());
  });

  it('puts the right answer in each question (checked against the data)', () => {
    seeds.forEach((seed) => {
      buildTrial(seed).forEach((q) => {
        const right = q.options[q.answer];
        if (q.kind === 'symbol') {
          const symbol = /symbol (\w+)\?/.exec(q.prompt)![1];
          expect(ELEMENTS.find((e) => e.name === right)?.symbol).toBe(symbol);
        }
        if (q.kind === 'element-number') {
          const n = Number(/number (\d+)\?/.exec(q.prompt)![1]);
          expect(ELEMENTS.find((e) => e.number === n)?.name).toBe(right);
        }
        if (q.kind === 'atomic-number') {
          const name = /of (.+)\?/.exec(q.prompt)![1];
          expect(ELEMENTS.find((e) => e.name === name)?.number).toBe(Number(right));
        }
        if (q.kind === 'formula') {
          const f = FORMULAS.find((x) => x.name === right);
          expect(f?.equation).toBe(q.equation);
        }
      });
    });
  });

  it('has a computable answer for every curated molar mass, conversion and equation', () => {
    MOLAR_POOL.forEach((f) => expect(safeMolarMass(f).ok).toBe(true));
    BALANCE_POOL.forEach((eq) => expect(balanceEquation(eq).ok).toBe(true));
    UNIT_POOL.forEach((u) => {
      const q = findQuantity(getCategory(u.category)!);
      expect(convert(q, u.from, u.to, u.value).ok).toBe(true);
    });
    // Spot-check values a teacher would know.
    expect(convert(findQuantity(getCategory('temperature')!), 'c', 'f', 100)).toEqual({ ok: true, value: 212 });
    expect(convert(findQuantity(getCategory('speed')!), 'kmh', 'ms', 72)).toEqual({ ok: true, value: 20 });
    expect(convert(findQuantity(getCategory('length')!), 'km', 'm', 2.5)).toEqual({ ok: true, value: 2500 });
  });

  it('keeps the shuffle stable', () => {
    expect(shuffled([1, 2, 3, 4, 5], seeded('x'))).toEqual(shuffled([1, 2, 3, 4, 5], seeded('x')));
  });
});

describe('the lab store', () => {
  beforeEach(() => {
    useLabStore.getState().reset();
    useUserStore.setState({ totalXp: 0, xpLedger: {} });
  });

  it('turns actions into discoveries, cheers and a first badge with its XP', () => {
    useLabStore.getState().openTool('calculator');
    const s = useLabStore.getState();
    expect(s.toolsOpened).toEqual(['calculator']);
    expect(s.badges['first-spark']).toBeDefined();
    expect(useUserStore.getState().totalXp).toBe(BADGE_XP);
    expect(s.celebrations.map((c) => c.kind)).toEqual(['discovery', 'badge']);
  });

  it('pays a badge only once', () => {
    useLabStore.getState().openTool('calculator');
    useLabStore.getState().openTool('calculator');
    useLabStore.getState().openTool('graph');
    expect(useUserStore.getState().totalXp).toBe(BADGE_XP);
  });

  it('opens the chest only when every quest is done, once a day', () => {
    expect(useLabStore.getState().openChest()).toBe(false);
    const today = new Date();
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const quests = questsFor(key);
    const store = useLabStore.getState();
    quests.forEach((q) => {
      if (q.id === 'trial') return;
      for (let i = 0; i < q.target; i += 1) store.record(q.id as 'calc', `${q.id}-${i}`);
    });
    expect(useLabStore.getState().openChest()).toBe(false);
    useLabStore.getState().finishTrial(4);
    const before = useUserStore.getState().totalXp;
    expect(useLabStore.getState().openChest()).toBe(true);
    expect(useUserStore.getState().totalXp - before).toBe(CHEST_XP);
    expect(useLabStore.getState().openChest()).toBe(false);
    expect(useLabStore.getState().day.chestOpened).toBe(true);
  });

  it('reports a level-up caused by badge XP', () => {
    useUserStore.setState({ totalXp: 95 });
    useLabStore.getState().openTool('calculator');
    expect(levelFor(useUserStore.getState().totalXp)).toBe(2);
    expect(useLabStore.getState().celebrations.some((c) => c.kind === 'level')).toBe(true);
  });

  it('resets everything', () => {
    useLabStore.getState().openTool('calculator');
    useLabStore.getState().reset();
    expect(useLabStore.getState().toolsOpened).toEqual([]);
    expect(useLabStore.getState().celebrations).toEqual([]);
  });

  it('builds a finished chest state purely', () => {
    const s = applyChest(initialLabState(TODAY), TODAY);
    expect(s.chests).toBe(1);
    expect(s.day.chestOpened).toBe(true);
  });
});

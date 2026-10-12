import { describe, expect, it } from '@jest/globals';
import { existsSync } from 'fs';

import { RANKS } from '@/studytools/game/lab';
import { LAB_RANK_ART, labRankArt } from '@/studytools/game/rank-art';

const FILES = ['labrank-1-lab-rookie', 'labrank-2-tinkerer', 'labrank-3-explorer', 'labrank-4-analyst', 'labrank-5-researcher', 'labrank-6-scientist', 'labrank-7-professor'];

describe('Study Lab rank emblems', () => {
  it('has one picture on disk for each of the seven Lab ranks, in ladder order', () => {
    expect(Object.keys(LAB_RANK_ART)).toEqual(RANKS.map((r) => r.name));
    for (const file of FILES) expect(existsSync(`assets/images/lab-ranks/${file}.webp`)).toBe(true);
  });

  it('has an emblem for every rank the Lab can show, and none for a made-up name', () => {
    for (const rank of RANKS) expect(labRankArt(rank.name)).toBeDefined();
    expect(new Set(RANKS.map((r) => labRankArt(r.name))).size).toBe(RANKS.length);
    expect(labRankArt('Grand Wizard')).toBeUndefined();
  });
});

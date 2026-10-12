import { describe, expect, it } from '@jest/globals';
import { existsSync } from 'fs';

import { levelTitle } from '@/data/home';
import { RANK_ART, rankArt } from '@/ranks';

const FILES: Record<string, string> = {
  Rookie: 'rank-1-rookie',
  Learner: 'rank-2-learner',
  Scholar: 'rank-3-scholar',
  Knight: 'rank-4-knight',
  Champion: 'rank-5-champion',
  Master: 'rank-6-master',
  Legend: 'rank-7-legend',
};

describe('rank emblems', () => {
  it('has one picture on disk for each of the seven rank titles, in the order of the ladder', () => {
    expect(Object.keys(RANK_ART)).toEqual(['Rookie', 'Learner', 'Scholar', 'Knight', 'Champion', 'Master', 'Legend']);
    for (const file of Object.values(FILES)) expect(existsSync(`assets/images/ranks/${file}.webp`)).toBe(true);
  });

  it('gives every level the emblem of its own rank, including levels far past the top', () => {
    for (const level of [0, 1, 2, 3, 4, 5, 7, 8, 11, 12, 17, 18, 24, 25, 99, 500]) {
      expect(rankArt(level)).toBe(RANK_ART[levelTitle(level).title as keyof typeof RANK_ART]);
    }
    expect(rankArt(1)).toBe(RANK_ART.Rookie);
    expect(rankArt(8)).toBe(RANK_ART.Knight);
    expect(rankArt(500)).toBe(RANK_ART.Legend);
    expect(rankArt(5)).not.toBe(rankArt(8));
  });
});

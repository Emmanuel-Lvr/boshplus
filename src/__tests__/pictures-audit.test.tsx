import { describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance } from 'react-test-renderer';
import { Text } from 'react-native';

import { images } from '@/assets';
import { Note } from '@/components/kit';
import { celebrationPicture } from '@/components/studytools/lab';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { BADGES, celebrationsBetween, RANKS, type LabState } from '@/studytools/game/lab';
import { labBadgeArt } from '@/studytools/game/badge-art';
import { labRankArt } from '@/studytools/game/rank-art';
import { labStateOf, useLabStore } from '@/studytools/game/store';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));

describe('a note made of several pieces of text', () => {
  it('draws them all as one line of text (they used to sit in a View, unshown and raising an error)', () => {
    const source = 'Trivia for fun.';
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(
        <Note icon="lightbulb">
          {source} For real exam practice, use Practice and Papers.
        </Note>,
      );
    });
    const texts = r.root.findAllByType(Text);
    expect(texts.some((n) => textOf(n) === 'Trivia for fun. For real exam practice, use Practice and Papers.')).toBe(true);
    act(() => r.unmount());
  });
});

describe('the Study Lab’s cheers', () => {
  it('show the app’s own picture for what they are about', () => {
    expect(celebrationPicture({ kind: 'discovery', about: 'tool:calculator' })).toBe(ICON_ART.calculator);
    expect(celebrationPicture({ kind: 'discovery', about: 'element' })).toBe(ICON_ART['periodic-table']);
    expect(celebrationPicture({ kind: 'discovery', about: 'formula' })).toBe(ICON_ART.formulas);
    expect(celebrationPicture({ kind: 'discovery', about: 'unit' })).toBe(ICON_ART['unit-converter']);
    expect(celebrationPicture({ kind: 'quest' })).toBe(ICON_ART['quest-done']);
    expect(celebrationPicture({ kind: 'chest-ready' })).toBe(images.chest);
    expect(celebrationPicture({ kind: 'level' })).toBe(images.levelBadge);
    expect(celebrationPicture({ kind: 'rank', about: `rank:${RANKS[1].name}` })).toBe(labRankArt(RANKS[1].name));
    expect(celebrationPicture({ kind: 'badge', about: `badge:${BADGES[0].id}` })).toBe(labBadgeArt(BADGES[0].id));
  });

  it('say what they are about when the Lab notices a new tool, a rank or a badge', () => {
    const before: LabState = labStateOf(useLabStore.getState());
    const after: LabState = { ...before, toolsOpened: ['calculator'] };
    const cheers = celebrationsBetween(before, after, '2026-12-01', { element: () => undefined, formula: () => undefined });
    expect(cheers.find((c) => c.title.startsWith('New tool'))).toMatchObject({ about: 'tool:calculator' });
  });

  it('keep the icon for a badge that has no medal yet', () => {
    const without = BADGES.find((b) => !labBadgeArt(b.id));
    if (without) expect(celebrationPicture({ kind: 'badge', about: `badge:${without.id}` })).toBeUndefined();
  });
});

describe('the four pictures from the whole-app check', () => {
  it('gives History, the streak freeze, the Chest Champion medal and "not set up yet" their own pictures', () => {
    const { SUBJECT_ART } = jest.requireActual<typeof import('@/academic/subject-art')>('@/academic/subject-art');
    const { gamePicture } = jest.requireActual<typeof import('@/components/ui/GameIcon')>('@/components/ui/GameIcon');
    expect(SUBJECT_ART.history).toBeDefined();
    expect(gamePicture('ac_unit')).toBeDefined();
    expect(labBadgeArt('chest-champ')).toBeDefined();
    expect(ICON_ART['icon-maintenance']).toBeDefined();
    for (const badge of BADGES) expect(labBadgeArt(badge.id)).toBeDefined();
  });
});

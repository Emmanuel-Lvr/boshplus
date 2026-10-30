import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import symbols from '@/components/ui/material-symbols.json';
import { CHEER_INFO } from '@/rooms/format';
import { levelTitle } from '@/data/home';

// Picture emoji. Plain typographic marks (a tick, a cross, a bullet) are text, not emoji, and stay.
const EMOJI = /(?![✓✕✔❖➢])[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F2FF}☀-➿⭐⭕⌚⌛⏩-⏳⏸-⏺]/u;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('BoshPlus draws real icons, never emoji', () => {
  it('has no emoji in any source file', () => {
    const found = sourceFiles('src').flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) => (EMOJI.test(line) ? [`${file}:${i + 1}: ${line.trim().slice(0, 80)}`] : [])),
    );
    expect(found).toEqual([]);
  });

  it('names a real Material Symbol for every level tier and every cheer', () => {
    const names = new Set(Object.keys(symbols));
    for (const level of [1, 3, 5, 8, 12, 18, 25, 40]) expect(names.has(levelTitle(level).icon)).toBe(true);
    for (const cheer of Object.values(CHEER_INFO)) expect(names.has(cheer.icon)).toBe(true);
  });

  it('keeps the icon names used by the screens that replaced an emoji in the font map', () => {
    const names = new Set(Object.keys(symbols));
    for (const n of ['map', 'bolt', 'rocket_launch', 'swords', 'waving_hand', 'owl', 'lock', 'auto_awesome', 'cloud', 'diamond', 'star', 'trophy', 'target', 'menu_book', 'local_fire_department', 'crown']) {
      expect(names.has(n)).toBe(true);
    }
  });
});

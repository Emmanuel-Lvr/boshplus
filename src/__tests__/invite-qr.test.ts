import { expect, test } from '@jest/globals';

import { inviteLink } from '@/invite/code';
import { qrCode, qrPath } from '@/invite/qr';

/** Takes the mask off a code and reads the letters back. */
function read(grid: boolean[][]): string {
  const n = grid.length;
  const version = (n - 17) / 4;
  const format = [0, 1, 2, 3, 4, 5].reduce((v, i) => v | (grid[i][8] ? 1 << i : 0), 0) | (grid[7][8] ? 64 : 0) | (grid[8][8] ? 128 : 0) | (grid[8][7] ? 256 : 0) | [9, 10, 11, 12, 13, 14].reduce((v, i) => v | (grid[8][14 - i] ? 1 << i : 0), 0);
  const mask = ((format ^ 0x5412) >> 10) & 7;
  expect((format ^ 0x5412) >> 13).toBe(0); // level M
  const flips = [(r: number, c: number) => (r + c) % 2, (r: number) => r % 2, (_: number, c: number) => c % 3, (r: number, c: number) => (r + c) % 3, (r: number, c: number) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2, (r: number, c: number) => ((r * c) % 2) + ((r * c) % 3), (r: number, c: number) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r: number, c: number) => (((r + c) % 2) + ((r * c) % 3)) % 2];
  const fixed = (r: number, c: number) => (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || r === 6 || c === 6 || (version > 1 && Math.abs(r - (n - 7)) <= 2 && Math.abs(c - (n - 7)) <= 2);
  const bits: number[] = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i;
      for (const c of [right, right - 1]) if (!fixed(r, c)) bits.push(Number(grid[r][c] !== (flips[mask](r, c) === 0)));
    }
  }
  const words: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const [per, blocks] = [[16, 1], [28, 1], [44, 1], [32, 2], [43, 2]][version - 1];
  const data = Array.from({ length: blocks }, (_, b) => Array.from({ length: per }, (__, i) => words[i * blocks + b])).flat();
  const all = data.map((w) => w.toString(2).padStart(8, '0')).join('');
  expect(all.slice(0, 4)).toBe('0100');
  const length = parseInt(all.slice(4, 12), 2);
  return Array.from({ length }, (_, i) => String.fromCharCode(parseInt(all.slice(12 + i * 8, 20 + i * 8), 2))).join('');
}

test('the invite link can be read back from its code', () => {
  const link = inviteLink('ADA7K2M');
  expect(link).toBe('https://boshplus.vercel.app/i/ADA-7K2M');
  const grid = qrCode(link);
  expect(grid).toHaveLength(29);
  expect(read(grid)).toBe(link);
});

test.each([5, 14, 15, 26, 40, 60, 84])('text of %i characters is read back', (n) => {
  const s = 'boshplus.app/exam-day?x=1&y=2 '.repeat(4).slice(0, n);
  expect(read(qrCode(s))).toBe(s);
});

test('the drawing covers every dark square once, and too much text is refused', () => {
  const { size, d } = qrPath('ADA-7K2M');
  const dark = qrCode('ADA-7K2M').flat().filter(Boolean).length;
  const drawn = [...d.matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0);
  expect(size).toBe(21);
  expect(drawn).toBe(dark);
  expect(() => qrCode('x'.repeat(85))).toThrow();
});

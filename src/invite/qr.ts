/**
 * A QR code made on the phone, so "Scan in class" works with no signal and needs no extra library. Text only (byte mode),
 * error correction M, versions 1 to 5: up to 84 characters, plenty for an invite link. Follows ISO/IEC 18004.
 */

/** Per version: data codewords in each block, how many blocks, error correction codewords per block. */
const M = [
  [16, 1, 10],
  [28, 1, 16],
  [44, 1, 26],
  [32, 2, 18],
  [43, 2, 24],
] as const;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 256) x ^= 0x11d;
}
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Reed-Solomon error correction for one block. */
function correction(data: readonly number[], size: number): number[] {
  let generator = [1];
  for (let i = 0; i < size; i++) {
    const next = new Array<number>(generator.length + 1).fill(0);
    generator.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    generator = next;
  }
  const rest = new Array<number>(size).fill(0);
  for (const byte of data) {
    const lead = byte ^ (rest.shift() ?? 0);
    rest.push(0);
    for (let i = 0; i < size; i++) rest[i] ^= mul(generator[i + 1], lead);
  }
  return rest;
}

function codewords(bytes: Uint8Array, version: number): number[] {
  const [perBlock, blocks, ec] = M[version - 1];
  const total = perBlock * blocks;
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, total * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < total; i++) data.push(i % 2 ? 0x11 : 0xec);

  const parts = Array.from({ length: blocks }, (_, b) => data.slice(b * perBlock, (b + 1) * perBlock));
  const checks = parts.map((p) => correction(p, ec));
  const out: number[] = [];
  for (let i = 0; i < perBlock; i++) for (const p of parts) out.push(p[i]);
  for (let i = 0; i < ec; i++) for (const c of checks) out.push(c[i]);
  return out;
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** The 15 format bits: level M (00) and the mask, with their own error correction. */
function formatBits(mask: number): number {
  let rest = mask << 10;
  for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
  return ((mask << 10) | rest) ^ 0x5412;
}

/** How hard a pattern is to read: the four rules of the standard. */
function penalty(grid: boolean[][]): number {
  const n = grid.length;
  let score = 0;
  const lines = [...grid, ...grid.map((_, c) => grid.map((row) => row[c]))];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    const text = line.map((v) => (v ? '1' : '0')).join('');
    for (let i = 0; i + 11 <= n; i++) {
      const piece = text.slice(i, i + 11);
      if (piece === '10111010000' || piece === '00001011101') score += 40;
    }
  }
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c]) dark++;
      if (r + 1 < n && c + 1 < n && grid[r][c] === grid[r][c + 1] && grid[r][c] === grid[r + 1][c] && grid[r][c] === grid[r + 1][c + 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
}

/** The squares of the code, dark = true, without its quiet border (leave four squares of white around it). */
export function qrCode(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const version = M.findIndex(([perBlock, blocks]) => bytes.length <= perBlock * blocks - 2) + 1;
  if (!version) throw new Error('Too long for a QR code');
  const n = 17 + 4 * version;
  const grid: (boolean | null)[][] = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null));

  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        if (r0 + r < 0 || r0 + r >= n || c0 + c < 0 || c0 + c >= n) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        grid[r0 + r][c0 + c] = ring !== 2 && ring !== 4;
      }
    }
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);
  if (version > 1) {
    const at = n - 7;
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) grid[at + r][at + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
  }
  for (let i = 8; i < n - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }
  const writeFormat = (target: (boolean | null)[][], mask: number) => {
    const bits = formatBits(mask);
    for (let i = 0; i < 15; i++) {
      const on = ((bits >> i) & 1) === 1;
      // Beside the top left finder…
      if (i < 6) target[i][8] = on;
      else if (i < 8) target[i + 1][8] = on;
      else if (i === 8) target[8][7] = on;
      else target[8][14 - i] = on;
      // …and again, split between the other two.
      if (i < 8) target[8][n - 1 - i] = on;
      else target[n - 15 + i][8] = on;
    }
    target[n - 8][8] = true;
  };
  writeFormat(grid, 0);

  const free = grid.map((row) => row.map((v) => v === null));
  const bits = codewords(bytes, version).flatMap((w) => Array.from({ length: 8 }, (_, i) => (w >> (7 - i)) & 1));
  let k = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i;
      for (const c of [right, right - 1]) if (free[r][c]) grid[r][c] = bits[k++] === 1;
    }
  }

  let best: boolean[][] = [];
  let lowest = Infinity;
  MASKS.forEach((flip, mask) => {
    const tried = grid.map((row, r) => row.map((v, c) => (free[r][c] && flip(r, c) ? !v : !!v)));
    writeFormat(tried, mask);
    const score = penalty(tried);
    if (score < lowest) {
      lowest = score;
      best = tried;
    }
  });
  return best;
}

/** The dark squares as one SVG path, in units of one square. Runs are joined, so it stays short. */
export function qrPath(text: string): { size: number; d: string } {
  const grid = qrCode(text);
  let d = '';
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (row[x + w]) w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w;
    }
  });
  return { size: grid.length, d };
}

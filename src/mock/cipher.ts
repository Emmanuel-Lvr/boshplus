/**
 * ChaCha20 (RFC 8439), used to lock a mock paper that is sent to phones before its start hour. The server locks it with the
 * paper's key (src/server/mock.ts) and only hands that key out at the start hour; the phone unlocks it here. Written out in
 * plain TypeScript because both sides need it and React Native has no built-in cipher; checked against the RFC's own numbers.
 */

const rotl = (x: number, n: number) => (x << n) | (x >>> (32 - n));

function block(key: Uint32Array, counter: number, nonce: Uint32Array, out: Uint8Array) {
  const s = new Uint32Array(16);
  s.set([0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]);
  s.set(key, 4);
  s[12] = counter;
  s.set(nonce, 13);
  const w = Uint32Array.from(s);
  const quarter = (a: number, b: number, c: number, d: number) => {
    w[a] += w[b];
    w[d] = rotl(w[d] ^ w[a], 16);
    w[c] += w[d];
    w[b] = rotl(w[b] ^ w[c], 12);
    w[a] += w[b];
    w[d] = rotl(w[d] ^ w[a], 8);
    w[c] += w[d];
    w[b] = rotl(w[b] ^ w[c], 7);
  };
  for (let i = 0; i < 10; i++) {
    quarter(0, 4, 8, 12);
    quarter(1, 5, 9, 13);
    quarter(2, 6, 10, 14);
    quarter(3, 7, 11, 15);
    quarter(0, 5, 10, 15);
    quarter(1, 6, 11, 12);
    quarter(2, 7, 8, 13);
    quarter(3, 4, 9, 14);
  }
  for (let i = 0; i < 16; i++) {
    const v = (w[i] + s[i]) >>> 0;
    out[i * 4] = v & 255;
    out[i * 4 + 1] = (v >>> 8) & 255;
    out[i * 4 + 2] = (v >>> 16) & 255;
    out[i * 4 + 3] = v >>> 24;
  }
}

const words = (b: Uint8Array) => Uint32Array.from({ length: b.length / 4 }, (_, i) => (b[i * 4] | (b[i * 4 + 1] << 8) | (b[i * 4 + 2] << 16) | (b[i * 4 + 3] << 24)) >>> 0);

/** Locks or unlocks (it is the same operation) with a 32-byte key and a 12-byte nonce. */
export function chacha20(key: Uint8Array, nonce: Uint8Array, data: Uint8Array, counter = 1): Uint8Array {
  if (key.length !== 32 || nonce.length !== 12) throw new Error('chacha20 needs a 32-byte key and a 12-byte nonce');
  const k = words(key);
  const n = words(nonce);
  const stream = new Uint8Array(64);
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 64) {
    block(k, counter + i / 64, n, stream);
    for (let j = 0; j < 64 && i + j < data.length; j++) out[i + j] = data[i + j] ^ stream[j];
  }
  return out;
}

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export function fromHex(hex: string): Uint8Array {
  if (!/^([0-9a-f]{2})*$/.test(hex)) throw new Error('not hex');
  return Uint8Array.from({ length: hex.length / 2 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
}

/** Text to UTF-8 bytes and back, without TextDecoder (not in every phone's JavaScript). */
export const toBytes = (text: string) => {
  const raw = encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
export const toText = (bytes: Uint8Array) => decodeURIComponent(Array.from(bytes, (b) => `%${b.toString(16).padStart(2, '0')}`).join(''));

/** What is stored on the phone before the hour: unreadable without the key. */
export interface LockedPack {
  nonce: string;
  data: string;
}

export const lock = (value: unknown, keyHex: string, nonce: Uint8Array): LockedPack => ({ nonce: toHex(nonce), data: toHex(chacha20(fromHex(keyHex), nonce, toBytes(JSON.stringify(value)))) });

/** The locked value, or null when the key is not the right one (or the pack is damaged). */
export function unlock<T>(pack: LockedPack, keyHex: string): T | null {
  try {
    return JSON.parse(toText(chacha20(fromHex(keyHex), fromHex(pack.nonce), fromHex(pack.data)))) as T;
  } catch {
    return null;
  }
}

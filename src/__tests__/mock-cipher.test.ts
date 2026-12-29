/** @jest-environment node */
import { createCipheriv, randomBytes } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';

import { chacha20, fromHex, lock, toBytes, toHex, toText, unlock } from '@/mock/cipher';

describe('the lock on a mock paper', () => {
  it("gives the RFC 8439 example's exact bytes (section 2.4.2)", () => {
    const key = fromHex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f');
    const text = "Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.";
    expect(toHex(chacha20(key, fromHex('000000000000004a00000000'), toBytes(text)))).toBe(
      '6e2e359a2568f98041ba0728dd0d6981e97e7aec1d4360c20a27afccfd9fae0bf91b65c5524733ab8f593dabcd62b3571639d624e65152ab8f530c359f0861d807ca0dbf500d6a6156a38e088a22b65e52bc514d16ccf806818ce91ab77937365af90bbf74a35be6b40b8eedf2785e42874d',
    );
  });
  it("agrees with Node's own ChaCha20 on random keys and lengths", () => {
    for (const n of [0, 1, 63, 64, 65, 1000]) {
      const [key, nonce, data] = [randomBytes(32), randomBytes(12), randomBytes(n)];
      const iv = Buffer.concat([Buffer.from([1, 0, 0, 0]), nonce]);
      const theirs = createCipheriv('chacha20', key, iv).update(data);
      expect(toHex(chacha20(new Uint8Array(key), new Uint8Array(nonce), new Uint8Array(data)))).toBe(theirs.toString('hex'));
    }
  });
  it('locks and opens a paper with accents, maths and symbols, and says no to the wrong key', () => {
    const paper = [{ prompt: 'Résous √(x² − 1) ≤ 3', options: ['œuvre', 'π/2'], topic: 'Algèbre' }];
    const key = toHex(randomBytes(32));
    const pack = lock(paper, key, new Uint8Array(randomBytes(12)));
    expect(JSON.stringify(pack)).not.toContain('sous');
    expect(unlock(pack, key)).toEqual(paper);
    expect(unlock(pack, toHex(randomBytes(32)))).toBeNull();
    expect(unlock({ ...pack, data: 'zz' }, key)).toBeNull();
  });
  it('turns text into UTF-8 and back', () => {
    expect(toText(toBytes('été 𝑥 ≈ ½'))).toBe('été 𝑥 ≈ ½');
    expect([...toBytes('é')]).toEqual([0xc3, 0xa9]);
  });
});

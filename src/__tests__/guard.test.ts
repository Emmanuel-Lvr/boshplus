/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { guard, identityOf } from '@/server/guard';

const request = (id?: string) => new Request('http://localhost/api', { method: 'POST', headers: id ? { 'x-bosh-client': id } : { 'x-forwarded-for': '9.9.9.9' } });

describe('AI route guard', () => {
  it('lets a device through up to the per-minute limit, then refuses with 429', async () => {
    const results: (number | 'ok')[] = [];
    for (let i = 0; i < 14; i++) {
      const blocked = await guard(request('device-aaaa-bbbb-cccc'), 'transcribe');
      results.push(blocked ? blocked.status : 'ok');
    }
    expect(results.slice(0, 10).every((r) => r === 'ok')).toBe(true);
    expect(results.slice(10).every((r) => r === 429)).toBe(true);
  });

  it('counts each device separately', async () => {
    for (let i = 0; i < 12; i++) await guard(request('device-one-1111-2222'), 'ocr');
    expect(await guard(request('device-two-3333-4444'), 'ocr')).toBeNull();
  });

  it('falls back to the IP when the install id is missing or malformed', () => {
    expect(identityOf(new Request('http://x', { headers: { 'x-bosh-client': 'bad id!', 'x-forwarded-for': '1.2.3.4, 5.6.7.8' } }))).toBe('ip:1.2.3.4');
    expect(identityOf(request('device-aaaa-bbbb-cccc'))).toBe('c:device-aaaa-bbbb-cccc');
  });
});

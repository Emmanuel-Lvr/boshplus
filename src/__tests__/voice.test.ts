/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { speechKey, splitForSpeech } from '@/lib/speech-text';
import { isQuotaError, retryDelayMs } from '@/server/speak';
import { chooseVoice } from '@/lib/voices';

describe('splitForSpeech', () => {
  it('keeps whole sentences together up to the limit', () => {
    const pieces = splitForSpeech('One is short. Two is short too. Three follows here. Four ends it.', 40);
    expect(pieces.every((p) => p.length <= 40)).toBe(true);
    expect(pieces.join(' ')).toBe('One is short. Two is short too. Three follows here. Four ends it.');
  });

  it('cuts a very long sentence at a comma or space instead of mid-word', () => {
    const long = 'This sentence goes on and on, with many clauses, and keeps going, until it must be cut somewhere sensible by the splitter';
    const pieces = splitForSpeech(long, 50);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((p) => p.length <= 50)).toBe(true);
    expect(pieces.join(' ').replace(/\s+/g, ' ')).toBe(long);
  });

  it('returns at most `limit` pieces and nothing for empty text', () => {
    expect(splitForSpeech('A b. C d. E f. G h. I j.', 6, 3)).toHaveLength(3);
    expect(splitForSpeech('   ')).toEqual([]);
  });

  it('gives the same key for the same text and different keys for different text', () => {
    expect(speechKey('hello')).toBe(speechKey('hello'));
    expect(speechKey('hello')).not.toBe(speechKey('hello!'));
  });
});

describe('chooseVoice', () => {
  const v = (name: string, language: string, quality?: string) => ({ identifier: `id.${name}`, name, language, quality });

  it('prefers premium and enhanced voices, and skips novelty ones', () => {
    const voices = [v('Fred', 'en-US'), v('Samantha', 'en-US'), v('Daniel (Enhanced)', 'en-GB', 'Enhanced'), v('Zarvox', 'en-US')];
    expect(chooseVoice(voices, 'en')?.name).toBe('Daniel (Enhanced)');
  });

  it('picks by language', () => {
    const voices = [v('Daniel', 'en-GB'), v('Thomas', 'fr-FR'), v('Amelie', 'fr-CA')];
    expect(chooseVoice(voices, 'fr')?.name).toBe('Thomas');
  });

  it('prefers network voices on Android', () => {
    const voices = [v('en-us-x-sfg-local', 'en-US'), v('en-us-x-tpf-network', 'en-US')];
    expect(chooseVoice(voices, 'en')?.name).toBe('en-us-x-tpf-network');
  });

  it('returns nothing when the phone has no voice for the language', () => {
    expect(chooseVoice([v('Daniel', 'en-GB')], 'fr')).toBeUndefined();
  });
});

describe('retryDelayMs', () => {
  it('reads how long Google says to wait', () => {
    expect(retryDelayMs('Please retry in 1h40m39s or upgrade')).toBe((3600 + 40 * 60 + 39) * 1000);
    expect(retryDelayMs('Please retry in 25s')).toBe(25_000);
    expect(retryDelayMs('something unrelated')).toBe(600_000);
  });
});

describe('isQuotaError', () => {
  it('recognises quota failures whatever the error class', () => {
    expect(isQuotaError(new Error('429 Rate limit exceeded for model x (limit: 10 requests per day on Free Tier)'))).toBe(true);
    expect(isQuotaError({ status: 429, message: 'busy' })).toBe(true);
    expect(isQuotaError(new Error('RESOURCE_EXHAUSTED: quota'))).toBe(true);
    expect(isQuotaError(new Error('Request timed out'))).toBe(false);
  });
});

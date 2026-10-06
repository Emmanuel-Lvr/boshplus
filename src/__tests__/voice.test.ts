/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { piecesForSpeech, speechKey, splitForSpeech } from '@/lib/speech-text';
import { isQuotaError, retryDelayMs, timeoutBlockMs } from '@/server/speak';
import { chooseVoice, voiceTier } from '@/lib/voices';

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

describe('piecesForSpeech', () => {
  const answer =
    'A derivative measures how fast something changes. Think of the speedometer in a car, which shows your speed at one instant. ' +
    'To find it, you take the limit of the slope between two points as they come together. Then you simplify the result. ' +
    'For example, the derivative of x squared is two x. That means the slope doubles as x grows.';

  it('starts with a short piece so the voice can begin sooner, and loses no words', () => {
    const pieces = piecesForSpeech(answer);
    expect(pieces[0].length).toBeLessThanOrEqual(110);
    expect(pieces.join(' ')).toBe(answer);
  });

  it('leaves a short answer as one piece', () => {
    expect(piecesForSpeech('Well done, that is correct.')).toEqual(['Well done, that is correct.']);
    expect(piecesForSpeech('')).toEqual([]);
  });

  it('keeps every word of an opening made of many short sentences', () => {
    const many = Array.from({ length: 14 }, (_, i) => `Sentence number ${i + 1} is here.`).join(' ');
    const pieces = piecesForSpeech(many.slice(0, 500));
    expect(pieces.join(' ').replace(/\s+/g, ' ')).toBe(splitForSpeech(many.slice(0, 500), 520, 6).join(' '));
  });
});

describe('timeoutBlockMs', () => {
  it('waits longer each time a model keeps timing out, up to half an hour', () => {
    expect(timeoutBlockMs(1)).toBe(90_000);
    expect(timeoutBlockMs(2)).toBe(270_000);
    expect(timeoutBlockMs(3)).toBe(810_000);
    expect(timeoutBlockMs(10)).toBe(30 * 60_000);
  });
});

describe('chooseVoice', () => {
  const v = (name: string, language: string, quality?: string) => ({ identifier: `id.${name}`, name, language, quality });

  it('prefers premium and enhanced voices, and skips novelty ones', () => {
    const voices = [v('Fred', 'en-US'), v('Samantha', 'en-US'), v('Daniel (Enhanced)', 'en-GB', 'Enhanced'), v('Zarvox', 'en-US')];
    expect(chooseVoice(voices, 'en')?.name).toBe('Daniel (Enhanced)');
  });

  it('skips the old robotic voices even when nothing better is installed', () => {
    expect(chooseVoice([v('Kathy', 'en-US'), v('Vicki', 'en-US')], 'en')).toBeUndefined();
    expect(chooseVoice([v('Kathy', 'en-US'), v('Samantha', 'en-US')], 'en')?.name).toBe('Samantha');
  });

  it('picks by language', () => {
    const voices = [v('Daniel', 'en-GB'), v('Thomas', 'fr-FR'), v('Amelie', 'fr-CA')];
    expect(chooseVoice(voices, 'fr')?.name).toBe('Thomas');
  });

  it('prefers network voices on Android', () => {
    const voices = [v('en-us-x-sfg-local', 'en-US'), v('en-us-x-tpf-network', 'en-US')];
    expect(chooseVoice(voices, 'en')?.name).toBe('en-us-x-tpf-network');
  });

  it('picks a downloaded Premium iPhone voice over an Enhanced one and the basic one', () => {
    const voices = [
      { identifier: 'com.apple.voice.compact.en-GB.Daniel', name: 'Daniel', language: 'en-GB', quality: 'Default' },
      { identifier: 'com.apple.voice.enhanced.en-GB.Daniel', name: 'Daniel (Enhanced)', language: 'en-GB', quality: 'Enhanced' },
      { identifier: 'com.apple.voice.premium.en-US.Zoe', name: 'Zoe', language: 'en-US', quality: 'Default' },
    ];
    expect(chooseVoice(voices, 'en')?.identifier).toBe('com.apple.voice.premium.en-US.Zoe');
  });

  it('returns nothing when the phone has no voice for the language', () => {
    expect(chooseVoice([v('Daniel', 'en-GB')], 'fr')).toBeUndefined();
  });
});

describe('voiceTier', () => {
  const v = (name: string, identifier: string, quality?: string) => ({ identifier, name, language: 'en-GB', quality });

  it('tells a basic voice from a natural one', () => {
    expect(voiceTier(v('Daniel', 'com.apple.voice.compact.en-GB.Daniel', 'Default'))).toBe('basic');
    expect(voiceTier(v('Daniel', 'com.apple.voice.enhanced.en-GB.Daniel', 'Enhanced'))).toBe('enhanced');
    expect(voiceTier(v('Zoe (Premium)', 'x', 'Default'))).toBe('premium');
    expect(voiceTier(v('Zoe', 'com.apple.voice.premium.en-US.Zoe', 'Default'))).toBe('premium');
    expect(voiceTier(v('en-us-x-tpf-network', 'en-us-x-tpf-network'))).toBe('enhanced');
    expect(voiceTier(v('en-us-x-sfg-local', 'en-us-x-sfg-local'))).toBe('basic');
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

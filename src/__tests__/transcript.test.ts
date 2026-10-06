/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { cleanTranscript } from '@/server/transcribe';

describe('cleanTranscript', () => {
  it('treats placeholders for silence as no speech', () => {
    for (const raw of ['<noise>', '[silence]', '(background noise)', '  <noise>.  ', '']) expect(cleanTranscript(raw)).toBe('');
  });

  it('keeps real speech, including brackets inside a sentence', () => {
    expect(cleanTranscript('Explain the product rule.')).toBe('Explain the product rule.');
    expect(cleanTranscript('What is f(x) when x is 2?')).toBe('What is f(x) when x is 2?');
  });
});

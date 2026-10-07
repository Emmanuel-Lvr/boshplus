/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { cleanTranscript } from '@/server/transcribe';

describe('cleanTranscript', () => {
  it('treats placeholders for silence as no speech', () => {
    for (const raw of ['<noise>', '[silence]', '(background noise)', '  <noise>.  ', '']) expect(cleanTranscript(raw)).toBe('');
  });

  it('treats a bare timestamp, which a model may write for a silent recording, as no speech', () => {
    for (const raw of ['00:00', '0:00', '00:03.5', '00:00:02', ' "00:00" ']) expect(cleanTranscript(raw)).toBe('');
  });

  it('keeps real speech, including brackets inside a sentence', () => {
    expect(cleanTranscript('Explain the product rule.')).toBe('Explain the product rule.');
    expect(cleanTranscript('What is f(x) when x is 2?')).toBe('What is f(x) when x is 2?');
    expect(cleanTranscript('Why does the meeting run from 10:30 to 11:00?')).toBe('Why does the meeting run from 10:30 to 11:00?');
    expect(cleanTranscript('Solve 3:4 = x:12')).toBe('Solve 3:4 = x:12');
  });
});

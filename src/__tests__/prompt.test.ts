/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { systemPromptFor } from '@/server/tutor-prompt';

const profile = { path: 'GCE_AL' as const, subjects: ['al-math', 'al-physics'] };

describe('tutor system prompt', () => {
  it('defaults to guided teaching and bans LaTeX', () => {
    const p = systemPromptFor(profile);
    expect(p).toContain('Guide the student');
    expect(p).toContain('NEVER use LaTeX');
  });

  it('switches to direct answers', () => {
    expect(systemPromptFor(profile, { mode: 'direct' })).toContain('direct answers');
  });

  it('keeps to the chosen subject, and ignores subjects it does not know', () => {
    expect(systemPromptFor(profile, { focus: 'al-physics' })).toContain('working on Physics');
    expect(systemPromptFor(profile, { focus: 'not-a-subject' })).not.toContain('FOCUS.');
  });

  it('answers in French when asked', () => {
    expect(systemPromptFor(profile, { language: 'fr' })).toContain('answer in French');
  });

  it('never mixes in another level', () => {
    expect(systemPromptFor(profile)).toContain('GCE Advanced Level');
    expect(systemPromptFor(profile)).toContain('ONLY for');
  });
});

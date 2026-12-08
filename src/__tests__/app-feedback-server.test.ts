import { describe, expect, it } from '@jest/globals';

import { parseFeedback } from '@/server/feedback';

describe('the private "Rate the app" note', () => {
  it('keeps the stars, known topics (once each) and a clean note', () => {
    expect(parseFeedback({ stars: 2, topics: ['questions', 'questions', 'hack', 'speed'], note: '  The quiz \u0007froze  ', platform: 'ios' })).toEqual({ stars: 2, topics: ['questions', 'speed'], note: 'The quiz  froze', platform: 'ios' });
  });

  it('refuses a note with no stars, wrong stars, or nothing to say', () => {
    expect(parseFeedback({ stars: 0, topics: ['lessons'] })).toBeNull();
    expect(parseFeedback({ stars: 6, topics: ['lessons'] })).toBeNull();
    expect(parseFeedback({ stars: 2.5, topics: ['lessons'] })).toBeNull();
    expect(parseFeedback({ stars: 3, topics: [], note: '   ' })).toBeNull();
    expect(parseFeedback(null)).toBeNull();
  });

  it('cuts a long note and drops an unknown platform', () => {
    const f = parseFeedback({ stars: 1, note: 'x'.repeat(5000), platform: 'windows' });
    expect(f?.note.length).toBe(1000);
    expect(f?.platform).toBe('');
  });
});

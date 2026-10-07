import { describe, expect, it } from '@jest/globals';

import { tutorSubtitle } from '@/data/tutor';

describe("tutorSubtitle (the line under Professor Ollie's name)", () => {
  it('shows the level and the subject', () => {
    expect(tutorSubtitle({ path: 'GCE_OL', subjects: ['ol-physics'] })).toBe('GCE O/L · Physics');
    expect(tutorSubtitle({ path: 'GCE_AL', subjects: ['al-chem'] })).toBe('GCE A/L · Chemistry');
  });

  it('writes the subjects out, not just a count, while they fit', () => {
    expect(tutorSubtitle({ path: 'GCE_OL', subjects: ['ol-physics', 'ol-chem'] })).toBe('GCE O/L · Physics, Chemistry');
    // Too long with the level in front, so the level is left out and every subject stays.
    expect(tutorSubtitle({ path: 'GCE_OL', subjects: ['ol-chem', 'ol-physics', 'ol-bio'] })).toBe('Chemistry, Physics, Biology');
  });

  it('leaves the level out, rather than cutting the subject off, when the whole line would be too long', () => {
    expect(tutorSubtitle({ path: 'GCE_AL', subjects: ['al-math'] })).toBe('Pure Mathematics with Mechanics');
  });

  it('says how many more there are, in words, when the subjects do not all fit', () => {
    expect(tutorSubtitle({ path: 'GCE_OL', subjects: ['ol-chem', 'ol-physics', 'ol-bio', 'ol-math', 'ol-english'] })).toBe('Chemistry, Physics, Biology +2 more');
    expect(tutorSubtitle({ path: 'GCE_AL', subjects: ['al-math', 'al-physics'] })).toBe('Pure Mathematics with Mechanics +1 more');
  });

  it('speaks French', () => {
    expect(tutorSubtitle({ path: 'GCE_OL', subjects: ['ol-chem', 'ol-physics', 'ol-bio', 'ol-math', 'ol-english'] }, 'fr')).toBe('Chemistry, Physics +3 de plus');
  });

  it('shows just the level when no subject is picked, or the ids are unknown', () => {
    expect(tutorSubtitle({ path: 'GCE_AL', subjects: [] })).toBe('GCE A/L');
    expect(tutorSubtitle({ path: 'HND', subjects: ['not-a-subject'] })).toBe('HND');
  });
});

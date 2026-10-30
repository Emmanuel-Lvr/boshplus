import { describe, expect, it } from '@jest/globals';

import { ACADEMIC_PATHS, getSubjectsForAcademicPath } from '@/academic';
import { getActiveCourse } from '@/content';
import { lessonForSpeech, plainForSpeech } from '@/lib/speech-text';

describe('a lesson read aloud', () => {
  const lesson = {
    title: 'Radians and arcs',
    blocks: [
      { type: 'text' as const, text: 'An angle can be **measured** in radians' },
      { type: 'definition' as const, term: 'Radian', text: 'the angle where the arc equals the radius.' },
      { type: 'formula' as const, title: 'Arc length', lines: ['s = rθ'] },
      { type: 'example' as const, title: 'Find the arc', question: 'r = 4 and θ = 2', steps: ['s = 4 × 2'], answer: '8' },
      { type: 'takeaway' as const, text: 'Always use radians in calculus.' },
      { type: 'check' as const, prompt: 'What is 180° in radians?' },
    ],
  };

  it('reads the title and every block in order, as sentences, without the formatting', () => {
    const text = lessonForSpeech(lesson);
    expect(text.startsWith('Radians and arcs.')).toBe(true);
    expect(text).toContain('An angle can be measured in radians.');
    expect(text).toContain('Radian: the angle where the arc equals the radius.');
    expect(text).toContain('Arc length. s = rθ.');
    expect(text).toContain('Example. Find the arc.');
    expect(text).toContain('So the answer is 8.');
    expect(text).toContain('Key takeaway: Always use radians in calculus.');
    expect(text).not.toContain('**');
    // The quick check is for answering on screen, so it is not read.
    expect(text).not.toContain('180');
  });

  it('keeps every real lesson within what one reading can say, so nothing is cut off', () => {
    const lengths: { id: string; length: number }[] = [];
    for (const path of ACADEMIC_PATHS) {
      const course = getActiveCourse(path, getSubjectsForAcademicPath(path).map((x) => x.id));
      for (const unit of course?.units ?? []) {
        for (const lesson of unit.lessons) lengths.push({ id: lesson.id, length: plainForSpeech(lessonForSpeech(lesson as never)).length });
      }
    }
    expect(lengths.length).toBeGreaterThan(0);
    // The voice makes the text in at most six pieces of 520 characters (src/lib/speech-text.ts `piecesForSpeech`).
    const tooLong = lengths.filter((l) => l.length > 3000);
    expect(tooLong).toEqual([]);
  });
});

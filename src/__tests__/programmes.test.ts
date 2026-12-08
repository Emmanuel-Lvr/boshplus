import { describe, expect, it, jest } from '@jest/globals';

import { getActiveCourse, getCourses, setDownloadedLessons } from '@/content';
import type { GeneratedLesson } from '@/server/lessons/engine';
import { planSubject } from '@/server/lessons/plan';
import { publishedIndex, type LessonRow } from '@/server/lessons/publish';
import { getProgramme, parseCourses } from '@/server/programmes';
import { subjectTag } from '@/lessons/studio-labels';

jest.mock('expo-network', () => ({ NetworkStateType: { WIFI: 'WIFI' }, getNetworkStateAsync: async () => ({ type: 'WIFI', isConnected: true }) }));
jest.mock('expo-image', () => ({ Image: { prefetch: jest.fn(async () => true) } }));
jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));

const SWE = 'hnd-computer-engineering-software-engineering';

describe('the course map', () => {
  it('reads a programme digest into courses and chapters', () => {
    const courses = parseCourses('Objective: x\n- SWE114 Introduction to algorithms: 1. Introduction to algorithms; 2. Algorithm approaches: greedy; 3. Sorting:\n- SWE116 Multimedia data processing\n- not a course line');
    expect(courses).toEqual([
      { code: 'SWE114', name: 'Introduction to algorithms', chapters: ['Introduction to algorithms', 'Algorithm approaches: greedy', 'Sorting'] },
      { code: 'SWE116', name: 'Multimedia data processing', chapters: [] },
    ]);
  });

  it('holds every course of HND Software Engineering, and BTS programmes in French', () => {
    const swe = getProgramme(SWE)!;
    expect(swe).toMatchObject({ path: 'HND', lang: 'en' });
    expect(swe.courses.length).toBeGreaterThan(15);
    expect(swe.courses.find((c) => c.code === 'SWE114')?.chapters[0]).toBe('Introduction to algorithms');
    expect(getProgramme('bts-agroequipement')?.lang).toBe('fr');
    expect(getProgramme('al-bio')).toBeUndefined();
  });

  it('plans a programme without the AI: a unit per course, a lesson per chapter', async () => {
    const plan = await planSubject(SWE, 'HND', null);
    expect(plan).toMatchObject({ subjectId: SWE, path: 'HND', lang: 'en', split: false });
    const algorithms = plan.lessons.filter((l) => l.unit === 'SWE114 Introduction to algorithms');
    expect(algorithms.map((l) => l.topic)[0]).toBe('Introduction to algorithms');
    expect(plan.lessons.map((l) => l.order)).toEqual(plan.lessons.map((_, i) => i + 1));
    await expect(planSubject(SWE, 'BTS', null)).rejects.toThrow();
    expect(subjectTag(SWE)).toMatch(/^HND Computer Engineering/);
  });
});

const lesson = (title: string, unit: string, order: number): GeneratedLesson =>
  ({ title, subjectId: SWE, subject: 'SWE', topic: title, level: 'HND', lang: 'en', minutes: 10, introduction: 'Intro.', objectives: [], prerequisites: [], sections: [], applications: [], summary: 'S.', keyPoints: [], revisionQuestions: [], exercises: [], references: [], refusedDiagrams: [], unit, order }) as GeneratedLesson;

describe('programme lessons on phones', () => {
  const rows: LessonRow[] = [
    { id: 1, subjectId: SWE, topic: 'Sorting', lang: 'en', version: 1, status: 'approved', content: lesson('Sorting', 'SWE114 Introduction to algorithms', 3) },
    { id: 2, subjectId: SWE, topic: 'Normalization', lang: 'en', version: 1, status: 'approved', content: lesson('Normalization', 'SWE124 Database and MERISE I', 9) },
  ];

  it('go to that programme only, as one course whose units are its courses', () => {
    const mine = publishedIndex(rows, 'HND', 'en', SWE);
    expect(mine.courses).toEqual([expect.objectContaining({ id: `gen-${SWE}`, specialty: SWE, path: 'HND' })]);
    expect(mine.lessons.map((l) => l.unitTitle)).toEqual(['SWE114 Introduction to algorithms', 'SWE124 Database and MERISE I']);
    expect(publishedIndex(rows, 'HND', 'en', 'hnd-agricultural-engineering').lessons).toEqual([]);
    expect(publishedIndex(rows, 'HND', 'en').lessons).toEqual([]);
  });

  it('become the active course of that programme’s students, and stay hidden from others', () => {
    const index = publishedIndex(rows, 'HND', 'en', SWE);
    setDownloadedLessons(
      index.lessons.map((l) => ({ courseId: l.courseId, unitId: l.unitId, unitTitle: l.unitTitle, order: l.order, lesson: { id: l.id, title: l.title, minutes: l.minutes, xp: l.xp, blocks: [], questions: [], remote: true } })),
      index.courses.map((c) => ({ id: c.id, academicPath: c.path, subjectId: c.subjectId, subject: c.subject, level: c.level, levelTag: c.levelTag, icon: c.icon, theme: c.theme, specialty: c.specialty })),
    );
    try {
      expect(getActiveCourse('HND', [], SWE)?.id).toBe(`gen-${SWE}`);
      expect(getActiveCourse('HND', [], SWE)?.units.map((u) => u.title)).toEqual(['SWE114 Introduction to algorithms', 'SWE124 Database and MERISE I']);
      expect(getActiveCourse('HND', [], 'hnd-agricultural-engineering')?.id).not.toBe(`gen-${SWE}`);
      expect(getCourses('HND').some((c) => c.id === `gen-${SWE}`)).toBe(true);
    } finally {
      setDownloadedLessons([], []);
    }
  });
});

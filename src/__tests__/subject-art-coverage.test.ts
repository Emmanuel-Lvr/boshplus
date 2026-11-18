import { describe, expect, it } from '@jest/globals';

import { subjectArt } from '@/academic/subject-art';
import { getSpecializations, getSubjectsForAcademicPath } from '@/academic/subjects';
import { artForSubjectName } from '@/components/hnd/HndUi';

/** Every subject the app can show, on every path and HND/BTS programme. */
function allSubjects() {
  const seen = new Map<string, { id: string; name: string }>();
  for (const path of ['GCE_OL', 'GCE_AL', 'HND', 'BTS'] as const) {
    for (const s of getSubjectsForAcademicPath(path)) seen.set(s.id, s);
    for (const sp of getSpecializations(path)) for (const s of getSubjectsForAcademicPath(path, sp.id)) seen.set(s.id, s);
  }
  return [...seen.values()];
}

describe('subject pictures', () => {
  it('has a picture for every subject, so no screen falls back to a plain icon', () => {
    const missing = allSubjects()
      .filter((s) => !subjectArt(s.id))
      .map((s) => `${s.id} (${s.name})`);
    expect(missing).toEqual([]);
  });

  it('finds the picture for each subject name written on the HND past papers, typos included', () => {
    const names = ['Law and Citizenship Education', 'French Language', 'French', 'Discrete Mathematics', 'Digital Literacy', 'Digital Electronics', 'Enterprise Creation and Entrepreneurship', 'English Language', 'English', 'Computer Technology', 'Case Study', 'Cass Study', 'System Analysis and Design', 'Information Systems', 'Information System', 'Practice of Computer', 'PRACTICE OF COMPUTER', 'Engineering Mathematics'];
    expect(names.filter((n) => !artForSubjectName(n))).toEqual([]);
  });
});

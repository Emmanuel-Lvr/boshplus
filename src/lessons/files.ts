import { Directory, File, Paths } from 'expo-file-system';

import type { Lesson } from '@/content';

/**
 * Where downloaded lessons are kept on the phone: one JSON file per lesson in `<documents>/lessons/`, private to the app.
 * Files, not the app's key-value storage: that storage has small size limits on Android, and lessons add up.
 * Locations are rebuilt from the names every time (iOS changes the app's folder path on updates).
 */

const SAFE_ID = /^gen-[a-z0-9-]{3,140}$/;
const dir = () => new Directory(Paths.document, 'lessons');
const fileOf = (id: string) => {
  if (!SAFE_ID.test(id)) throw new Error('Unsafe lesson id');
  return new File(dir(), `${id}.json`);
};

export interface LessonFiles {
  write(id: string, lesson: Lesson): void;
  read(id: string): Lesson | null;
  remove(id: string): void;
}

export const lessonFiles: LessonFiles = {
  write(id, lesson) {
    const d = dir();
    if (!d.exists) d.create({ intermediates: true });
    fileOf(id).writeSync(JSON.stringify(lesson));
  },
  read(id) {
    try {
      const f = fileOf(id);
      if (!f.exists) return null;
      const lesson = JSON.parse(f.textSync()) as Lesson;
      return lesson && lesson.id === id && Array.isArray(lesson.blocks) ? lesson : null;
    } catch {
      return null;
    }
  },
  remove(id) {
    try {
      const f = fileOf(id);
      if (f.exists) f.delete();
    } catch {
      // Already gone.
    }
  },
};

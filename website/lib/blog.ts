import type { BlogPost, Dict } from '@/content';

/** The art shown on a post's card: a subject icon, or an Ollie pose. Subjects are matched by their English art file. */
export function postImage(p: BlogPost, d: Pick<Dict, 'images' | 'subjects'>) {
  const subject = d.subjects.items.find((s) => s.image.src.includes(`/subject-${p.image}.`));
  if (subject) return subject.image;
  return d.images.mascot[p.image as keyof Dict['images']['mascot']] ?? d.images.mascot.reading;
}

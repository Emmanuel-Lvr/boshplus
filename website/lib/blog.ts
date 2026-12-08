import type { BlogPost, Dict } from '@/content';

/** Each post's cover: Ollie in a full scene about the post (public/blog, 16:9 JPEG), by slug. */
const COVERS: Record<string, string> = {
  'revise-in-15-minutes': '/blog/cover-revise-15-minutes.jpg',
  'o-level-physics-paper-2': '/blog/cover-physics-paper-2.jpg',
  'a-level-biology-topics': '/blog/cover-biology-topics.jpg',
  'why-flashcards-work': '/blog/cover-flashcards.jpg',
  'first-python-program': '/blog/cover-first-python.jpg',
};

/** A post's full-width cover picture, or null for a post that has none yet (it then shows `postImage` on a tint). */
export function postCover(p: BlogPost): { src: string; width: number; height: number } | null {
  const src = COVERS[p.slug];
  return src ? { src, width: 1600, height: 900 } : null;
}

/** The art for a post with no cover: a subject icon, or an Ollie pose. Subjects are matched by their English art file. */
export function postImage(p: BlogPost, d: Pick<Dict, 'images' | 'subjects'>) {
  const subject = d.subjects.items.find((s) => s.image.src.includes(`/subject-${p.image}.`));
  if (subject) return subject.image;
  return d.images.mascot[p.image as keyof Dict['images']['mascot']] ?? d.images.mascot.reading;
}

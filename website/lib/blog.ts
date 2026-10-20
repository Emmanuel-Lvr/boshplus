import { images, subjects, type BlogPost } from '@/content';

/** The art shown on a post's card: a subject icon, or an Ollie pose. */
export function postImage(p: BlogPost) {
  const subject = subjects.items.find((s) => s.name.toLowerCase() === p.image);
  if (subject) return subject.image;
  return images.mascot[p.image as keyof typeof images.mascot] ?? images.mascot.reading;
}

import { Image } from 'expo-image';

import { Ico, type Tone } from '@/components/kit';
import { getSubject } from '@/academic/subjects';
import { subjectArt } from '@/academic/subject-art';

/**
 * A paper's or an exam's subject at the start of its row: the subject's picture (the same ones as Learn and Papers), or,
 * for a subject without one, its icon on a coloured tile. `size` is the tile's: 44 (`md`) or 36 (`sm`).
 */
export function SubjectTile({ subjectId, tone, size = 'md', fallback = 'description' }: { subjectId: string; tone: Tone; size?: 'sm' | 'md'; fallback?: string }) {
  const art = subjectArt(subjectId);
  const px = size === 'sm' ? 36 : 44;
  if (art) return <Image source={art} contentFit="contain" style={{ width: px, height: px }} accessible={false} accessibilityIgnoresInvertColors />;
  return <Ico size={size} tone={tone} icon={getSubject(subjectId)?.icon ?? fallback} iconFill={false} />;
}

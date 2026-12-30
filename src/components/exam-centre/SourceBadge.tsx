import type { ExamSource } from '@/exam-centre/catalogue';
import { useT, type StringKey } from '@/i18n';
import type { ArtName } from '@/components/ui/ArtIcon';

import { Tag, type TagTone } from './ExamParts';

/** Where a paper comes from: an AI paper always says it is not an official paper. */
const LOOK: Record<ExamSource, { art: ArtName; tone: TagTone; label: StringKey }> = {
  official: { art: 'ui-official', tone: 'sky', label: 'exams.badgeOfficial' },
  typed: { art: 'ui-typed', tone: 'sky', label: 'exams.badgeTyped' },
  ai: { art: 'ui-sparkles', tone: 'lilac', label: 'exams.badgeAi' },
};

export function SourceBadge({ source }: { source: ExamSource }) {
  const t = useT();
  const look = LOOK[source];
  return <Tag small art={look.art} tone={look.tone} label={t(look.label)} />;
}

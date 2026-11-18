import { KPill } from '@/components/kit';
import { ICON_ART } from '@/components/ui/ArtIcon';
import type { ExamSource } from '@/exam-centre/catalogue';
import { useT, type StringKey } from '@/i18n';

/** Where a paper comes from, on every card and page: an AI paper always says it is not an official paper. */
const LOOK: Record<ExamSource, { icon: string; art?: number; tone: 'gold' | 'blue' | 'violet'; label: StringKey }> = {
  official: { icon: 'verified', art: ICON_ART['ui-official'], tone: 'gold', label: 'exams.badgeOfficial' },
  typed: { icon: 'keyboard', art: ICON_ART['ui-typed'], tone: 'blue', label: 'exams.badgeTyped' },
  ai: { icon: 'auto_awesome', tone: 'violet', label: 'exams.badgeAi' },
};

export function SourceBadge({ source }: { source: ExamSource }) {
  const t = useT();
  const look = LOOK[source];
  return <KPill tone={look.tone} icon={look.icon} art={look.art} label={t(look.label)} upper style={{ alignSelf: 'flex-start' }} />;
}

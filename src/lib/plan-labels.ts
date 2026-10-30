import type { StringKey } from '@/i18n';
import type { PlanItem } from './exam-plan';

type Translate = (key: StringKey, vars?: Record<string, string | number>) => string;

/** The words for one item of the plan. */
export function planItemLabel(item: PlanItem, t: Translate): string {
  const subject = item.subject ?? '';
  switch (item.kind) {
    case 'lesson':
      return t('plan.lesson', { subject, title: item.title ?? '' });
    case 'practice':
      return item.subject ? t('plan.practice', { subject }) : t('plan.practiceAny');
    case 'catchup':
      return t('plan.catchup', { subject });
    case 'review':
      return t('plan.review');
    case 'mistakes':
      return t('plan.mistakes');
    case 'paper':
      return t('plan.paper', { subject });
    case 'exam':
      return t('plan.examDay');
  }
}

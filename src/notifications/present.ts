import type { StringKey } from '@/i18n';
import type { NotificationJson } from './api';

export type { NotificationJson };

type Translate = (key: StringKey, vars?: Record<string, string | number>) => string;

/** The words for one notification: a headline and a second line (the question it is about, or a preview). Pure, so it is easy to test. */
export function notificationText(n: NotificationJson, t: Translate): { title: string; detail: string } {
  switch (n.kind) {
    case 'reply':
      return { title: t('notifications.reply', { name: n.actor ?? t('notifications.someone') }), detail: n.body ? `“${n.body}”` : n.subject };
    case 'answer':
      return { title: t('notifications.answer', { name: n.actor ?? t('notifications.someone') }), detail: n.subject };
    case 'like':
      return { title: n.replyId ? t('notifications.likeReply') : t('notifications.likePost'), detail: n.subject };
    case 'announcement':
      return { title: n.subject, detail: n.body };
  }
}

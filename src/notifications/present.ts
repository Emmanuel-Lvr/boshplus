import type { StringKey } from '@/i18n';
import type { NotificationJson } from './api';

export type { NotificationJson };

const BADGE_NAME: Record<string, StringKey> = {
  streak7: 'notifications.badgeStreak7',
  solved100: 'notifications.badgeSolved100',
  lesson1: 'notifications.badgeLesson1',
  quizmaster: 'notifications.badgeQuizmaster',
};

/** "2 h 30 min", "45 min". */
const hours = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
};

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
    case 'badge': {
      const name = BADGE_NAME[n.subject];
      return { title: t('notifications.badge', { name: name ? t(name) : n.subject }), detail: t('notifications.badgeBody') };
    }
    case 'goal': {
      const [minutes, goal] = n.body.split('/').map(Number);
      return { title: t('notifications.goal'), detail: t('notifications.goalBody', { done: hours(minutes || 0), goal: hours(goal || 0) }) };
    }
    case 'league': {
      const [rank, total] = n.body.split('/').map(Number);
      return {
        title: rank === 1 ? t('notifications.leagueTop', { week: n.subject }) : t('notifications.league', { week: n.subject, rank: rank || 0 }),
        detail: t('notifications.leagueBody', { rank: rank || 0, total: total || 0 }),
      };
    }
    case 'invite': {
      const name = n.actor ?? t('notifications.someone');
      if (n.subject === 'cheer') return { title: t('notifications.inviteCheer', { name }), detail: t(n.body === '2' ? 'invite.cheer2' : n.body === '3' ? 'invite.cheer3' : 'invite.cheer1') };
      if (n.subject === 'done') return { title: t('notifications.inviteDone', { name }), detail: t(n.body === '3' ? 'notifications.inviteDoneBody' : 'notifications.inviteDoneLate') };
      return { title: t('notifications.inviteJoined', { name }), detail: t('notifications.inviteJoinedBody') };
    }
  }
}

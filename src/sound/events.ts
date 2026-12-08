import type { CueName } from './registry';

/**
 * What happens in the app, and the sound it makes. Screens say what happened (`playEvent('sheet.open')`) and this table
 * decides how it sounds, so a sound can be changed for the whole app in one place. docs/sound-effects.md lists them all
 * with where each is used.
 */
export const SOUND_EVENTS = {
  // A. Interactions
  'tab.change': 'tap',
  'chip.on': 'pick',
  'chip.off': 'unpick',
  'segment.change': 'pick',
  'toggle.on': 'toggleOn',
  'toggle.off': 'toggleOff',
  'answer.pick': 'select',
  'clipboard.copy': 'copy',
  'message.send': 'send',

  // B. Navigation
  'nav.back': 'back',
  'sheet.open': 'open',
  'sheet.close': 'close',

  // C. Success
  'answer.right': 'correct',
  'answer.combo': 'combo',
  'lesson.complete': 'complete',
  'result.perfect': 'perfect',
  'result.pass': 'complete',
  'result.low': 'tryAgain',
  'action.saved': 'success',
  'task.check': 'check',

  // D. Errors and warnings
  'answer.wrong': 'wrong',
  'action.failed': 'error',
  'action.warning': 'warning',
  'content.locked': 'blocked',
  'item.deleted': 'delete',

  // E. Notifications
  'notification.arrive': 'notification',
  'message.receive': 'receive',

  // F. Gamification and rewards
  'xp.reward': 'reward',
  'badge.earned': 'badge',
  'achievement.unlocked': 'achievement',
  'chest.open': 'bonus',
  'streak.kept': 'streak',
  'level.up': 'levelUp',

  // G. Loading, AI and sessions
  'ollie.reply': 'reply',
  'mic.on': 'micOn',
  'mic.off': 'micOff',
  'timer.start': 'start',
  'timer.stop': 'stop',
  'timer.phase': 'checkpoint',
} as const satisfies Record<string, CueName>;

export type SoundEvent = keyof typeof SOUND_EVENTS;

import { rpc, type DbConfig } from './supabase';

/**
 * "Rate the app": the private note a student sends after 1 to 3 stars (supabase/migrations/0024_app_feedback.sql). Only the
 * BoshPlus team reads them; nothing is posted anywhere.
 */

export const FEEDBACK_TOPICS = ['lessons', 'questions', 'ollie', 'papers', 'speed', 'other'] as const;
export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number];
const PLATFORMS = ['ios', 'android', 'web'] as const;

export interface FeedbackInput {
  stars: number;
  topics: FeedbackTopic[];
  note: string;
  platform: '' | (typeof PLATFORMS)[number];
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f]+/g, ' ').trim().slice(0, max) : '');

export function parseFeedback(raw: any): FeedbackInput | null {
  const stars = Number(raw?.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return null;
  const topics = Array.isArray(raw?.topics) ? [...new Set(raw.topics.filter((t: unknown): t is FeedbackTopic => FEEDBACK_TOPICS.includes(t as FeedbackTopic)))] as FeedbackTopic[] : [];
  const note = clean(raw?.note, 1000);
  if (topics.length === 0 && !note) return null;
  const platform = PLATFORMS.includes(raw?.platform) ? (raw.platform as FeedbackInput['platform']) : '';
  return { stars, topics, note, platform };
}

export const feedbackDb = {
  send: async (userId: string, f: FeedbackInput, config?: DbConfig | null): Promise<{ ok: true } | { error: 'slow_down' | 'bad_request' }> => {
    const raw = await rpc<any>('af_send', { p_user: userId, p_stars: f.stars, p_topics: f.topics, p_note: f.note, p_platform: f.platform }, config);
    if (raw?.ok === true) return { ok: true };
    return { error: raw?.error === 'slow_down' ? 'slow_down' : 'bad_request' };
  },
};

/** Account deletion (0024). */
export const eraseFeedback = (userId: string, config?: DbConfig | null) => rpc<number>('af_delete_user', { p_user: userId }, config);

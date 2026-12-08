import { Platform } from 'react-native';

import { postJson } from './api';

export type FeedbackTopic = 'lessons' | 'questions' | 'ollie' | 'papers' | 'speed' | 'other';
export const FEEDBACK_TOPICS: readonly FeedbackTopic[] = ['lessons', 'questions', 'ollie', 'papers', 'speed', 'other'];

/** Sends the private "what should we fix" note to the BoshPlus team (src/app/api/feedback+api.ts). Resolves to null when it went, or why it did not. */
export async function sendFeedback(input: { stars: number; topics: FeedbackTopic[]; note: string }): Promise<null | 'offline' | 'signin' | 'failed'> {
  try {
    const res = await postJson('/api/feedback', { ...input, platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web' });
    if (res.ok) return null;
    return res.status === 401 ? 'signin' : 'failed';
  } catch {
    return 'offline';
  }
}

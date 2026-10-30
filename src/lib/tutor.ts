import type { AcademicProfile } from '@/academic';
import { postJson } from '@/lib/api';
import type { ChatMessage } from '@/store/tutor';

export type TutorErrorCode = 'not_configured' | 'rate_limited' | 'offline' | 'unavailable' | 'server';

/** A failure with wording that is safe to show the student as it is. */
export class TutorError extends Error {
  constructor(
    readonly code: TutorErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** Professor Ollie's answer, and the questions he suggests the student might ask next (none when he did not write any). */
export interface TutorAnswer {
  reply: string;
  followUps: string[];
}

/**
 * Asks Professor Ollie. The request goes to our own server route (`/api/tutor`), which holds the AI key,
 * builds the system prompt from the academic profile, and calls the model. Failed bubbles are not sent as history.
 */
export async function askTutor(
  profile: AcademicProfile,
  thread: ChatMessage[],
  language: 'en' | 'fr' = 'en',
  options: { mode?: 'guided' | 'direct'; focus?: string } = {},
): Promise<TutorAnswer> {
  const messages = thread.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.text }));
  let response: Response;
  try {
    response = await postJson('/api/tutor', { profile: { path: profile.path, subjects: profile.subjects, specialization: profile.specialization, examDate: profile.examDate }, messages, language, mode: options.mode, focus: options.focus });
  } catch {
    throw new TutorError('offline', "I can't reach my books. Check your internet connection and try again.");
  }
  let data: { reply?: string; followUps?: unknown; error?: string; message?: string } = {};
  try {
    data = await response.json();
  } catch {
    // Not JSON: handled below as a server error.
  }
  if (response.ok && data.reply) {
    const followUps = Array.isArray(data.followUps) ? data.followUps.filter((q): q is string => typeof q === 'string' && !!q.trim()).slice(0, 3) : [];
    return { reply: data.reply, followUps };
  }
  const code = (['not_configured', 'rate_limited', 'unavailable'] as const).find((c) => c === data.error) ?? 'server';
  throw new TutorError(code, data.message ?? 'Something went wrong. Please try again.');
}

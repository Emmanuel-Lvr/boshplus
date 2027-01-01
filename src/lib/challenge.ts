import { LONG_POST_TIMEOUT_MS, postJson } from './api';
import { TutorError } from './tutor';

/** One coding challenge as the writer returns it: a candidate, not yet checked by running it. */
export interface ChallengeCandidate {
  title: string;
  topic: string;
  topicName?: string;
  brief: string;
  starter: string;
  hint: string;
  solution: string;
  setup?: string;
  tests: { expr?: string; before?: string; setup?: string; ordered?: boolean; label?: string; expected: string }[];
}

export interface ChallengeRequest {
  language: 'python' | 'javascript' | 'cpp' | 'sql';
  level: 1 | 2 | 3;
  topic: string;
  /** Titles of tasks the student already has. */
  avoid: string[];
  /** The words of the task in French (the code stays in English). */
  french?: boolean;
}

/** Asks the server for one new challenge. Throws a `TutorError` (offline or server) with words a student can read. */
export async function fetchChallenge(request: ChallengeRequest): Promise<ChallengeCandidate> {
  let response: Response;
  try {
    response = await postJson('/api/challenge', request, { timeoutMs: LONG_POST_TIMEOUT_MS });
  } catch {
    throw new TutorError('offline', "I can’t reach my books. Check your internet connection and try again.");
  }
  let data: { challenge?: ChallengeCandidate; message?: string } | undefined;
  try {
    data = (await response.json()) as { challenge?: ChallengeCandidate; message?: string };
  } catch {
    // Not JSON: handled below.
  }
  if (response.ok && data?.challenge) return data.challenge;
  throw new TutorError('server', data?.message ?? 'Something went wrong. Please try again.');
}

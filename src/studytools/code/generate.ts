import type { ChallengeCandidate, ChallengeRequest } from '@/lib/challenge';
import { TutorError } from '@/lib/tutor';

import { checkChallenge } from './challengeCheck';
import type { Challenge } from './challenges';
import type { RunResult } from './runner';
import { getTopic } from './topics';

/**
 * Turns what the AI wrote into a challenge the student can trust. The writer's own worked answer is RUN against its own tests:
 * if any test fails, the task is thrown away (a wrong expected value is the way a generated task goes bad), and so is a task
 * whose starter already passes every test. Only running code can say that, which is why this happens on the phone.
 */

export type MakeStatus = 'writing' | 'checking';

export type MakeResult =
  | { ok: true; challenge: Challenge; tries: number }
  | { ok: false; reason: 'unsound' | 'offline' | 'error'; message: string };

export interface MakeOptions {
  request: ChallengeRequest;
  fetchCandidate: (request: ChallengeRequest) => Promise<ChallengeCandidate>;
  run: (job: { code: string; stdin: string }) => Promise<RunResult>;
  /** How many candidates to try before giving up. */
  maxTries?: number;
  onStatus?: (status: MakeStatus, attempt: number) => void;
  newId?: () => string;
}

const randomId = () => `ai-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** What is plainly wrong with a candidate before any code runs, or null. */
export function candidateProblem(c: ChallengeCandidate, language: ChallengeRequest['language']): string | null {
  if (c.solution.trim() === c.starter.trim()) return 'the starter is the answer';
  if (new Set(c.tests.map((t) => t.expected)).size < 2 && language !== 'sql') return 'every test expects the same thing';
  if (language === 'cpp') {
    if (/\bmain\s*\(/.test(c.starter) || /\bmain\s*\(/.test(c.solution)) return 'it writes main';
    if (!c.starter.includes('#include')) return 'it has no #include';
  }
  if (language === 'sql' && !(c.setup ?? '').trim()) return 'it has no data';
  return null;
}

function toChallenge(c: ChallengeCandidate, request: ChallengeRequest, id: string): Challenge {
  const topic = getTopic(request.topic);
  return {
    id,
    title: c.title,
    topic: c.topicName ?? topic?.name ?? c.topic,
    language: request.language,
    level: request.level,
    brief: c.brief,
    starter: c.starter.replace(/\s+$/, '') + '\n',
    hint: c.hint,
    tests: c.tests,
    solution: c.solution.replace(/\s+$/, '') + '\n',
    setup: request.language === 'sql' ? c.setup : undefined,
    generated: true,
  };
}

/** Asks for a challenge and checks it by running its worked answer. Never throws: failures come back as a result. */
export async function makeChallenge(options: MakeOptions): Promise<MakeResult> {
  const { request, fetchCandidate, run, onStatus } = options;
  const maxTries = options.maxTries ?? 2;
  const newId = options.newId ?? randomId;
  let lastMessage = 'I could not write a good challenge that time. Please try again.';
  let unsound = false;
  for (let attempt = 1; attempt <= maxTries; attempt += 1) {
    onStatus?.('writing', attempt);
    let candidate: ChallengeCandidate;
    try {
      candidate = await fetchCandidate({ ...request, avoid: request.avoid });
    } catch (error) {
      // Offline, over a limit, or the server said no: asking again straight away would only fail the same way.
      return { ok: false, reason: error instanceof TutorError && error.code === 'offline' ? 'offline' : 'error', message: error instanceof Error ? error.message : lastMessage };
    }
    if (candidateProblem(candidate, request.language) !== null) {
      unsound = true;
      continue;
    }
    const challenge = toChallenge(candidate, request, newId());
    onStatus?.('checking', attempt);
    try {
      const answer = await checkChallenge(challenge, challenge.solution, run);
      if (!answer.solved) {
        unsound = true;
        continue;
      }
      const starter = await checkChallenge(challenge, challenge.starter, run);
      if (starter.solved) {
        unsound = true;
        continue;
      }
    } catch {
      unsound = true;
      continue;
    }
    return { ok: true, challenge, tries: attempt };
  }
  return { ok: false, reason: unsound ? 'unsound' : 'error', message: lastMessage };
}

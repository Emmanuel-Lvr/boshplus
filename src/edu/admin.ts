import { apiHeaders, postJson, serverUrl } from '@/lib/api';

import type { ProviderReport, ProviderStatus } from './types';

/** What the owner's API Management page asks the server. Only the owner gets an answer; everyone else gets 403. */

export interface AdminReport {
  providers: ProviderReport[];
  /** false when the on/off switches are not saved in the database yet (they then reset when the server restarts). */
  persisted: boolean;
  /** How many answers the server is keeping in its cache; null when unknown. */
  cached: number | null;
}
export interface TestResult {
  ok: boolean;
  ms: number;
  message: string;
}

export class AdminError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function read<T>(response: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // An empty or non-JSON answer is handled as an error below.
  }
  if (!response.ok || !body || typeof body !== 'object') {
    const message = body && typeof body === 'object' && typeof (body as { message?: unknown }).message === 'string' ? (body as { message: string }).message : 'The server did not answer.';
    throw new AdminError(response.status, message);
  }
  return body as T;
}

export async function loadReport(): Promise<AdminReport> {
  const body = await read<Partial<AdminReport>>(await fetch(serverUrl('/api/edu-admin'), { headers: await apiHeaders() }));
  if (!Array.isArray(body.providers)) throw new AdminError(502, 'The server sent an answer this page does not understand.');
  return { providers: body.providers, persisted: body.persisted === true, cached: typeof body.cached === 'number' ? body.cached : null };
}

export async function setProvider(id: string, enabled: boolean): Promise<void> {
  await read<{ ok: boolean }>(await postJson('/api/edu-admin', { action: 'set', id, enabled }));
}

export async function testProvider(id: string): Promise<TestResult> {
  const body = await read<Partial<TestResult>>(await postJson('/api/edu-admin', { action: 'test', id }));
  return { ok: body.ok === true, ms: typeof body.ms === 'number' ? body.ms : 0, message: typeof body.message === 'string' ? body.message : '' };
}

/** How each status is shown: its colour, and one plain sentence saying what it means. */
export const STATUS_LOOK: Record<ProviderStatus, { tone: 'mint' | 'grey' | 'rose' | 'gold' | 'blue' | 'violet'; meaning: string }> = {
  CONNECTED: { tone: 'mint', meaning: 'Its last answer was good.' },
  READY: { tone: 'blue', meaning: 'Switched on and set up. Not asked anything yet.' },
  'BUILT IN': { tone: 'violet', meaning: 'A library inside the app. Nothing to connect.' },
  DISABLED: { tone: 'grey', meaning: 'Switched off by you.' },
  'NOT CONFIGURED': { tone: 'gold', meaning: 'Needs a key in the server settings.' },
  'RATE LIMITED': { tone: 'gold', meaning: 'It asked us to slow down. It will recover by itself.' },
  ERROR: { tone: 'rose', meaning: 'Its last answer failed.' },
};

export const ago = (at: number | null, now = Date.now()): string => {
  if (!at) return 'never';
  const minutes = Math.max(0, Math.round((now - at) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} d ago`;
};

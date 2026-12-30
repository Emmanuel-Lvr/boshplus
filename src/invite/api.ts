import { createStudentCall } from '@/lib/student-api';
import type { currentToken } from '@/sync/auth';

import type { CheerKind, InviteState, RedeemProblem } from './types';

export interface InviteApi {
  state(): Promise<InviteState>;
  /** Whose code it is, or null when nobody has it. Works before there is an account. */
  lookup(code: string): Promise<{ name: string; avatar: string | null } | null>;
  redeem(code: string): Promise<InviteState | { problem: RedeemProblem }>;
  cheer(id: string, kind: CheerKind): Promise<InviteState>;
  claim(id: string): Promise<{ xp: number; state: InviteState }>;
}

/** The client of our own `/api/invite` route. */
export function createInviteApi(getToken?: typeof currentToken, fetchImpl?: typeof fetch): InviteApi {
  const call = createStudentCall(getToken, fetchImpl);
  return {
    state: () => call('/api/invite'),
    lookup: async (code) => {
      const found = await call<{ name: string; avatar: string | null } | { problem: 'unknown' }>(`/api/invite?code=${encodeURIComponent(code)}`, undefined, { open: true });
      return 'problem' in found ? null : found;
    },
    redeem: (code) => call('/api/invite', { action: 'redeem', code }),
    cheer: (id, kind) => call('/api/invite', { action: 'cheer', id, kind }),
    claim: (id) => call('/api/invite', { action: 'claim', id }),
  };
}

export const inviteApi = createInviteApi();

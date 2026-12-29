import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { StudentApiError } from '@/lib/student-api';
import { refreshPremium } from '@/premium/refresh';
import { appStorage } from '@/store/storage';
import { useUserStore } from '@/store/user';

import { inviteApi, type InviteApi } from './api';
import type { CheerKind, InviteState, RedeemProblem } from './types';

/** A code typed during sign-up, kept until there is an account to give it to. */
export interface PendingCode {
  code: string;
  name: string;
  avatar: string | null;
}

interface InviteStore {
  /** The server's last answer (shown at once, then refreshed). */
  state: InviteState | null;
  pending: PendingCode | null;
  /** Why the code from sign-up was refused, until the student has seen it. */
  problem: RedeemProblem | null;
  /** Invitations whose gift this phone has already opened on screen (both ways: as friend and as inviter). */
  opened: string[];
  setPending: (pending: PendingCode | null) => void;
  setState: (state: InviteState) => void;
  markOpened: (id: string) => void;
  clearProblem: () => void;
  reset: () => void;
}

export const useInvite = create<InviteStore>()(
  persist(
    (set) => ({
      state: null,
      pending: null,
      problem: null,
      opened: [],
      setPending: (pending) => set({ pending, problem: null }),
      setState: (state) => set({ state }),
      markOpened: (id) => set((s) => (s.opened.includes(id) ? s : { opened: [...s.opened, id].slice(-60) })),
      clearProblem: () => set({ problem: null }),
      reset: () => set({ state: null, pending: null, problem: null, opened: [] }),
    }),
    { name: 'boshplus-invite', version: 1, storage: createJSONStorage(() => appStorage), partialize: ({ state, pending, problem, opened }) => ({ state, pending, problem, opened }) },
  ),
);

export type InviteOutcome = 'updated' | 'offline' | 'signed-out' | 'unavailable' | 'failed';

const outcomeOf = (error: unknown): InviteOutcome => {
  if (!(error instanceof StudentApiError)) return 'failed';
  return error.code === 'offline' ? 'offline' : error.status === 401 ? 'signed-out' : error.code === 'not_configured' || error.code === 'rejected' ? 'unavailable' : 'failed';
};

const doneIds = (s: InviteState | null) => new Set([...(s?.friends ?? []).filter((f) => f.status === 'done').map((f) => f.id), ...(s?.gift?.status === 'done' ? [s.gift.id] : [])]);

let running: Promise<InviteOutcome> | null = null;

/** Hands in a code kept from sign-up, then asks the server how the student's invitations stand. One at a time; safe with no signal. */
export function refreshInvites(api: InviteApi = inviteApi): Promise<InviteOutcome> {
  running ??= run(api).finally(() => (running = null));
  return running;
}

async function run(api: InviteApi): Promise<InviteOutcome> {
  try {
    const before = doneIds(useInvite.getState().state);
    const pending = useInvite.getState().pending;
    let next: InviteState | null = null;
    if (pending) {
      const answer = await api.redeem(pending.code);
      // Whatever the answer, this code has had its turn (no signal throws, and keeps it for next time).
      if ('problem' in answer) useInvite.setState({ pending: null, problem: answer.problem });
      else {
        next = answer;
        useInvite.setState({ pending: null, problem: null });
      }
    }
    next ??= await api.state();
    useInvite.getState().setState(next);
    // Days were added on the server: the phone's idea of Premium must follow.
    if ([...doneIds(next)].some((id) => !before.has(id))) await refreshPremium();
    return 'updated';
  } catch (error) {
    return outcomeOf(error);
  }
}

/** Takes a friend's gift for an account that exists already. */
export async function redeemCode(code: string, api: InviteApi = inviteApi): Promise<'ok' | RedeemProblem | InviteOutcome> {
  try {
    const answer = await api.redeem(code);
    if ('problem' in answer) return answer.problem;
    useInvite.getState().setState(answer);
    return 'ok';
  } catch (error) {
    return outcomeOf(error);
  }
}

export async function sendCheer(id: string, kind: CheerKind, api: InviteApi = inviteApi): Promise<boolean> {
  try {
    useInvite.getState().setState(await api.cheer(id, kind));
    return true;
  } catch {
    return false;
  }
}

/** Takes the XP for five days together. Resolves to the XP added now (0 when it was taken before), or null when it could not be asked. */
export async function claimWeek(id: string, api: InviteApi = inviteApi): Promise<number | null> {
  try {
    const { xp, state } = await api.claim(id);
    useInvite.getState().setState(state);
    if (xp > 0) useUserStore.getState().grantXp(xp);
    return xp;
  } catch {
    return null;
  }
}

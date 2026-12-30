import { rpc, type DbConfig } from './supabase';

/**
 * Premium, server side: whether a signed-in student has it is answered from the database (supabase/migrations/0004), never
 * from anything the app says. Until payments exist the owner grants it by hand (see that file).
 */

export interface Entitlement {
  /** True only while the student has Premium that has not run out. */
  premium: boolean;
  source: 'manual' | 'payment' | 'invite' | null;
  /** When it ends, as an ISO time; null for "no end date" or when there is no Premium. */
  expiresAt: string | null;
}

const NONE: Entitlement = { premium: false, source: null, expiresAt: null };

/** The database's answer, made safe and ready for the app. Anything unexpected counts as "not premium". */
export function shapeEntitlement(raw: any, now: number = Date.now()): Entitlement {
  if (!raw || raw.active !== true) return NONE;
  const expiresAt = typeof raw.expiresAt === 'string' && !Number.isNaN(Date.parse(raw.expiresAt)) ? new Date(raw.expiresAt).toISOString() : null;
  // A grant whose end has already passed is not Premium, whatever the database said.
  if (expiresAt && Date.parse(expiresAt) <= now) return NONE;
  return { premium: true, source: raw.source === 'payment' || raw.source === 'invite' ? raw.source : 'manual', expiresAt };
}

export async function entitlementOf(userId: string, config?: DbConfig | null): Promise<Entitlement> {
  return shapeEntitlement(await rpc<unknown>('entitlement_get', { p_user: userId }, config));
}

/** Account deletion: removes the student's Premium record. Returns how many were removed. */
export const eraseEntitlement = (userId: string, config?: DbConfig | null) => rpc<number>('entitlement_delete_user', { p_user: userId }, config);

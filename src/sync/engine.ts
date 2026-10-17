import { same } from './merge';

/**
 * The sync engine: one pass brings this phone and the account to the same state.
 *
 * For each document: read the copy on this phone, merge it with the copy in the account (using the last copy both agreed
 * on as the reference), apply the result here if it changed, and save it to the account if that changed. A save is based
 * on the version that was merged; if another phone saved first the server says so (409) and we merge again with its
 * copy. The engine knows nothing about stores or the network: those come in as `adapters` and `api`, so it can be tested
 * with two simulated phones.
 */

export type DocKey = 'profile' | 'progress' | 'mistakes' | 'chats' | 'settings' | 'revision' | 'studylog';
export type Doc = Record<string, unknown>;

export interface RemoteDoc {
  version: number;
  data: Doc;
}

export type PutOutcome = { ok: true; version: number } | { ok: false; version: number; data: Doc | null };

export interface SyncApi {
  fetchAll(): Promise<Partial<Record<DocKey, RemoteDoc>>>;
  put(key: DocKey, baseVersion: number, data: Doc): Promise<PutOutcome>;
}

/** One kind of data kept in the account, and how this phone reads, merges and applies it. */
export interface Adapter {
  key: DocKey;
  /**
   * True for a kind the account may not be able to hold yet (a newer one). If saving it fails for any reason the pass carries
   * on with the other documents instead of failing, and `onSkipped` says why so the adapter can wait before trying again.
   */
  optional?: boolean;
  onSkipped?: (error: unknown) => void;
  /** False while this kind is switched off (for example chat backup before the student turns it on). */
  enabled?: () => boolean;
  read: () => Doc;
  /** Writes a merged document into this phone's stores. Must not throw for odd data: it comes from the network. */
  apply: (doc: Doc) => void;
  /** Combines the copy here, the copy in the account, and the last copy both agreed on (undefined on a first sync). */
  merge: (base: Doc | undefined, local: Doc, remote: Doc | undefined) => Doc;
}

/** What the phone remembers between passes: the last copy of each document that matched the account, and its version. */
export interface SyncMemory {
  base: Partial<Record<DocKey, Doc>>;
  versions: Partial<Record<DocKey, number>>;
}

export interface SyncReport {
  /** Documents whose merged copy was written into this phone. */
  pulled: DocKey[];
  /** Documents saved to the account. */
  pushed: DocKey[];
  /** Documents left for next time because another phone kept saving first. */
  postponed: DocKey[];
}

/** How many times one document is merged again after another phone saved first, before leaving it for the next pass. */
const MAX_ATTEMPTS = 4;

/** One pass over one document. Returns whether it ended up matching the account (false: postponed to the next pass). */
async function syncDocument(adapter: Adapter, api: SyncApi, remote: Partial<Record<DocKey, RemoteDoc>>, mem: SyncMemory, report: SyncReport): Promise<boolean> {
  const { key } = adapter;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    // Read, merge and apply with no waiting in between, so nothing the student does can slip in unseen.
    const local = adapter.read();
    const theirs = remote[key];
    const merged = adapter.merge(mem.base[key], local, theirs?.data);
    if (!same(merged, local)) {
      adapter.apply(merged);
      if (!report.pulled.includes(key)) report.pulled.push(key);
    }

    if (theirs && same(merged, theirs.data)) {
      mem.base[key] = merged;
      mem.versions[key] = theirs.version;
      return true;
    }

    const outcome = await api.put(key, theirs?.version ?? 0, merged);
    if (outcome.ok) {
      mem.base[key] = merged;
      mem.versions[key] = outcome.version;
      if (!report.pushed.includes(key)) report.pushed.push(key);
      return true;
    }
    if (outcome.data) {
      // Another phone saved first: merge with what it saved and try again.
      remote[key] = { version: outcome.version, data: outcome.data };
    } else {
      // The document vanished from the account (deleted): start again from nothing.
      delete remote[key];
      delete mem.base[key];
    }
  }
  return false;
}

export async function runSync(adapters: Adapter[], api: SyncApi, memory: { get: () => SyncMemory; set: (next: SyncMemory) => void }): Promise<SyncReport> {
  const report: SyncReport = { pulled: [], pushed: [], postponed: [] };
  const remote = { ...(await api.fetchAll()) };
  const mem: SyncMemory = { base: { ...memory.get().base }, versions: { ...memory.get().versions } };

  try {
    for (const adapter of adapters) {
      if (adapter.enabled && !adapter.enabled()) continue;
      let settled = false;
      try {
        settled = await syncDocument(adapter, api, remote, mem, report);
      } catch (error) {
        if (!adapter.optional) throw error;
        adapter.onSkipped?.(error);
      }
      if (!settled) report.postponed.push(adapter.key);
    }
  } finally {
    // What was learned is kept even if the network drops half way through: the next pass starts from there.
    memory.set(mem);
  }
  return report;
}

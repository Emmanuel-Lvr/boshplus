import type { SqlDb } from './db';

/** Downloads are for phones: the web build has no offline library (and expo-sqlite would need WebAssembly set up). */
export async function openLibraryDb(): Promise<SqlDb> {
  throw new Error('Offline downloads are only in the phone app.');
}

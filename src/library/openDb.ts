import type { SqlDb } from './db';

/** expo-sqlite behind the small adapter the library's SQL is written against. The web build uses openDb.web.ts instead. */
export async function openLibraryDb(): Promise<SqlDb> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use (see runtime.ts)
  const SQLite = require('expo-sqlite') as typeof import('expo-sqlite');
  const db = await SQLite.openDatabaseAsync('library.db');
  await db.execAsync('pragma journal_mode = wal');
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params = []) => ({ changes: (await db.runAsync(sql, params)).changes }),
    all: (sql, params = []) => db.getAllAsync(sql, params),
    tx: (fn) => db.withTransactionAsync(fn),
  };
}

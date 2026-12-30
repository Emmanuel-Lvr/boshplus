// An in-process Postgres (PGlite) with every migration applied, in a process of its own, for Jest tests that want the real SQL
// (Jest cannot load PGlite itself). Started with child_process.fork: send { id, sql, params? }, get { id, rows } or { id, error }.
import { readdirSync, readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../../supabase/migrations/', import.meta.url);
const db = new PGlite();
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
for (const f of files) await db.exec(readFileSync(new URL(f, dir), 'utf8'));

process.on('message', async ({ id, sql, params }) => {
  try {
    if (params) process.send({ id, rows: (await db.query(sql, params)).rows });
    else process.send({ id, rows: (await db.exec(sql)).at(-1)?.rows ?? [] });
  } catch (error) {
    process.send({ id, error: String(error.message ?? error) });
  }
});
process.on('disconnect', () => process.exit(0));
process.send({ id: 0, rows: [] });

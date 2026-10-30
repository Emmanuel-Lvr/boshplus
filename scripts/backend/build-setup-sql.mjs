// Rebuilds supabase/setup-all.sql: every migration, in order, in one file to paste into the Supabase SQL Editor.
//   node scripts/backend/build-setup-sql.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../../supabase/migrations/', import.meta.url);
const files = readdirSync(dir).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
const header = [
  `-- BoshPlus: the whole database setup in one file (migrations ${files[0].slice(0, 4)} to ${files.at(-1).slice(0, 4)}, in order).`,
  '-- Paste all of it into the Supabase SQL Editor and press Run. Safe to run again: it only adds what is missing.',
  '-- Generated from supabase/migrations by scripts/backend/build-setup-sql.mjs: change the migrations, not this file.',
  '',
].join('\n');
const body = files.map((f) => `/* ================================================================== ${f} */\n\n${readFileSync(new URL(f, dir), 'utf8').trimEnd()}\n`).join('\n');
writeFileSync(new URL('../../supabase/setup-all.sql', import.meta.url), `${header}\n${body}`);
console.log(`Wrote supabase/setup-all.sql from ${files.length} migrations.`);

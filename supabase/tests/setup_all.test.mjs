// supabase/setup-all.sql is every migration in one file, for pasting into the Supabase SQL Editor.
// It must contain every migration exactly, and run on an empty database (twice, as it says it can).
// If this fails after you change a migration, run:  node scripts/backend/build-setup-sql.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../migrations/', import.meta.url);
const all = readFileSync(new URL('../setup-all.sql', import.meta.url), 'utf8');
const files = readdirSync(dir).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();

describe('supabase/setup-all.sql', () => {
  it('contains every migration, in order, exactly as it is now', () => {
    let at = -1;
    for (const f of files) {
      const body = readFileSync(new URL(f, dir), 'utf8').trimEnd();
      const found = all.indexOf(body);
      assert.ok(found > at, `${f} is missing from setup-all.sql or out of order: run node scripts/backend/build-setup-sql.mjs`);
      at = found;
    }
  });

  it('runs on an empty database, and again on top of itself', async () => {
    const db = new PGlite();
    try {
      await db.exec(all);
      await db.exec(all);
      const { rows } = await db.query("select table_name from information_schema.tables where table_schema = 'public' order by 1");
      assert.deepEqual(rows.map((r) => r.table_name), ['entitlements', 'forum_likes', 'forum_posts', 'forum_replies', 'forum_reports', 'hnd_assets', 'hnd_documents', 'hnd_exams', 'hnd_pdf_requests', 'hnd_questions', 'notifications', 'past_paper_downloads', 'past_papers', 'push_queue', 'push_tokens', 'study_room_members', 'study_rooms', 'user_data', 'website_donations', 'website_messages', 'website_signups']);
    } finally {
      await db.close();
    }
  });
});

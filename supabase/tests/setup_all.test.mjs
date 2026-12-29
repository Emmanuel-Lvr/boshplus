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
      // Students' saved documents, of every kind, including those later migrations added (0006 revision, 0010 studylog):
      // running the file again must keep accepting them.
      for (const key of ['profile', 'revision', 'studylog']) {
        await db.query("select public.sync_put('user_rerun', $1, 0, '{}'::jsonb)", [key]);
      }
      await db.exec(all);
      assert.deepEqual((await db.query("select public.sync_doc_keys() as k")).rows[0].k, ['profile', 'progress', 'mistakes', 'chats', 'settings', 'revision', 'studylog']);
      const { rows } = await db.query("select table_name from information_schema.tables where table_schema = 'public' order by 1");
      assert.deepEqual(rows.map((r) => r.table_name), ['app_feedback', 'edu_cache', 'edu_provider_settings', 'edu_provider_stats', 'entitlements', 'exam_answers', 'exam_attempts', 'exam_job_questions', 'exam_jobs', 'exam_papers', 'exam_questions', 'forum_likes', 'forum_posts', 'forum_replies', 'forum_reports', 'hnd_assets', 'hnd_documents', 'hnd_exams', 'hnd_pdf_requests', 'hnd_questions', 'invite_cheers', 'invite_codes', 'invite_devices', 'invites', 'kb_chunks', 'kb_diagrams', 'kb_document_media', 'kb_documents', 'kb_facts', 'kb_lessons', 'kb_media', 'mock_answers', 'mock_events', 'mock_papers', 'mock_questions', 'mock_seats', 'mock_sits', 'mock_waiting', 'notifications', 'paper_jobs', 'paper_reports', 'past_paper_downloads', 'past_papers', 'payments', 'push_queue', 'push_tokens', 'quiz_room_achievements', 'quiz_room_answers', 'quiz_room_blocks', 'quiz_room_chat', 'quiz_room_events', 'quiz_room_hooks', 'quiz_room_invitations', 'quiz_room_players', 'quiz_room_questions', 'quiz_room_reports', 'quiz_room_results', 'quiz_room_rewards', 'quiz_room_sessions', 'quiz_rooms', 'smartscan_assets', 'smartscan_docs', 'smartscan_pages', 'smartscan_parts', 'smartscan_questions', 'smartscan_requests', 'study_room_members', 'study_rooms', 'user_data', 'website_donations', 'website_messages', 'website_rate_hits', 'website_signups']);
    } finally {
      await db.close();
    }
  });
});

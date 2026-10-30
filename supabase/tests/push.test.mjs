// The push migration, run on a real (in-process) Postgres. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const MIGRATION = read('0011_push.sql');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const ADA = 'user_ada1', BEN = 'user_ben2', CY = 'user_cy003';
const TOKEN = (n) => `ExponentPushToken[${String(n).padStart(22, 'x')}]`;

const post = async (user = ADA, title = 'How do I find the area of a sector?') =>
  (await call('select public.forum_create_post($1,$2,$3,$4,$5,$6,$7) as r', [user, 'Ada', 3, 'GCE_AL', 'general', title, 'Some details'])).post;
const reply = async (user, postId, name = 'Ben', body = 'Use half r squared theta.') =>
  (await call('select public.forum_create_reply($1,$2,$3,$4,$5) as r', [user, name, 2, postId, body])).reply;
const like = (user, kind, id) => call('select public.forum_toggle_like($1,$2,$3) as r', [user, kind, id]);
const solve = (user, postId, replyId) => call('select public.forum_mark_solved($1,$2,$3) as r', [user, postId, replyId]);
const register = (user, token, platform = 'ios', lang = 'en') => call('select public.push_register($1,$2,$3,$4) as r', [user, token, platform, lang]);
const take = (limit = 50) => call('select public.push_take($1) as r', [limit]);
const count = async (table) => (await db.query(`select count(*)::int as n from public.${table}`)).rows[0].n;

before(async () => {
  db = new PGlite();
  await db.exec(read('0001_user_data.sql'));
  await db.exec(read('0002_community.sql'));
  await db.exec(read('0009_notifications.sql'));
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.forum_posts, public.forum_replies, public.forum_likes, public.forum_reports, public.notifications, public.push_tokens, public.push_queue, public.user_data cascade');
});

describe('setup', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });
  it('says clearly when run before 0009', async () => {
    const lone = new PGlite();
    try {
      await lone.exec(read('0001_user_data.sql'));
      await assert.rejects(lone.exec(MIGRATION), /Run 0009_notifications\.sql first/);
    } finally {
      await lone.close();
    }
  });
  it('reports itself as run', async () => {
    assert.equal(await call('select public.push_ready() as r'), true);
  });
});

describe('phones', () => {
  it('registers a phone, and registering again changes nothing', async () => {
    assert.equal(await register(ADA, TOKEN(1)), 1);
    assert.equal(await register(ADA, TOKEN(1)), 1);
    assert.equal(await register(ADA, TOKEN(2), 'android', 'fr'), 2);
  });
  it('moves a phone to whoever signs in on it next', async () => {
    await register(ADA, TOKEN(1));
    assert.equal(await register(BEN, TOKEN(1)), 1);
    const { rows } = await db.query('select user_id from public.push_tokens');
    assert.deepEqual(rows, [{ user_id: BEN }]);
  });
  it('keeps at most five phones per student', async () => {
    for (let i = 1; i <= 7; i += 1) {
      await db.query('select pg_sleep(0.002)');
      await register(ADA, TOKEN(i));
    }
    assert.equal(await count('push_tokens'), 5);
  });
  it('refuses bad tokens and platforms', async () => {
    await assert.rejects(register(ADA, 'short'));
    await assert.rejects(register(ADA, TOKEN(1), 'windows'));
  });
  it('removes only the student\'s own phone', async () => {
    await register(ADA, TOKEN(1));
    assert.equal(await call('select public.push_unregister($1,$2) as r', [BEN, TOKEN(1)]), 0);
    assert.equal(await call('select public.push_unregister($1,$2) as r', [ADA, TOKEN(1)]), 1);
    assert.equal(await count('push_tokens'), 0);
  });
  it('forgets phones the push service rejected', async () => {
    await register(ADA, TOKEN(1));
    await register(ADA, TOKEN(2));
    assert.equal(await call('select public.push_forget($1::text[]) as r', [[TOKEN(1), 'nothing']]), 1);
    assert.equal(await count('push_tokens'), 1);
  });
  it('are removed with the account', async () => {
    await register(ADA, TOKEN(1));
    const p = await post();
    await register(ADA, TOKEN(2));
    await reply(BEN, p.id);
    assert.equal(await count('push_queue'), 1);
    await call('select public.push_delete_user($1) as r', [ADA]);
    assert.equal(await count('push_tokens'), 0);
    assert.equal(await count('push_queue'), 0);
  });
});

describe('queueing alerts', () => {
  it('queues a reply for a student with a phone, and never for one without', async () => {
    const p = await post();
    await reply(BEN, p.id);
    assert.equal(await count('push_queue'), 0);
    await register(ADA, TOKEN(1));
    await reply(CY, p.id, 'Cy');
    assert.equal(await count('push_queue'), 1);
    assert.equal(await count('notifications'), 2, 'the inbox is filled either way');
  });
  it('queues a chosen answer and an announcement, but not a like', async () => {
    await register(BEN, TOKEN(1));
    await register(ADA, TOKEN(2));
    const p = await post();
    const r = await reply(BEN, p.id);
    await solve(ADA, p.id, r.id);
    await like(CY, 'post', p.id);
    await like(CY, 'reply', r.id);
    const kinds = (await db.query('select n.kind from public.push_queue q join public.notifications n on n.id = q.notification_id order by n.kind')).rows.map((r) => r.kind);
    assert.deepEqual(kinds, ['answer', 'reply']);
  });
  it('does not queue a repeat of the same event', async () => {
    await register(ADA, TOKEN(1));
    const p = await post();
    const r = await reply(BEN, p.id);
    await db.query('select public.notif_push($1,$2,$3,$4,$5,$6,$7,$8)', [ADA, 'reply', 'Ben', 'x', 'y', p.id, r.id, 'reply:' + r.id]);
    assert.equal(await count('push_queue'), 1);
  });
  it('queues an announcement only for students with a phone', async () => {
    for (const u of [ADA, BEN]) await db.query(`insert into public.user_data (user_id, key, data) values ($1, 'progress', '{}')`, [u]);
    await register(ADA, TOKEN(1));
    assert.equal(await call(`select public.notif_announce('Mocks are live', 'Open Practice.') as r`), 2);
    assert.equal(await count('push_queue'), 1);
  });
});

describe('taking the queue', () => {
  it('hands out each alert once, with the phones and the words to send', async () => {
    await register(ADA, TOKEN(1), 'ios', 'fr');
    await register(ADA, TOKEN(2), 'android', 'fr');
    const p = await post(ADA, 'Une question de maths ?');
    await reply(BEN, p.id, 'Ben', 'Voici la réponse.');
    const first = await take();
    assert.equal(first.length, 1);
    assert.deepEqual({ kind: first[0].kind, actor: first[0].actor, subject: first[0].subject, body: first[0].body, postId: first[0].postId, language: first[0].language }, { kind: 'reply', actor: 'Ben', subject: 'Une question de maths ?', body: 'Voici la réponse.', postId: p.id, language: 'fr' });
    assert.deepEqual([...first[0].tokens].sort(), [TOKEN(1), TOKEN(2)]);
    assert.deepEqual(await take(), []);
  });
  it('never carries the id of the student who caused it', async () => {
    await register(ADA, TOKEN(1));
    const p = await post();
    await reply(BEN, p.id);
    assert.ok(!JSON.stringify(await take()).includes(BEN));
  });
  it('takes only as many as asked, oldest first', async () => {
    await register(ADA, TOKEN(1));
    const p = await post();
    for (let i = 0; i < 3; i += 1) await reply(BEN, p.id, 'Ben', `Reply ${i}`);
    await db.exec(`update public.push_queue set created_at = now() - (substr((select body from public.notifications n where n.id = notification_id), 7)::int || ' minutes')::interval`);
    const two = await take(2);
    assert.deepEqual(two.map((a) => a.body), ['Reply 2', 'Reply 1']);
    assert.equal(await count('push_queue'), 1);
  });
  it('drops alerts older than a day, and alerts for a post that was hidden since', async () => {
    await register(ADA, TOKEN(1));
    const p = await post();
    await reply(BEN, p.id);
    await db.exec(`update public.push_queue set created_at = now() - interval '2 days'`);
    assert.deepEqual(await take(), []);
    await reply(CY, p.id, 'Cy');
    for (const who of [BEN, CY, 'user_dee04']) await call('select public.forum_report($1,$2,$3,$4) as r', [who, 'post', p.id, 'spam']);
    assert.deepEqual(await take(), []);
  });
  it('keeps the inbox untouched by taking', async () => {
    await register(ADA, TOKEN(1));
    const p = await post();
    await reply(BEN, p.id);
    await take();
    assert.equal(await count('notifications'), 1);
  });
});

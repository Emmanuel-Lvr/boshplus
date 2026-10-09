// The forum follow-ups migration, run on a real (in-process) Postgres. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const MIGRATION = read('0005_forum_followups.sql');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const ADA = 'user_ada1', BEN = 'user_ben2', CY = 'user_cy003', DEE = 'user_dee04', EVE = 'user_eve05';

const post = async (user = ADA, title = 'How do I find the area of a sector?') =>
  (await call('select public.forum_create_post($1,$2,$3,$4,$5,$6,$7) as r', [user, 'Name', 3, 'GCE_AL', 'general', title, 'Some details'])).post;
const reply = async (user, postId, body = 'Use half r squared theta.') => (await call('select public.forum_create_reply($1,$2,$3,$4,$5) as r', [user, 'Name', 2, postId, body])).reply;
const report = (user, kind, id, reason = 'unsafe') => call('select public.forum_report($1,$2,$3,$4) as r', [user, kind, id, reason]);
const queue = (limit = 50) => call('select public.forum_review_list($1) as r', [limit]);
const decide = (kind, id, action) => call('select public.forum_review_decide($1,$2,$3) as r', [kind, id, action]);
const activity = (user, limit = 30) => call('select public.forum_my_activity($1,$2) as r', [user, limit]);
const count = async (table) => (await db.query(`select count(*)::int as n from public.${table}`)).rows[0].n;

before(async () => {
  db = new PGlite();
  await db.exec(read('0001_user_data.sql'));
  await db.exec(read('0002_community.sql'));
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.forum_posts, public.forum_replies, public.forum_likes, public.forum_reports, public.user_data cascade');
});

describe('the review queue', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });

  it('is empty when nothing was reported', async () => {
    await post();
    assert.deepEqual(await queue(), []);
  });

  it('lists a reported post with its reasons, even before it is hidden', async () => {
    const p = await post(ADA, 'A questionable post here');
    await report(BEN, 'post', p.id, 'spam');
    await report(CY, 'post', p.id, 'spam');
    const [item] = await queue();
    assert.equal(item.kind, 'post');
    assert.equal(item.id, p.id);
    assert.equal(item.authorId, ADA);
    assert.equal(item.status, 'visible');
    assert.equal(item.reports, 2);
    assert.deepEqual(item.reasons, { spam: 2 });
  });

  it('lists a reply under its question, with the question\'s title', async () => {
    const p = await post(ADA, 'The question title');
    const r = await reply(BEN, p.id, 'A rude answer');
    await report(ADA, 'reply', r.id, 'unsafe');
    const items = await queue();
    assert.equal(items.length, 1, 'the question itself was not reported');
    assert.deepEqual([items[0].kind, items[0].postId, items[0].title, items[0].body], ['reply', p.id, 'The question title', 'A rude answer']);
  });

  it('puts hidden items first, then the most reported, then the newest', async () => {
    const a = await post(ADA, 'Reported twice here');
    const b = await post(ADA, 'Reported once here');
    const c = await post(ADA, 'Hidden by three reports');
    await report(BEN, 'post', a.id); await report(CY, 'post', a.id);
    await report(BEN, 'post', b.id);
    await report(BEN, 'post', c.id); await report(CY, 'post', c.id); await report(DEE, 'post', c.id);
    assert.deepEqual((await queue()).map((i) => [i.title, i.status]), [['Hidden by three reports', 'hidden'], ['Reported twice here', 'visible'], ['Reported once here', 'visible']]);
  });

  it('caps the page size', async () => {
    for (let i = 0; i < 3; i++) { const p = await post(ADA, `Reported post number ${i}`); await report(BEN, 'post', p.id); }
    assert.equal((await queue(2)).length, 2);
    assert.equal((await queue(0)).length, 1, 'at least one');
  });
});

describe('the owner\'s decisions', () => {
  const hide = async (p, kind = 'post') => { for (const u of [BEN, CY, DEE]) await report(u, kind, p.id); };

  it('"keep" shows a hidden post again and clears its reports, so it takes three new reports to hide it', async () => {
    const p = await post(ADA);
    await hide(p);
    assert.equal((await queue())[0].status, 'hidden');
    assert.deepEqual(await decide('post', p.id, 'keep'), { ok: true });
    assert.deepEqual(await queue(), []);
    assert.equal((await call('select public.forum_get($1,$2) as r', [BEN, p.id])).ok, true);
    await report(BEN, 'post', p.id); await report(CY, 'post', p.id);
    assert.equal((await call('select public.forum_get($1,$2) as r', [BEN, p.id])).ok, true, 'two reports are not enough again');
  });

  it('"keep" works on a reply that was only reported', async () => {
    const p = await post(ADA);
    const r = await reply(BEN, p.id);
    await report(CY, 'reply', r.id);
    assert.deepEqual(await decide('reply', r.id, 'keep'), { ok: true });
    assert.deepEqual(await queue(), []);
  });

  it('"remove" deletes a post for good, with its replies, likes and reports', async () => {
    const p = await post(ADA);
    const r = await reply(BEN, p.id);
    await call('select public.forum_toggle_like($1,$2,$3) as r', [CY, 'post', p.id]);
    await hide(p);
    assert.deepEqual(await decide('post', p.id, 'remove'), { ok: true });
    for (const t of ['forum_posts', 'forum_replies', 'forum_likes', 'forum_reports']) assert.equal(await count(t), 0, t);
    assert.ok(r);
  });

  it('"remove" deletes a reply, fixes the count and un-solves the question', async () => {
    const p = await post(ADA);
    const r = await reply(BEN, p.id);
    await call('select public.forum_mark_solved($1,$2,$3) as r', [ADA, p.id, r.id]);
    await hide(r, 'reply');
    assert.deepEqual(await decide('reply', r.id, 'remove'), { ok: true });
    const g = await call('select public.forum_get($1,$2) as r', [ADA, p.id]);
    assert.equal(g.post.replies, 0);
    assert.equal(g.post.solved, false);
    assert.equal(await count('forum_reports'), 0);
  });

  it('says so for something that is not there, and refuses nonsense', async () => {
    const none = '00000000-0000-0000-0000-000000000000';
    assert.deepEqual(await decide('post', none, 'keep'), { ok: false, error: 'not_found' });
    assert.deepEqual(await decide('reply', none, 'remove'), { ok: false, error: 'not_found' });
    assert.deepEqual(await decide('comment', none, 'keep'), { ok: false, error: 'bad_request' });
    assert.deepEqual(await decide('post', none, 'ban'), { ok: false, error: 'bad_request' });
  });
});

describe('replies to my questions', () => {
  it('lists my questions that others have replied to, newest reply first, counting only other people\'s replies', async () => {
    const p1 = await post(ADA, 'My first question here');
    const p2 = await post(ADA, 'My second question here');
    await post(ADA, 'Nobody answered this one');
    await reply(BEN, p1.id); await reply(CY, p1.id);
    await reply(ADA, p1.id, 'Thanks both, I worked it out');
    await db.query("update public.forum_replies set created_at = now() - interval '1 day' where post_id = $1", [p1.id]);
    await reply(BEN, p2.id);
    const items = await activity(ADA);
    assert.deepEqual(items.map((i) => [i.title, i.replies]), [['My second question here', 1], ['My first question here', 2]]);
    assert.ok(items.every((i) => i.latestAt));
  });

  it('does not count my own replies as news, nor other people\'s questions', async () => {
    const p = await post(ADA);
    await reply(ADA, p.id, 'A note to myself');
    const q = await post(BEN, 'Ben asks something else');
    await reply(ADA, q.id);
    assert.deepEqual(await activity(ADA), []);
    assert.equal((await activity(BEN)).length, 1, 'Ben has a reply from Ada');
  });

  it('ignores hidden replies and hidden questions', async () => {
    const p = await post(ADA);
    const r = await reply(BEN, p.id);
    await db.query("update public.forum_replies set status = 'hidden' where id = $1", [r.id]);
    assert.deepEqual(await activity(ADA), []);
    const q = await post(ADA, 'Another question of mine');
    await reply(BEN, q.id);
    await db.query("update public.forum_posts set status = 'hidden' where id = $1", [q.id]);
    assert.deepEqual(await activity(ADA), []);
  });

  it('shows nothing to students who asked nothing, and caps the list', async () => {
    assert.deepEqual(await activity(EVE), []);
    for (let i = 0; i < 3; i++) { const p = await post(ADA, `Question number ${i} here`); await reply(BEN, p.id); }
    assert.equal((await activity(ADA, 2)).length, 2);
  });
});

describe('running the migrations out of order', () => {
  it('says which migration to run first, instead of a confusing error', async () => {
    const lone = new PGlite();
    try {
      await assert.rejects(lone.exec(MIGRATION), /Run 0002_community\.sql first/);
      await assert.rejects(lone.exec(read('0002_community.sql')), /Run 0001_user_data\.sql first/);
      await assert.rejects(lone.exec(read('0003_league.sql')), /Run 0001_user_data\.sql first/);
    } finally {
      await lone.close();
    }
  });
});

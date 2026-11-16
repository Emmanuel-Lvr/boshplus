// The notifications migration, run on a real (in-process) Postgres. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const MIGRATION = read('0009_notifications.sql');
const MILESTONES = read('0026_inbox_milestones.sql');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const ADA = 'user_ada1', BEN = 'user_ben2', CY = 'user_cy003';

const post = async (user = ADA, title = 'How do I find the area of a sector?') =>
  (await call('select public.forum_create_post($1,$2,$3,$4,$5,$6,$7) as r', [user, 'Ada', 3, 'GCE_AL', 'general', title, 'Some details'])).post;
const reply = async (user, postId, name = 'Ben', body = 'Use half r squared theta.') =>
  (await call('select public.forum_create_reply($1,$2,$3,$4,$5) as r', [user, name, 2, postId, body])).reply;
const like = (user, kind, id) => call('select public.forum_toggle_like($1,$2,$3) as r', [user, kind, id]);
const solve = (user, postId, replyId) => call('select public.forum_mark_solved($1,$2,$3) as r', [user, postId, replyId]);
const report = (user, kind, id) => call('select public.forum_report($1,$2,$3,$4) as r', [user, kind, id, 'spam']);
const list = (user, before = null, limit = 20) => call('select public.notif_list($1,$2,$3) as r', [user, before, limit]);
const unread = async (user) => (await db.query('select public.notif_unread($1) as r', [user])).rows[0].r;
const markRead = async (user, ids) => (await db.query('select public.notif_mark_read($1,$2::uuid[]) as r', [user, ids])).rows[0].r;
const count = async (table = 'notifications') => (await db.query(`select count(*)::int as n from public.${table}`)).rows[0].n;

before(async () => {
  db = new PGlite();
  await db.exec(read('0001_user_data.sql'));
  await db.exec(read('0002_community.sql'));
  await db.exec(MIGRATION);
  await db.exec(read('0003_league.sql'));
  await db.exec(MILESTONES);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.forum_posts, public.forum_replies, public.forum_likes, public.forum_reports, public.notifications, public.user_data cascade');
});

describe('setup', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });

  it('starts empty', async () => {
    assert.deepEqual(await list(ADA), { items: [], next: null, unread: 0 });
  });
});

describe('replies', () => {
  it('tell the asker, with the replier\'s first name, the question and a preview', async () => {
    const p = await post();
    const r = await reply(BEN, p.id, 'Ben', 'Use half r squared theta.');
    const { items, unread: n } = await list(ADA);
    assert.equal(n, 1);
    assert.equal(items.length, 1);
    assert.deepEqual(
      { kind: items[0].kind, actor: items[0].actor, subject: items[0].subject, body: items[0].body, postId: items[0].postId, replyId: items[0].replyId, read: items[0].read },
      { kind: 'reply', actor: 'Ben', subject: 'How do I find the area of a sector?', body: 'Use half r squared theta.', postId: p.id, replyId: r.id, read: false },
    );
  });

  it('do not tell anyone else, and not the asker about their own reply', async () => {
    const p = await post();
    await reply(ADA, p.id, 'Ada', 'Following up myself.');
    await reply(BEN, p.id);
    assert.equal((await list(ADA)).items.length, 1);
    assert.equal((await list(BEN)).items.length, 0);
    assert.equal((await list(CY)).items.length, 0);
  });

  it('never carry the replier\'s id', async () => {
    const p = await post();
    await reply(BEN, p.id);
    assert.ok(!JSON.stringify(await list(ADA)).includes(BEN));
  });
});

describe('answers', () => {
  it('tell the author their reply was chosen, once, even if it is cleared and chosen again', async () => {
    const p = await post();
    const r = await reply(BEN, p.id);
    await solve(ADA, p.id, r.id);
    assert.equal((await list(BEN)).items.filter((i) => i.kind === 'answer').length, 1);
    await solve(ADA, p.id, null);
    await solve(ADA, p.id, r.id);
    const { items } = await list(BEN);
    assert.equal(items.filter((i) => i.kind === 'answer').length, 1);
    assert.equal(items[0].actor, 'Ada');
    assert.equal(items[0].replyId, r.id);
  });

  it('do not tell the asker when they choose their own reply', async () => {
    const p = await post();
    const mine = await reply(ADA, p.id, 'Ada');
    await solve(ADA, p.id, mine.id);
    assert.equal(await count(), 0);
  });
});

describe('likes', () => {
  it('tell the author of a question or a reply, without saying who liked it', async () => {
    const p = await post();
    const r = await reply(BEN, p.id);
    await like(CY, 'post', p.id);
    await like(CY, 'reply', r.id);
    const ada = await list(ADA);
    assert.deepEqual(ada.items.filter((i) => i.kind === 'like').map((i) => [i.actor, i.replyId]), [[null, null]]);
    const ben = await list(BEN);
    assert.deepEqual(ben.items.filter((i) => i.kind === 'like').map((i) => [i.actor, i.replyId]), [[null, r.id]]);
    assert.ok(!JSON.stringify([ada, ben]).includes(CY));
  });

  it('do not repeat when a like is taken back and given again', async () => {
    const p = await post();
    await like(CY, 'post', p.id);
    await like(CY, 'post', p.id);
    await like(CY, 'post', p.id);
    assert.equal((await list(ADA)).items.filter((i) => i.kind === 'like').length, 1);
  });

  it('are not sent for liking your own', async () => {
    const p = await post();
    await like(ADA, 'post', p.id);
    assert.equal(await count(), 0);
  });
});

describe('reading', () => {
  it('lists newest first and pages with next', async () => {
    const p = await post();
    for (let i = 0; i < 5; i += 1) await reply(BEN, p.id, 'Ben', `Reply ${i}`);
    await db.exec(`update public.notifications set created_at = now() - (substr(body, 7)::int || ' minutes')::interval`);
    const first = await list(ADA, null, 2);
    assert.deepEqual(first.items.map((i) => i.body), ['Reply 0', 'Reply 1']);
    assert.ok(first.next);
    const second = await list(ADA, first.next, 2);
    assert.deepEqual(second.items.map((i) => i.body), ['Reply 2', 'Reply 3']);
    const last = await list(ADA, second.next, 2);
    assert.deepEqual(last.items.map((i) => i.body), ['Reply 4']);
    assert.equal(last.next, null);
  });

  it('keeps only the newest 100 in an inbox', async () => {
    const p = await post();
    for (let i = 0; i < 103; i += 1) await reply(BEN, p.id, 'Ben', `Reply ${i}`);
    assert.equal(await count(), 100);
  });

  it('hides notifications about a question that was hidden after reports', async () => {
    const p = await post();
    await reply(BEN, p.id);
    assert.equal(await unread(ADA), 1);
    for (const who of [BEN, CY, 'user_dee04']) await report(who, 'post', p.id);
    assert.equal(await unread(ADA), 0);
    assert.equal((await list(ADA)).items.length, 0);
  });
});

describe('read and unread', () => {
  it('marks some as read, and only the student\'s own', async () => {
    const p = await post();
    await reply(BEN, p.id);
    await reply(CY, p.id, 'Cy');
    const [a, b] = (await list(ADA)).items;
    assert.equal(await markRead(BEN, [a.id]), 0, 'someone else cannot mark it');
    assert.equal(await unread(ADA), 2);
    assert.equal(await markRead(ADA, [a.id]), 1);
    const after = (await list(ADA)).items;
    assert.equal(after.find((i) => i.id === a.id).read, true);
    assert.equal(after.find((i) => i.id === b.id).read, false);
  });

  it('marks everything read with null', async () => {
    const p = await post();
    await reply(BEN, p.id);
    await reply(CY, p.id, 'Cy');
    assert.equal(await markRead(ADA, null), 0);
    assert.equal((await list(ADA)).unread, 0);
  });
});

describe('removing', () => {
  it('deletes one of the student\'s own, and refuses another student\'s', async () => {
    const p = await post();
    await reply(BEN, p.id);
    const [n] = (await list(ADA)).items;
    assert.deepEqual(await call('select public.notif_delete($1,$2) as r', [BEN, n.id]), { ok: false, error: 'not_found' });
    assert.deepEqual(await call('select public.notif_delete($1,$2) as r', [ADA, n.id]), { ok: true, unread: 0 });
    assert.equal(await count(), 0);
  });

  it('clears the whole inbox of one student only', async () => {
    const p = await post();
    const q = await post(BEN, 'Another question about vectors?');
    await reply(BEN, p.id);
    await reply(ADA, q.id, 'Ada');
    assert.equal(await call('select public.notif_clear($1) as r', [ADA]), 1);
    assert.equal((await list(BEN)).items.length, 1);
  });

  it('goes with the question or the reply it is about', async () => {
    const p = await post();
    const r = await reply(BEN, p.id);
    await like(CY, 'reply', r.id);
    await call('select public.forum_delete($1,$2,$3) as r', [BEN, 'reply', r.id]);
    assert.equal((await list(BEN)).items.length, 0, 'the like on the deleted reply');
    assert.equal((await list(ADA)).items.length, 0, 'the reply notification');
    const p2 = await post(ADA, 'Second question about circles?');
    await reply(BEN, p2.id);
    await call('select public.forum_delete($1,$2,$3) as r', [ADA, 'post', p2.id]);
    assert.equal(await count(), 0);
  });

  it('leaves with the student when their account is deleted', async () => {
    const p = await post();
    await reply(BEN, p.id);
    assert.equal(await call('select public.notif_delete_user($1) as r', [ADA]), 1);
    assert.equal(await count(), 0);
  });
});

describe('announcements', () => {
  it('reach every student once, and a repeat does nothing', async () => {
    for (const u of [ADA, BEN]) await db.query(`insert into public.user_data (user_id, key, data) values ($1, 'progress', '{}')`, [u]);
    assert.equal(await call(`select public.notif_announce('Mocks are live', 'Open Practice.') as r`), 2);
    assert.equal(await call(`select public.notif_announce('Mocks are live', 'Open Practice.') as r`), 0);
    const [item] = (await list(ADA)).items;
    assert.deepEqual({ kind: item.kind, subject: item.subject, body: item.body, postId: item.postId }, { kind: 'announcement', subject: 'Mocks are live', body: 'Open Practice.', postId: null });
  });

  it('need a title', async () => {
    await assert.rejects(db.query(`select public.notif_announce('  ', 'x')`));
  });
});

describe('the student\'s own milestones (0026)', () => {
  const milestone = (user, kind, subject, body = '') => call('select public.notif_milestone($1,$2,$3,$4) as r', [user, kind, subject, body]);

  it('can be run twice without error', async () => {
    await db.exec(MILESTONES);
  });

  it('puts a known badge in the inbox once, and ignores anything else', async () => {
    assert.equal(await milestone(ADA, 'badge', 'streak7'), true);
    assert.equal(await milestone(ADA, 'badge', 'streak7'), false);
    assert.equal(await milestone(ADA, 'badge', 'made-up'), false);
    assert.equal(await milestone(ADA, 'announcement', 'Free stuff'), false);
    const { items } = await list(ADA);
    assert.deepEqual(items.map((n) => [n.kind, n.subject, n.body]), [['badge', 'streak7', '']]);
  });

  it('puts a weekly goal in the inbox once a week', async () => {
    assert.equal(await milestone(ADA, 'goal', '2026-11-09', '200/180'), true);
    assert.equal(await milestone(ADA, 'goal', '2026-11-09', '240/180'), false);
    assert.equal(await milestone(ADA, 'goal', '2026-11-16', 'lots'), false);
    assert.equal((await list(ADA)).items.length, 1);
  });

  it('gives last week\'s league rank from the league itself, only to students who joined and were ranked', async () => {
    const join = async (user, name, xp, joined = true) => {
      await db.query(`insert into public.user_data (user_id, key, data) values ($1, 'profile', $2)`, [user, { name, academic: { path: 'GCE_AL' } }]);
      await db.query(`insert into public.user_data (user_id, key, data) values ($1, 'settings', $2)`, [user, { leagueJoined: joined }]);
      await db.query(`insert into public.user_data (user_id, key, data) values ($1, 'progress', $2)`, [user, { totalXp: xp, daily: { '2026-11-10': { xp } } }]);
    };
    await join(ADA, 'Ada', 120);
    await join(BEN, 'Ben', 300);
    await join(CY, 'Cy', 500, false);
    const week = (user) => call('select public.notif_league_week($1,$2,$3,$4,$5) as r', [user, 'GCE_AL', '2026-11-09', '2026-11-15', 46]);
    assert.equal(await week(ADA), true);
    assert.equal(await week(ADA), false, 'once a week');
    assert.equal(await week(CY), false, 'did not join');
    const [item] = (await list(ADA)).items;
    assert.deepEqual([item.kind, item.subject, item.body], ['league', '46', '2/2']);
  });
});

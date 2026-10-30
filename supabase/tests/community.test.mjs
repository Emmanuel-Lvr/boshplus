// The forum migration, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db   (Node's own test runner: PGlite is an ES module and does not load inside Jest.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const SYNC_MIGRATION = readFileSync(new URL('../migrations/0001_user_data.sql', import.meta.url), 'utf8');
const MIGRATION = readFileSync(new URL('../migrations/0002_community.sql', import.meta.url), 'utf8');

let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;

const ADA = 'user_ada1';
const BEN = 'user_ben2';
const CY = 'user_cy003';
const DEE = 'user_dee04';

const post = async (user = ADA, over = {}) => {
  const a = { name: 'Ada', level: 3, path: 'GCE_AL', topic: 'al-physics', title: 'Why is vertical acceleration -g?', body: 'It confuses me.', ...over };
  const r = await call('select public.forum_create_post($1,$2,$3,$4,$5,$6,$7) as r', [user, a.name, a.level, a.path, a.topic, a.title, a.body]);
  return r.post;
};
const reply = async (user, postId, body = 'Because gravity never stops.', name = 'Ben') =>
  call('select public.forum_create_reply($1,$2,$3,$4,$5) as r', [user, name, 2, postId, body]);
const list = (user = ADA, over = {}) => {
  const a = { path: 'GCE_AL', topic: null, q: null, before: null, limit: 20, ...over };
  return call('select public.forum_list($1,$2,$3,$4,$5,$6) as r', [user, a.path, a.topic, a.q, a.before, a.limit]);
};
const get = (user, id) => call('select public.forum_get($1,$2) as r', [user, id]);
const like = (user, kind, id) => call('select public.forum_toggle_like($1,$2,$3) as r', [user, kind, id]);
const report = (user, kind, id, reason = 'unsafe') => call('select public.forum_report($1,$2,$3,$4) as r', [user, kind, id, reason]);
const del = (user, kind, id) => call('select public.forum_delete($1,$2,$3) as r', [user, kind, id]);
const solve = (user, postId, replyId) => call('select public.forum_mark_solved($1,$2,$3) as r', [user, postId, replyId]);

before(async () => {
  db = new PGlite();
  await db.exec(SYNC_MIGRATION);
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.forum_posts, public.forum_replies, public.forum_likes, public.forum_reports, public.user_data cascade');
});

describe('the community migration', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });

  it('creates a post and shows it to others without the author id', async () => {
    const p = await post();
    assert.equal(p.title, 'Why is vertical acceleration -g?');
    assert.equal(p.mine, true);
    assert.equal(p.likes, 0);
    assert.equal(p.replies, 0);
    assert.equal(p.solved, false);
    const { posts } = await list(BEN);
    assert.equal(posts.length, 1);
    assert.equal(posts[0].mine, false);
    assert.equal(posts[0].authorName, 'Ada');
    assert.ok(!('userId' in posts[0]) && !('user_id' in posts[0]));
  });

  it('refuses a post that is too short, too long, or for an unknown path', async () => {
    await assert.rejects(post(ADA, { title: 'Hi' }));
    await assert.rejects(post(ADA, { title: 'x'.repeat(141) }));
    await assert.rejects(post(ADA, { body: 'x'.repeat(2001) }));
    await assert.rejects(post(ADA, { path: 'MBA' }));
    await assert.rejects(post(ADA, { topic: 'Bad Topic!' }));
  });

  it('keeps each academic path in its own forum', async () => {
    await post(ADA, { path: 'GCE_AL' });
    await post(BEN, { path: 'HND', topic: 'general', title: 'A question for HND students' });
    assert.equal((await list(CY, { path: 'GCE_AL' })).posts.length, 1);
    assert.equal((await list(CY, { path: 'HND' })).posts[0].title, 'A question for HND students');
    assert.equal((await list(CY, { path: 'BTS' })).posts.length, 0);
  });

  it('filters by topic, and "all" shows every topic', async () => {
    await post(ADA, { topic: 'al-physics', title: 'Physics question here' });
    await post(ADA, { topic: 'papers', title: 'Past paper question here' });
    assert.equal((await list(ADA, { topic: 'papers' })).posts.length, 1);
    assert.equal((await list(ADA, { topic: 'all' })).posts.length, 2);
    assert.equal((await list(ADA, { topic: null })).posts.length, 2);
  });

  it('searches titles and bodies, and treats % and _ as plain characters', async () => {
    await post(ADA, { title: 'Projectile motion question', body: 'Neglect air resistance.' });
    await post(ADA, { title: 'Chemistry rates of reaction', body: 'We got 50% yield in the lab.' });
    assert.equal((await list(ADA, { q: 'projectile' })).posts.length, 1);
    assert.equal((await list(ADA, { q: 'AIR RESISTANCE' })).posts.length, 1);
    assert.equal((await list(ADA, { q: '50%' })).posts.length, 1);
    assert.equal((await list(ADA, { q: '%' })).posts.length, 1, 'a lone % matches only the text that has one');
    assert.equal((await list(ADA, { q: '_' })).posts.length, 0);
    assert.equal((await list(ADA, { q: '   ' })).posts.length, 2, 'blank search = no search');
  });

  it('pages newest first and says when there is a next page', async () => {
    for (let i = 1; i <= 5; i++) {
      await post(ADA, { title: `Question number ${i}` });
      await db.query("update public.forum_posts set created_at = now() - make_interval(mins => $1) where title = $2", [10 - i, `Question number ${i}`]);
    }
    const first = await list(ADA, { limit: 2 });
    assert.deepEqual(first.posts.map((p) => p.title), ['Question number 5', 'Question number 4']);
    assert.ok(first.next);
    const second = await list(ADA, { limit: 2, before: first.next });
    assert.deepEqual(second.posts.map((p) => p.title), ['Question number 3', 'Question number 2']);
    const third = await list(ADA, { limit: 2, before: second.next });
    assert.deepEqual(third.posts.map((p) => p.title), ['Question number 1']);
    assert.equal(third.next, null);
  });

  it('caps the page size', async () => {
    assert.equal((await list(ADA, { limit: 100000 })).posts.length, 0);
    assert.equal((await list(ADA, { limit: 0 })).posts.length, 0);
  });

  describe('author level', () => {
    const xpOf = (user) => call('select public.forum_author_xp($1)::int as r', [user]);
    it('reads total XP from the synced progress, and is 0 without any', async () => {
      assert.equal(await xpOf(ADA), 0);
      await db.query("insert into public.user_data (user_id, key, data) values ($1, 'progress', $2::jsonb)", [ADA, JSON.stringify({ totalXp: 1250 })]);
      assert.equal(await xpOf(ADA), 1250);
      assert.equal(await xpOf(BEN), 0);
    });
    it('ignores a document whose XP is not a plain number', async () => {
      await db.query("insert into public.user_data (user_id, key, data) values ($1, 'progress', $2::jsonb)", [ADA, JSON.stringify({ totalXp: 'lots' })]);
      assert.equal(await xpOf(ADA), 0);
      await db.query("update public.user_data set data = $1::jsonb", [JSON.stringify({ totalXp: -5 })]);
      assert.equal(await xpOf(ADA), 0);
    });
  });

  describe('replies', () => {
    it('adds a reply, counts it, and lists replies oldest first', async () => {
      const p = await post();
      const r1 = await reply(BEN, p.id, 'First answer');
      assert.equal(r1.ok, true);
      assert.equal(r1.reply.mine, true);
      await db.query("update public.forum_replies set created_at = now() - interval '1 hour'");
      await reply(CY, p.id, 'Second answer', 'Cy');
      const g = await get(ADA, p.id);
      assert.equal(g.post.replies, 2);
      assert.deepEqual(g.replies.map((r) => r.body), ['First answer', 'Second answer']);
      assert.equal(g.replies[0].mine, false);
      assert.ok(!('userId' in g.replies[0]));
    });

    it('marks the asker\'s own replies', async () => {
      const p = await post(ADA);
      await reply(ADA, p.id, 'Thanks, I worked it out', 'Ada');
      assert.equal((await get(BEN, p.id)).replies[0].byAsker, true);
    });

    it('refuses to reply to a post that does not exist or is hidden', async () => {
      assert.deepEqual(await reply(BEN, '00000000-0000-0000-0000-000000000000'), { ok: false, error: 'not_found' });
      const p = await post();
      await db.query("update public.forum_posts set status = 'hidden'");
      assert.deepEqual(await reply(BEN, p.id), { ok: false, error: 'not_found' });
    });

    it('refuses an empty or too long reply', async () => {
      const p = await post();
      await assert.rejects(reply(BEN, p.id, ''));
      await assert.rejects(reply(BEN, p.id, 'x'.repeat(1501)));
    });
  });

  describe('likes', () => {
    it('toggles a like on a post, one per student', async () => {
      const p = await post();
      assert.deepEqual(await like(BEN, 'post', p.id), { ok: true, liked: true, likes: 1 });
      assert.deepEqual(await like(CY, 'post', p.id), { ok: true, liked: true, likes: 2 });
      assert.deepEqual(await like(BEN, 'post', p.id), { ok: true, liked: false, likes: 1 });
      const g = await get(CY, p.id);
      assert.equal(g.post.likes, 1);
      assert.equal(g.post.liked, true);
      assert.equal((await get(BEN, p.id)).post.liked, false);
    });

    it('likes replies too', async () => {
      const p = await post();
      const { reply: r } = await reply(BEN, p.id);
      assert.deepEqual(await like(ADA, 'reply', r.id), { ok: true, liked: true, likes: 1 });
      assert.equal((await get(ADA, p.id)).replies[0].liked, true);
    });

    it('cannot like something that is not there', async () => {
      assert.deepEqual(await like(BEN, 'post', '00000000-0000-0000-0000-000000000000'), { ok: false, error: 'not_found' });
    });
  });

  describe('solved', () => {
    it('lets the asker mark a reply as the answer, and change or clear it', async () => {
      const p = await post(ADA);
      const { reply: r1 } = await reply(BEN, p.id, 'Answer one');
      const { reply: r2 } = await reply(CY, p.id, 'Answer two', 'Cy');
      assert.equal((await solve(ADA, p.id, r1.id)).ok, true);
      let g = await get(BEN, p.id);
      assert.equal(g.post.solved, true);
      assert.equal(g.post.solvedReplyId, r1.id);
      await solve(ADA, p.id, r2.id);
      assert.equal((await get(BEN, p.id)).post.solvedReplyId, r2.id);
      await solve(ADA, p.id, null);
      g = await get(BEN, p.id);
      assert.equal(g.post.solved, false);
    });

    it('does not let anyone else decide, or use a reply from another post', async () => {
      const p = await post(ADA);
      const other = await post(ADA, { title: 'A different question entirely' });
      const { reply: r } = await reply(BEN, p.id);
      const { reply: wrong } = await reply(BEN, other.id);
      assert.deepEqual(await solve(BEN, p.id, r.id), { ok: false, error: 'forbidden' });
      assert.deepEqual(await solve(ADA, p.id, wrong.id), { ok: false, error: 'not_found' });
      assert.equal((await get(ADA, p.id)).post.solved, false);
    });
  });

  describe('reports', () => {
    it('hides a post once three different students report it', async () => {
      const p = await post(ADA);
      assert.deepEqual(await report(BEN, 'post', p.id), { ok: true, hidden: false });
      assert.deepEqual(await report(BEN, 'post', p.id), { ok: true, hidden: false }, 'the same student twice counts once');
      assert.deepEqual(await report(CY, 'post', p.id), { ok: true, hidden: false });
      assert.equal((await list(DEE)).posts.length, 1);
      assert.deepEqual(await report(DEE, 'post', p.id), { ok: true, hidden: true });
      assert.equal((await list(DEE)).posts.length, 0);
      assert.deepEqual(await get(DEE, p.id), { ok: false, error: 'not_found' });
      // It is kept for review, not erased.
      assert.equal((await db.query('select count(*)::int as n from public.forum_posts')).rows[0].n, 1);
    });

    it('hides a reply, not the post under it', async () => {
      const p = await post(ADA);
      const { reply: r } = await reply(BEN, p.id, 'Something rude');
      await report(ADA, 'reply', r.id);
      await report(CY, 'reply', r.id);
      assert.equal((await report(DEE, 'reply', r.id)).hidden, true);
      const g = await get(ADA, p.id);
      assert.equal(g.ok, true);
      assert.equal(g.replies.length, 0);
    });

    it('does not let students report their own posts', async () => {
      const p = await post(ADA);
      assert.deepEqual(await report(ADA, 'post', p.id), { ok: false, error: 'own_content' });
    });

    it('refuses an unknown reason and an unknown target', async () => {
      const p = await post(ADA);
      await assert.rejects(report(BEN, 'post', p.id, 'because'));
      assert.deepEqual(await report(BEN, 'post', '00000000-0000-0000-0000-000000000000'), { ok: false, error: 'not_found' });
    });
  });

  describe('deleting', () => {
    it('lets students delete their own post, with its replies and likes, and nobody else', async () => {
      const p = await post(ADA);
      await reply(BEN, p.id);
      await like(CY, 'post', p.id);
      assert.deepEqual(await del(BEN, 'post', p.id), { ok: false, error: 'not_found' });
      assert.deepEqual(await del(ADA, 'post', p.id), { ok: true });
      for (const t of ['forum_posts', 'forum_replies', 'forum_likes']) {
        assert.equal((await db.query(`select count(*)::int as n from public.${t}`)).rows[0].n, 0, t);
      }
    });

    it('deletes a reply, fixes the count and un-solves the post', async () => {
      const p = await post(ADA);
      const { reply: r } = await reply(BEN, p.id);
      await solve(ADA, p.id, r.id);
      assert.deepEqual(await del(CY, 'reply', r.id), { ok: false, error: 'not_found' });
      assert.deepEqual(await del(BEN, 'reply', r.id), { ok: true });
      const g = await get(ADA, p.id);
      assert.equal(g.post.replies, 0);
      assert.equal(g.post.solved, false);
    });
  });

  describe('account deletion', () => {
    it('removes everything the student wrote, liked or reported, and repairs the counts of what is left', async () => {
      const mine = await post(ADA, { title: 'Ada asks something here' });
      const theirs = await post(BEN, { title: 'Ben asks something here' });
      const { reply: byBen } = await reply(BEN, mine.id, 'Ben answers Ada');
      const { reply: byAda } = await reply(ADA, theirs.id, 'Ada answers Ben', 'Ada');
      await solve(BEN, theirs.id, byAda.id);
      await like(ADA, 'post', theirs.id);
      await like(CY, 'post', theirs.id);
      await like(ADA, 'reply', byBen.id);
      await report(ADA, 'post', theirs.id);

      assert.equal(await call('select public.forum_delete_user($1) as r', [ADA]), 2 /* one post, one reply */);

      const { posts } = await list(CY);
      assert.deepEqual(posts.map((p) => p.title), ['Ben asks something here']);
      assert.equal(posts[0].replies, 0, 'Ada\'s reply no longer counts');
      assert.equal(posts[0].likes, 1, 'Ada\'s like no longer counts');
      assert.equal(posts[0].solved, false, 'the answer was Ada\'s');
      for (const t of ['forum_likes', 'forum_reports']) {
        const n = (await db.query(`select count(*)::int as n from public.${t} where ${t === 'forum_likes' ? 'user_id' : 'reporter_id'} = $1`, [ADA])).rows[0].n;
        assert.equal(n, 0, t);
      }
      // Ben's reply on Ada's deleted post went with it, and nothing of Ada's is left anywhere.
      assert.equal((await db.query("select count(*)::int as n from public.forum_replies where user_id = $1 or post_id = $2", [ADA, mine.id])).rows[0].n, 0);
    });

    it('does nothing for a student who never posted', async () => {
      await post(ADA);
      assert.equal(await call('select public.forum_delete_user($1) as r', ['user_nobody']), 0);
      assert.equal((await list(ADA)).posts.length, 1);
    });
  });
});

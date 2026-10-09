import { beforeEach, describe, expect, it } from '@jest/globals';

import { usePremiumStore } from '@/premium/store';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';
import { useTutorStore } from '@/store/tutor';
import { useUserStore } from '@/store/user';
import { hasUnsyncedChanges, storeAdapters, wipeLocalAccountData } from '@/sync/documents';
import type { Adapter, DocKey } from '@/sync/engine';
import { canonical } from '@/sync/merge';

const adapter = (key: DocKey): Adapter => storeAdapters().find((a) => a.key === key)!;
const AL = { path: 'GCE_AL' as const, subjects: ['al-math'] };
const OL = { path: 'GCE_OL' as const, subjects: ['ol-physics'] };

beforeEach(() => {
  wipeLocalAccountData();
  useSettingsStore.setState({ language: 'en', tutorMode: 'guided', naturalVoice: true, soundEffects: true, ollieTips: true, syncChats: false, aiConsent: true, analytics: false });
});

describe('what is synced', () => {
  it('has every kind of data, and chats only once the student turns the backup on', () => {
    expect(storeAdapters().map((a) => a.key)).toEqual(['profile', 'progress', 'mistakes', 'settings', 'chats']);
    const chats = adapter('chats');
    expect(chats.enabled?.()).toBe(false);
    useSettingsStore.setState({ syncChats: true });
    expect(chats.enabled?.()).toBe(true);
  });

  it('leaves private choices out of the account: AI consent, analytics, the backup switch itself, and Premium', () => {
    useSettingsStore.setState({ aiConsent: true, analytics: true, syncChats: true });
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: null });
    const everything = JSON.stringify(storeAdapters().map((a) => a.read()));
    for (const secret of ['aiConsent', 'analytics', 'syncChats', 'premium', 'email']) expect(everything).not.toContain(secret);
  });
});

describe('progress', () => {
  it('reads what the stores hold, including best paper results, and writes it back', () => {
    useUserStore.setState({ totalXp: 240, streak: 3, longestStreak: 5, lastActive: '2026-10-04', lessonsDone: ['l1'], scores: { 'lesson:l1': { correct: 4, total: 5 } } });
    usePapersStore.setState({ best: { p1: { correct: 7, total: 10 } } });
    const doc = adapter('progress').read();
    expect(doc).toMatchObject({ totalXp: 240, streak: 3, longestStreak: 5, lastActive: '2026-10-04', lessonsDone: ['l1'], papersBest: { p1: { correct: 7, total: 10 } } });

    wipeLocalAccountData();
    adapter('progress').apply(doc);
    expect(useUserStore.getState()).toMatchObject({ totalXp: 240, streak: 3, lessonsDone: ['l1'] });
    expect(usePapersStore.getState().best).toEqual({ p1: { correct: 7, total: 10 } });
  });

  it('merges with the account\'s copy without ever lowering XP, and never touches other user data', () => {
    useUserStore.setState({ totalXp: 100, name: 'Amina', email: 'a@example.com' });
    const merged = adapter('progress').merge(undefined, adapter('progress').read(), { totalXp: 400, lessonsDone: ['l9'] });
    expect(merged).toMatchObject({ totalXp: 400, lessonsDone: ['l9'] });
    adapter('progress').apply(merged);
    expect(useUserStore.getState()).toMatchObject({ totalXp: 400, name: 'Amina', email: 'a@example.com' });
  });

  it('ignores damaged values from the network instead of storing them', () => {
    useUserStore.setState({ totalXp: 50, streak: 2, lessonsDone: ['l1'] });
    adapter('progress').apply({ totalXp: -5, streak: 'many', longestStreak: NaN, lastActive: 'yesterday', pathStats: [], lessonsDone: 'l2', scores: null, daily: 7, papersBest: 'x' });
    expect(useUserStore.getState()).toMatchObject({ totalXp: 50, streak: 2, lessonsDone: ['l1'], lastActive: null });
    expect(usePapersStore.getState().best).toEqual({});
  });
});

describe('profile', () => {
  it('writes the name and the academic profile from the account, switching path properly', () => {
    useAcademicStore.getState().commit(OL);
    adapter('profile').apply({ name: 'Amina', academic: AL });
    expect(useUserStore.getState().name).toBe('Amina');
    expect(useAcademicStore.getState().profile).toMatchObject({ path: 'GCE_AL' });
  });

  it('never removes this phone\'s profile because the account has none yet', () => {
    useAcademicStore.getState().commit(AL);
    const a = adapter('profile');
    const merged = a.merge(undefined, a.read(), { name: 'Student', academic: null });
    expect(merged.academic).toMatchObject({ path: 'GCE_AL' });
    a.apply({ name: 'Student', academic: null });
    expect(useAcademicStore.getState().profile).toMatchObject({ path: 'GCE_AL' });
  });

  it('ignores a profile with an unknown path or odd name', () => {
    useAcademicStore.getState().commit(AL);
    adapter('profile').apply({ name: 'x'.repeat(500), academic: { path: 'NOT_A_PATH', subjects: [] } });
    expect(useAcademicStore.getState().profile).toMatchObject({ path: 'GCE_AL' });
    expect(useUserStore.getState().name).toBe('Student');
  });

  it('takes the account\'s profile on a new phone that has only its own onboarding answers', () => {
    useAcademicStore.getState().commit(OL);
    const a = adapter('profile');
    const merged = a.merge(undefined, a.read(), { name: 'Amina', academic: AL });
    expect(merged.academic).toMatchObject({ path: 'GCE_AL' });
  });
});

describe('mistakes', () => {
  const m = (id: string) => ({ key: id, paperId: 'p1', questionId: id, lastPicked: 1, wrongCount: 2, addedAt: 5 });

  it('round-trips, and drops entries that are not mistakes', () => {
    useMistakesStore.setState({ items: { a: m('a') } });
    const doc = adapter('mistakes').read();
    adapter('mistakes').apply({ items: { ...(doc.items as object), bad1: { key: 1 }, bad2: 'x', bad3: { ...m('c'), wrongCount: -3 } } });
    expect(Object.keys(useMistakesStore.getState().items)).toEqual(['a']);
  });

  it('ignores a document that is not a collection', () => {
    useMistakesStore.setState({ items: { a: m('a') } });
    adapter('mistakes').apply({ items: 'oops' });
    expect(Object.keys(useMistakesStore.getState().items)).toEqual(['a']);
  });
});

describe('chats', () => {
  const chat = (id: string, updatedAt: number) => ({ id, title: `Chat ${id}`, createdAt: 1, updatedAt, messages: [{ id: `${id}-1`, role: 'user' as const, text: 'hi', at: 1 }] });

  it('flattens the chats of every path with their path, and puts them back by path, newest first', () => {
    useTutorStore.setState({ chats: { GCE_AL: [chat('c1', 20), chat('c2', 10)], GCE_OL: [chat('c3', 5)] }, activeChat: { GCE_AL: 'c2' } });
    const doc = adapter('chats').read() as { chats: Record<string, { path: string }> };
    expect(Object.keys(doc.chats).sort()).toEqual(['c1', 'c2', 'c3']);
    expect(doc.chats.c3.path).toBe('GCE_OL');

    useTutorStore.getState().clearAll();
    adapter('chats').apply(doc);
    expect(useTutorStore.getState().chats.GCE_AL?.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(useTutorStore.getState().chats.GCE_OL?.map((c) => c.id)).toEqual(['c3']);
  });

  it('keeps the chat being shown, unless it is gone', () => {
    useTutorStore.setState({ chats: { GCE_AL: [chat('c1', 20)] }, activeChat: { GCE_AL: 'c1' } });
    const keep = adapter('chats').read();
    adapter('chats').apply(keep);
    expect(useTutorStore.getState().activeChat.GCE_AL).toBe('c1');
    adapter('chats').apply({ chats: {} });
    expect(useTutorStore.getState().activeChat.GCE_AL).toBeNull();
  });

  it('skips malformed chats and chats of unknown paths', () => {
    adapter('chats').apply({ chats: { ok: { ...chat('ok', 1), path: 'GCE_AL' }, noPath: chat('noPath', 1), badPath: { ...chat('badPath', 1), path: 'MARS' }, noMessages: { id: 'nm', path: 'GCE_AL', updatedAt: 1 }, junk: 5 } });
    expect(useTutorStore.getState().chats.GCE_AL?.map((c) => c.id)).toEqual(['ok']);
  });
});

describe('settings', () => {
  it('syncs preferences only, and ignores values that are not valid choices', () => {
    adapter('settings').apply({ language: 'fr', tutorMode: 'direct', soundEffects: false, naturalVoice: 'yes', ollieTips: 1, aiConsent: false, analytics: true });
    expect(useSettingsStore.getState()).toMatchObject({ language: 'fr', tutorMode: 'direct', soundEffects: false, naturalVoice: true, ollieTips: true, aiConsent: true, analytics: false });
    adapter('settings').apply({ language: 'klingon', tutorMode: 'psychic' });
    expect(useSettingsStore.getState()).toMatchObject({ language: 'fr', tutorMode: 'direct' });
  });

  it('syncs the choice to be on the league board, which is off by default and only ever a real yes or no', () => {
    expect(useSettingsStore.getState().leagueJoined).toBe(false);
    expect(adapter('settings').read()).toMatchObject({ leagueJoined: false });
    adapter('settings').apply({ leagueJoined: true });
    expect(useSettingsStore.getState().leagueJoined).toBe(true);
    expect(adapter('settings').read()).toMatchObject({ leagueJoined: true });
    adapter('settings').apply({ leagueJoined: 'yes' });
    expect(useSettingsStore.getState().leagueJoined).toBe(true);
  });

  it('forgets Premium when the account is wiped from the phone, so the next student never inherits it', () => {
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: null });
    wipeLocalAccountData();
    expect(usePremiumStore.getState().premium).toBe(false);
  });

  it('is switched off again when the account is wiped from the phone, so the next student never inherits it', () => {
    useSettingsStore.setState({ leagueJoined: true });
    wipeLocalAccountData();
    expect(useSettingsStore.getState().leagueJoined).toBe(false);
  });
});

describe('hasUnsyncedChanges', () => {
  it('is true until the phone has a reference copy, then only when something differs from it', () => {
    useAcademicStore.getState().commit(AL);
    expect(hasUnsyncedChanges({})).toBe(true);
    const base = Object.fromEntries(storeAdapters().filter((a) => !a.enabled || a.enabled()).map((a) => [a.key, a.read()]));
    expect(hasUnsyncedChanges(base)).toBe(false);
    useUserStore.setState({ totalXp: 999 });
    expect(hasUnsyncedChanges(base)).toBe(true);
  });

  it('does not count chats while the backup is off', () => {
    const base = Object.fromEntries(storeAdapters().filter((a) => a.key !== 'chats').map((a) => [a.key, a.read()]));
    useTutorStore.setState({ chats: { GCE_AL: [chat('c1')] } });
    expect(hasUnsyncedChanges(base)).toBe(false);
    function chat(id: string) {
      return { id, title: 't', createdAt: 1, updatedAt: 1, messages: [] };
    }
  });
});

describe('wipeLocalAccountData', () => {
  it('clears one student\'s data from the phone but keeps the phone\'s own preferences', () => {
    useAcademicStore.getState().commit(AL);
    useUserStore.setState({ name: 'Amina', email: 'a@example.com', totalXp: 500, lessonsDone: ['l1'] });
    useMistakesStore.setState({ items: { a: { key: 'a', paperId: 'p', questionId: 'a', lastPicked: 0, wrongCount: 1, addedAt: 1 } } });
    usePapersStore.setState({ best: { p1: { correct: 1, total: 2 } }, saved: ['p1'] });
    useTutorStore.setState({ chats: { GCE_AL: [{ id: 'c', title: 't', createdAt: 1, updatedAt: 1, messages: [] }] } });
    useSettingsStore.setState({ language: 'fr', soundEffects: false });

    wipeLocalAccountData();
    expect(useUserStore.getState()).toMatchObject({ name: 'Student', email: null, totalXp: 0, lessonsDone: [] });
    expect(useMistakesStore.getState().items).toEqual({});
    expect(usePapersStore.getState()).toMatchObject({ best: {}, saved: [] });
    expect(useTutorStore.getState().chats).toEqual({});
    expect(useAcademicStore.getState().profile).toBeNull();
    expect(useSettingsStore.getState()).toMatchObject({ language: 'fr', soundEffects: false });
    expect(canonical(adapter('progress').read())).toContain('"totalXp":0');
  });
});

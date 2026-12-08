/** @jest-environment node */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { POST } from '@/app/api/tutor+api';
import { searchLessons } from '@/server/knowledge/lessons-index';
import { resetKnowledgeCache } from '@/server/knowledge/retrieve';

const mockReply = jest.fn<(provider: string, system: string, turns: { role: string; content: string }[], options?: unknown) => Promise<string>>();
const mockStream = jest.fn<(provider: string, system: string, turns: unknown[], onText: (p: string) => void) => Promise<string>>();
jest.mock('@/server/tutor-providers', () => {
  const actual = jest.requireActual<typeof import('@/server/tutor-providers')>('@/server/tutor-providers');
  return { ...actual, hasKey: () => true, pickProvider: () => 'gemini', generateReply: (...a: Parameters<typeof mockReply>) => mockReply(...a), streamReply: (...a: Parameters<typeof mockStream>) => mockStream(...a) };
});
jest.mock('@/server/guard', () => ({ guard: async () => null }));

const profile = { path: 'GCE_AL', subjects: ['al-bio'] };
const post = (body: unknown) => POST(new Request('http://localhost/api/tutor', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
const system = () => mockReply.mock.calls[0][1];

beforeEach(() => {
  mockReply.mockReset();
  mockStream.mockReset();
  resetKnowledgeCache();
  delete process.env.SUPABASE_URL;
});

describe('Ollie with the knowledge service', () => {
  it('gives Ollie numbered reference passages and credits the ones he cites under the answer', async () => {
    mockReply.mockResolvedValue('An enzyme’s active site fits its substrate [1].');
    const res = await post({ profile, messages: [{ role: 'user', content: 'How does an enzyme active site bind a substrate?' }] });
    const { reply } = (await res.json()) as { reply: string };
    expect(system()).toContain('REFERENCE MATERIAL');
    expect(system()).toMatch(/\[1\] BoshPlus lesson: /);
    expect(reply).toMatch(/^An enzyme’s active site fits its substrate \[1\]\.\n\nSources:\n\[1\] BoshPlus lesson: /);
  });

  it('adds no source list when the answer cites nothing', async () => {
    mockReply.mockResolvedValue('Hello! Ask me anything about your subjects.');
    const { reply } = (await (await post({ profile, messages: [{ role: 'user', content: 'Hello' }] })).json()) as { reply: string };
    expect(reply).toBe('Hello! Ask me anything about your subjects.');
  });

  it('reads the open lesson’s notes first, and not from another path', async () => {
    const [hit] = searchLessons('enzyme active site', 'GCE_AL');
    mockReply.mockResolvedValue('Summary.');
    await post({ profile, messages: [{ role: 'user', content: 'Summarise this lesson' }], lessonId: hit.lessonId });
    expect(system()).toContain("THE STUDENT'S LESSON NOTES");
    expect(system()).toContain(hit.title);
    mockReply.mockClear();
    await post({ profile: { path: 'HND', subjects: [] }, messages: [{ role: 'user', content: 'Summarise this lesson' }], lessonId: hit.lessonId });
    expect(system()).not.toContain("THE STUDENT'S LESSON NOTES");
  });

  it('uses the progress picture for this answer, keeping only well-formed topics', async () => {
    mockReply.mockResolvedValue('Start with enzymes.');
    await post({
      profile,
      messages: [{ role: 'user', content: 'What should I revise?' }],
      progress: { lessonsDone: 4, weak: [{ label: 'Enzymology', subjectId: 'al-bio', wrong: 5 }, { label: 'Bad', wrong: -1 }, { label: '<script>x</script>', wrong: 2 }, { nope: true }] },
    });
    expect(system()).toContain('STUDENT PROGRESS');
    expect(system()).toContain('Lessons finished: 4.');
    expect(system()).toContain('- Enzymology: 5 wrong answers');
    expect(system()).not.toContain('Bad:');
    expect(system()).not.toContain('<script>');
    expect(system()).toMatch(/asked what to revise: start from these topics/);
  });

  it('ignores a malformed lesson id', async () => {
    mockReply.mockResolvedValue('ok');
    const res = await post({ profile, messages: [{ role: 'user', content: 'Hi' }], lessonId: '../../etc/passwd' });
    expect(res.status).toBe(200);
    expect(system()).not.toContain("THE STUDENT'S LESSON NOTES");
  });

  it('streams the answer and puts the credits in the finished reply', async () => {
    mockStream.mockImplementation(async (_p, _s, _t, onText) => {
      const text = 'The substrate binds the active site [1]. And more text to pass the holdback.';
      onText(text);
      return text;
    });
    const res = await post({ profile, messages: [{ role: 'user', content: 'How does an enzyme active site bind a substrate?' }], stream: true });
    const events = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(events[1]).toEqual({ type: 'status', status: 'syllabus' });
    expect(events.at(-1).type).toBe('done');
    expect(events.at(-1).reply).toMatch(/\n\nSources:\n\[1\] BoshPlus lesson: /);
  });
});

import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { askTutor, TutorError } from '@/lib/tutor';
import { systemPromptFor } from '@/server/tutor-prompt';

const mockPost = jest.fn<(path: string, body: unknown) => Promise<unknown>>();
jest.mock('@/lib/api', () => ({ postJson: (path: string, body: unknown) => mockPost(path, body) }));

const profile = { path: 'GCE_AL' as const, subjects: ['al-math'] };
const thread = [{ id: '1', role: 'user' as const, text: 'How do I factorise x² − 5x + 6?', at: 1 }];
const reply = (body: unknown, ok = true) => ({ ok, json: async () => body });

describe('askTutor', () => {
  beforeEach(() => {
    mockPost.mockReset();
  });

  it('returns the answer with the suggestions written for it', async () => {
    mockPost.mockResolvedValue(reply({ reply: 'Find two numbers…', followUps: ['Why −2 and −3?', 'Try x² − 7x + 10 = 0 with me', 'What if the middle term were +5x?'] }));
    expect(await askTutor(profile, thread, 'en')).toEqual({ reply: 'Find two numbers…', followUps: ['Why −2 and −3?', 'Try x² − 7x + 10 = 0 with me', 'What if the middle term were +5x?'] });
  });

  it('gives no suggestions, rather than failing, when the server sends none or sends rubbish', async () => {
    mockPost.mockResolvedValue(reply({ reply: 'An answer.' }));
    expect((await askTutor(profile, thread)).followUps).toEqual([]);
    mockPost.mockResolvedValue(reply({ reply: 'An answer.', followUps: 'oops' }));
    expect((await askTutor(profile, thread)).followUps).toEqual([]);
    mockPost.mockResolvedValue(reply({ reply: 'An answer.', followUps: ['Why?', 7, '  ', 'And?', 'More?', 'Too many?'] }));
    expect((await askTutor(profile, thread)).followUps).toEqual(['Why?', 'And?', 'More?']);
  });

  it('still reports a failure in words the student can read', async () => {
    mockPost.mockResolvedValue(reply({ error: 'rate_limited', message: 'Slow down a little.' }, false));
    await expect(askTutor(profile, thread)).rejects.toMatchObject({ code: 'rate_limited', message: 'Slow down a little.' });
    mockPost.mockRejectedValue(new Error('network'));
    await expect(askTutor(profile, thread)).rejects.toBeInstanceOf(TutorError);
  });
});

describe('the tutor system prompt', () => {
  it('asks for follow-up suggestions in every mode and language', () => {
    for (const language of ['en', 'fr'] as const) {
      for (const mode of ['guided', 'direct'] as const) {
        expect(systemPromptFor(profile, { language, mode })).toContain('<followups>');
      }
    }
  });
});

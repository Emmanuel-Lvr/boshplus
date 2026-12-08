/** @jest-environment node */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { documentText, DocumentError, PERMISSION_LICENCE } from '@/server/knowledge/documents';
import { booksFor, isPlainCcBy, matchSections, sectionText, type OpenStaxSection } from '@/server/knowledge/openstax';

const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));

describe('your own documents', () => {
  it('reads pasted text and text or Markdown files, keeping headings', async () => {
    expect(await documentText({ text: 'Le bilan comptable' })).toBe('Le bilan comptable');
    expect(await documentText({ file: { base64: b64('# Le bilan\nActif et passif.'), mime: 'text/markdown' } })).toBe('== Le bilan ==\nActif et passif.');
    expect(await documentText({ file: { base64: b64('Écritures'), mime: 'text/plain' } })).toBe('Écritures');
  });

  it('refuses Word files, empty forms and a PDF when the server has no Gemini key', async () => {
    await expect(documentText({ file: { base64: b64('x'), mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } })).rejects.toThrow(/PDF/);
    await expect(documentText({})).rejects.toBeInstanceOf(DocumentError);
    const key = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    await expect(documentText({ file: { base64: b64('%PDF-1.4'), mime: 'application/pdf' } })).rejects.toMatchObject({ code: 'not_configured' });
    if (key) process.env.GEMINI_API_KEY = key;
  });

  describe('saving', () => {
    const rpc = jest.fn<(name: string, args: Record<string, unknown>) => Promise<unknown>>();
    beforeEach(() => {
      jest.resetModules();
      rpc.mockReset();
      rpc.mockResolvedValue({ id: 12, changed: true });
      jest.doMock('@/server/supabase', () => ({ ...(jest.requireActual('@/server/supabase') as object), rpc }));
    });

    it('stores plain text with the chosen permission as its credit, and no public address', async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after jest.doMock
      const { saveOwnerDocument } = require('@/server/knowledge/documents') as typeof import('@/server/knowledge/documents');
      const text = `== Le plan comptable OHADA ==\n${'Les comptes sont classés en neuf classes. '.repeat(20)}\n<script>alert(1)</script>`;
      const out = await saveOwnerDocument({ title: 'SYSCOHADA <b>révisé</b>', author: 'M. Ndi', subjects: ['bts-accounting', 'BAD ID!'], lang: 'fr', permission: 'permission', text }, { url: 'https://x.supabase.co', key: 'k' });
      expect(out).toMatchObject({ id: 12, changed: true });
      const args = rpc.mock.calls[0][1] as { p_doc: Record<string, unknown>; p_chunks: { body: string }[] };
      expect(args.p_doc).toMatchObject({ source: 'owner', lang: 'fr', url: null, licence_url: null, licence: PERMISSION_LICENCE.permission, subjects: ['bts-accounting'], title: 'SYSCOHADA révisé' });
      expect(String(args.p_doc.attribution)).toBe('SYSCOHADA révisé, M. Ndi (used with permission)');
      expect(args.p_chunks.some((c) => /<script|alert/.test(c.body))).toBe(false);
    });

    it('needs a title, a subject and a permission', async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after jest.doMock
      const { saveOwnerDocument } = require('@/server/knowledge/documents') as typeof import('@/server/knowledge/documents');
      const cfg = { url: 'https://x.supabase.co', key: 'k' };
      await expect(saveOwnerDocument({ title: '', subjects: ['al-bio'], lang: 'en', permission: 'own', text: 'x' }, cfg)).rejects.toThrow(/title/);
      await expect(saveOwnerDocument({ title: 'T', subjects: [], lang: 'en', permission: 'own', text: 'x' }, cfg)).rejects.toThrow(/subject/);
      await expect(saveOwnerDocument({ title: 'T', subjects: ['al-bio'], lang: 'en', permission: 'stolen' as never, text: 'x' }, cfg)).rejects.toThrow(/use this document/);
      expect(rpc).not.toHaveBeenCalled();
    });
  });
});

describe('OpenStax', () => {
  it('only accepts plain CC BY books', () => {
    expect(isPlainCcBy({ url: 'http://creativecommons.org/licenses/by/4.0/', name: 'Creative Commons Attribution License' })).toBe(true);
    expect(isPlainCcBy({ url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/', name: 'Creative Commons Attribution-NonCommercial-ShareAlike License' })).toBe(false);
    expect(isPlainCcBy(undefined)).toBe(false);
    expect(booksFor('physics', 'GCE_OL').map((b) => b.title)).toEqual(['Physics']);
    expect(booksFor('biology', 'GCE_AL')).toEqual([]);
  });

  it('finds the sections a topic is about and turns their HTML into text', () => {
    const s = (title: string): OpenStaxSection => ({ bookId: 'b', version: 'v', bookTitle: 'Physics', bookSlug: 'physics', pageId: title, slug: title, title });
    const sections = [s("Newton's Second Law of Motion"), s('Work, Power, and the Work–Energy Theorem'), s('Speed and Velocity')];
    expect(matchSections(sections, ["Newton's laws of motion"]).map((x) => x.title)).toEqual(["Newton's Second Law of Motion"]);
    expect(matchSections(sections, ['Photosynthesis'])).toEqual([]);
    const text = sectionText('<style>.a{}</style><h3>Learning Objectives</h3><ul><li>Describe <em>force</em></li><li>Use F = ma</li></ul><p>Force &amp; mass.</p><script>x()</script>');
    expect(text).toBe('== Learning Objectives ==\n- Describe force\n- Use F = ma\nForce & mass.');
  });
});

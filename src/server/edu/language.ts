import type { WordEntry } from '@/edu/types';

import { DAY, EduError, arr, link, list, obj, op, plain, qs, request } from './core';

/** Free Dictionary API (English definitions, phonetics, audio) and Datamuse (synonyms, antonyms, related words). No keys. */

export function shapeDictionary(raw: unknown): WordEntry | null {
  const entries = arr(raw).map(obj);
  const first = entries[0];
  if (!first || !plain(first.word)) return null;
  const phonetics = entries.flatMap((e) => arr(e.phonetics).map(obj));
  const meanings = entries
    .flatMap((e) => arr(e.meanings).map(obj))
    .map((m) => ({
      partOfSpeech: plain(m.partOfSpeech, 30),
      senses: arr(m.definitions)
        .map((d) => ({ definition: plain(obj(d).definition, 300), example: plain(obj(d).example, 200) }))
        .filter((s) => s.definition)
        .slice(0, 4),
      synonyms: list(m.synonyms, 8, 40),
      antonyms: list(m.antonyms, 8, 40),
    }))
    .filter((m) => m.senses.length)
    .slice(0, 6);
  if (!meanings.length) return null;
  return {
    word: plain(first.word, 60),
    phonetic: plain(first.phonetic ?? phonetics.find((p) => plain(p.text))?.text, 60),
    audio: phonetics.map((p) => link(p.audio, ['dictionaryapi.dev', 'wikimedia.org'])).find(Boolean) ?? null,
    meanings,
    licence: plain(obj(first.license).name, 40) || 'CC BY-SA 3.0',
    sourceUrl: link(arr(first.sourceUrls)[0], ['wiktionary.org']),
  };
}

export const dictionary = {
  define: op({
    ttl: 30 * DAY,
    params: (q) => ({ word: q.text('word', 60).toLowerCase() }),
    run: async ({ word }) => {
      if (!/^[\p{L}][\p{L}' -]*$/u.test(word)) throw new EduError('bad_request', 'Type one word, letters only.');
      const raw = await request(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, { provider: 'dictionary', emptyOn: [404] });
      const entry = raw ? shapeDictionary(raw) : null;
      if (!entry) throw new EduError('not_found', 'No definition was found for that word.');
      return entry;
    },
  }),
};

/** Datamuse relation codes. Its word data is English; French is not offered because Datamuse does not support it. */
const RELATIONS = { synonyms: 'rel_syn', antonyms: 'rel_ant', related: 'ml', rhymes: 'rel_rhy', spelling: 'sp' } as const;
type Relation = keyof typeof RELATIONS;

export const shapeWords = (raw: unknown): string[] => [...new Set(arr(raw).map((w) => plain(obj(w).word, 40)).filter(Boolean))].slice(0, 16);

export const datamuse = {
  words: op({
    ttl: 30 * DAY,
    params: (q) => ({ word: q.text('word', 60).toLowerCase(), rel: q.oneOf('rel', Object.keys(RELATIONS) as Relation[], 'synonyms') }),
    run: async ({ word, rel }) => shapeWords(await request(`https://api.datamuse.com/words?${qs({ [RELATIONS[rel]]: word, max: 16 })}`, { provider: 'datamuse' })),
  }),
  // "Did you mean": words spelled like what was typed, for when the dictionary finds nothing.
  suggest: op({
    ttl: 30 * DAY,
    params: (q) => ({ word: q.text('word', 60).toLowerCase() }),
    run: async ({ word }) => shapeWords(await request(`https://api.datamuse.com/sug?${qs({ s: word, max: 6 })}`, { provider: 'datamuse' })).filter((w) => w !== word),
  }),
};

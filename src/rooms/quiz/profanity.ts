/**
 * A plain word filter for Quiz Battles chat and custom questions, in English, French and Cameroonian Pidgin. It is a first
 * line only: the server also refuses contact details (src/server/community-safety.ts `localCheck`), chat is off during
 * games, it is rate limited, and any player can be reported and blocked. No imports: the app uses it to warn before
 * sending, and the server to refuse.
 */

// Stems: a word that starts with one of these is caught ("fucking", "connasse"). Kept short and unambiguous so normal
// study words are never caught (no "ass", which is in "class" and "assignment").
const STEMS = [
  'fuck', 'fuk', 'shit', 'bitch', 'bastard', 'cunt', 'pussy', 'whore', 'slut', 'nigg', 'faggot', 'wank', 'twat', 'asshole',
  'motherf', 'bullshit', 'dickhead',
  'putain', 'merde', 'connard', 'connasse', 'salope', 'encul', 'batard', 'pute', 'bordel', 'nique', 'niquer', 'fdp', 'tg', 'pd',
  'ntm', 'couill', 'chier', 'enfoir',
  'mbout', 'ashawo', 'mumu', 'tchiza',
];
// Whole words only: too short, or the start of study words ("Dickens", "retardation" in physics, "sex chromosomes" in
// biology are not caught).
const WORDS = ['dick', 'dicks', 'retard', 'retarded', 'conne', 'ass', 'arse', 'damn', 'crap', 'piss', 'porn', 'nude', 'nudes', 'kill yourself', 'kys'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

/** Lower case, no accents, leetspeak undone, letters repeated three times or more squeezed ("fuuuck"). */
export function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[013457@$!]/g, (c) => LEET[c] ?? c)
    .replace(/(\p{L})\1{2,}/gu, '$1$1');
}

/** True when the text holds a word from the list (also when spelled with dots or spaces between letters: "f.u.c.k"). */
export function hasProfanity(text: string): boolean {
  const clean = normalise(text);
  const words = clean.split(/[^\p{L}]+/u).filter(Boolean);
  // Single letters run together ("f u c k", "f.u.c.k") are read as one word too.
  const glued = clean.replace(/\b(\p{L})[^\p{L}]+(?=\p{L}\b)/gu, '$1');
  const all = new Set([...words, ...glued.split(/[^\p{L}]+/u).filter(Boolean)]);
  // A typed word is also read with doubled letters made single, so "fuuuck" and "fuuck" meet "fuck". The list itself is
  // never squeezed: "nigg" would become "nig" and catch "night" and "Nigeria".
  const single = (x: string) => x.replace(/(\p{L})\1+/gu, '$1');
  for (const w of all) {
    if (WORDS.includes(w)) return true;
    if (STEMS.some((s) => (s.length <= 3 ? w === s : w.startsWith(s) || single(w).startsWith(s)))) return true;
  }
  const spaced = ` ${words.join(' ')} `;
  return WORDS.some((w) => w.includes(' ') && spaced.includes(` ${w} `));
}

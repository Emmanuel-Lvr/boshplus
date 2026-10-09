import { plainMaths } from './maths-text';

/** Takes the formatting out of a reply so it reads aloud naturally (no asterisks, backticks or code). */
export function plainForSpeech(text: string): string {
  return plainMaths(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[#>_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3500);
}

/**
 * Cuts text into pieces of whole sentences, each at most `max` characters, so a long answer can be turned into speech
 * piece by piece (the first piece starts playing while the next ones are made). At most `limit` pieces are returned;
 * what does not fit is left out.
 */
export function splitForSpeech(text: string, max = 280, limit = 8): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)/g) ?? [];
  const pieces: string[] = [];
  let current = '';
  const push = () => {
    if (current.trim()) pieces.push(current.trim());
    current = '';
  };
  for (const raw of sentences) {
    let sentence = raw.trim();
    if (!sentence) continue;
    // A very long sentence is cut at a comma or a space.
    while (sentence.length > max) {
      let cut = sentence.lastIndexOf(', ', max);
      if (cut < max * 0.4) cut = sentence.lastIndexOf(' ', max);
      if (cut <= 0) cut = max;
      if (current) push();
      pieces.push(sentence.slice(0, cut + 1).trim());
      sentence = sentence.slice(cut + 1).trim();
    }
    if (current && current.length + 1 + sentence.length > max) push();
    current = current ? `${current} ${sentence}` : sentence;
  }
  push();
  return pieces.slice(0, limit);
}

/**
 * The pieces an answer is read in. The first is kept short because the voice cannot start until it is made; the rest
 * of the opening piece follows in mid-sized pieces, and the later pieces are longer since they are made while one plays.
 */
export function piecesForSpeech(text: string, opening = 110): string[] {
  const pieces = splitForSpeech(text, 520, 6);
  if (!pieces.length || pieces[0].length <= opening) return pieces;
  // `limit` is only a safety net here: the opening piece is at most 520 characters, so it never cuts anything off.
  const [first, ...remainder] = splitForSpeech(pieces[0], opening, 20);
  return [first, ...splitForSpeech(remainder.join(' '), 240, 6), ...pieces.slice(1)];
}

/** A short, stable key for a piece of text (used to remember its audio). */
export function speechKey(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const SPOKEN_LETTERS = ['A', 'B', 'C', 'D', 'E'];

/** What a quiz question sounds like read aloud: the question, then each option by its letter, each a sentence of its own. */
export function questionForSpeech(prompt: string, options: readonly string[]): string {
  const end = (text: string) => (/[.!?…]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);
  return [end(prompt), ...options.map((option, i) => end(`Option ${SPOKEN_LETTERS[i] ?? i + 1}: ${option}`))].join(' ');
}

/** The explanation shown after an answer, as plain text to read aloud (its bold and code segments are just words). */
export function explanationForSpeech(segments: readonly { text: string }[]): string {
  return segments.map((s) => s.text).join('').replace(/\s+/g, ' ').trim();
}

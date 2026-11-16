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

interface SpeakableLesson {
  title: string;
  blocks: readonly (
    | { type: 'text'; text: string }
    | { type: 'definition'; term: string; text: string }
    | { type: 'formula'; title: string; lines: string[] }
    | { type: 'example'; title: string; question: string; steps: string[]; answer: string }
    | { type: 'takeaway'; text: string }
    | { type: 'check'; prompt: string }
    | { type: 'heading'; text: string }
    | { type: 'list'; title: string; items: string[] }
    | { type: 'table'; title: string; columns: string[]; rows: string[][] }
    | { type: 'diagram'; title: string }
    | { type: 'figure'; caption: string }
    | { type: 'sources'; items: string[] }
  )[];
}

/**
 * A lesson as it should sound read aloud: the title, then every block in order, each as sentences of its own so the voice
 * pauses between them. The quick-check questions are left out (they are for answering on the screen, not for listening).
 */
export function lessonForSpeech(lesson: SpeakableLesson): string {
  const end = (text: string) => {
    const t = text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
    return !t ? '' : /[.!?…:]$/.test(t) ? t : `${t}.`;
  };
  const parts: string[] = [end(lesson.title)];
  for (const b of lesson.blocks) {
    if (b.type === 'text') parts.push(end(b.text));
    else if (b.type === 'definition') parts.push(end(`${b.term}: ${b.text}`));
    else if (b.type === 'formula') parts.push(end(b.title), ...b.lines.map(end));
    else if (b.type === 'example') parts.push(end(`Example. ${b.title}`), end(b.question), ...b.steps.map(end), end(`So the answer is ${b.answer}`));
    else if (b.type === 'takeaway') parts.push(end(`Key takeaway: ${b.text}`));
    else if (b.type === 'heading') parts.push(end(b.text));
    else if (b.type === 'list') parts.push(end(b.title), ...b.items.map(end));
    else if (b.type === 'table') parts.push(end(b.title), ...b.rows.map((r) => end(r.map((c, i) => `${b.columns[i] ?? ''} ${c}`.trim()).join(', '))));
    // Pictures, diagrams and the source list are for looking at; only a diagram's title is said, so the student knows it is there.
    else if (b.type === 'diagram') parts.push(end(`Diagram: ${b.title}`));
  }
  return parts.filter(Boolean).join(' ');
}

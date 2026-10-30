/**
 * Follow-up suggestions for Professor Ollie's answers. Ollie is asked to end each answer with a short block of three
 * things the student might want to say next, written for THIS answer (not "explain more simply" every time):
 *
 *   <followups>
 *   Why do we split the middle term?
 *   Try x² − 7x + 10 = 0 with me
 *   What if the constant were negative?
 *   </followups>
 *
 * `splitFollowUps` takes that block off the answer, so the student never sees the tags, and returns the suggestions
 * separately. A model that forgets the block, or writes it badly, just means the app shows its ordinary suggestions.
 */

export const FOLLOWUP_INSTRUCTION = `FOLLOW-UP SUGGESTIONS. After your answer, end with exactly this block and nothing after it:
<followups>
first suggestion
second suggestion
third suggestion
</followups>
The three suggestions are things the student might naturally say to you next. Write each as a message FROM the student TO you: a question or a short request in the first person, in the same language as your answer, each under 45 characters, with no quotes or numbering. Good examples: "Why do we let u = 3x² + 5?", "Can I get a hint for dy/du?", "Is my answer 12x(3x² + 5)³?", "What if the power were negative?". Make them specific to THIS answer: name the actual step, term, rule or number you just explained. Never write generic requests such as "explain more simply", "give me an example" or "quiz me on this". Never write commands that tell the student what to do or the next step of the working (not "Find the derivative of u", not "Multiply them together"). If you just asked the student a question or set them a problem, do not answer it for them: suggest asking for a hint, asking why a step works, or checking their own attempt. Do not mention this block in your answer.`;

/** Suggestions longer than this make an awkward button, so they are dropped. */
const MAX_LENGTH = 60;
const MAX_SUGGESTIONS = 3;

/** The generic requests the app already offers as a fallback; a model that falls back on them adds nothing. */
const GENERIC = /^(explain( that)?( this)?( again)?( more)? simpl|give me an? (other |another )?example|quiz me( on this)?\.?$|explique.{0,12}plus simple|donne.moi un exemple|interroge.moi)/i;

const OPEN_TAG = /<\s*follow[-_ ]?ups?\s*>/gi;
const CLOSE_TAG = /<\s*\/\s*follow[-_ ]?ups?\s*>/i;

/** "- Why x?" / "1. Why x?" / "“Why x?”" -> "Why x?" */
function cleanLine(line: string): string {
  return line
    .replace(/^[\s>*•\-–—]+/, '')
    .replace(/^\(?\d+[.)]\s*/, '')
    .replace(/^["“”'‘’`]+|["“”'‘’`]+$/g, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Turns the lines of the block into at most three clean, distinct, specific suggestions. */
export function cleanFollowUps(block: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of block.split('\n')) {
    const line = cleanLine(raw);
    if (line.length < 3 || line.length > MAX_LENGTH || GENERIC.test(line)) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
    if (out.length === MAX_SUGGESTIONS) break;
  }
  return out;
}

/** Removes the follow-up block from a model reply and returns it separately. Never leaves a tag in the reply. */
export function splitFollowUps(raw: string): { reply: string; followUps: string[] } {
  const matches = [...raw.matchAll(OPEN_TAG)];
  if (!matches.length) {
    // A stray closing tag with no opening one is removed as well.
    return { reply: raw.replace(new RegExp(CLOSE_TAG.source, 'gi'), '').trim(), followUps: [] };
  }
  const open = matches[matches.length - 1];
  const start = open.index ?? 0;
  const afterOpen = raw.slice(start + open[0].length);
  const close = afterOpen.match(CLOSE_TAG);
  // Without a closing tag (the reply was cut short) the rest of the text is taken as the block.
  const block = close ? afterOpen.slice(0, close.index) : afterOpen;
  let reply = raw.slice(0, start).trimEnd();

  // A block wrapped in a code fence leaves the fence behind: drop it when it has no partner.
  if (((reply.match(/```/g) ?? []).length & 1) === 1) reply = reply.replace(/\n?```[a-z]*\s*$/i, '').trimEnd();
  // The earlier tags, if the model wrote more than one block, are removed too.
  reply = reply.replace(OPEN_TAG, '').replace(new RegExp(CLOSE_TAG.source, 'gi'), '').trim();

  return { reply, followUps: cleanFollowUps(block.replace(/```[a-z]*/gi, '')) };
}

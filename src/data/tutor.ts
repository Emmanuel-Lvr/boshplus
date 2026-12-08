import { translate } from '@/i18n';
import type { Language } from '@/store/settings';
import { getSubject, pathInfo, studentSubjectNames, tutorHeaderLabel, type AcademicPath, type AcademicProfile } from '@/academic';

/** The header strip: the student's path and main subject, the current topic and the teaching mode. */
export function tutorContextFor(profile: AcademicProfile) {
  return { course: tutorHeaderLabel(profile), topic: TUTOR_DEMOS[profile.path].topic, mode: 'Socratic Mode' };
}

/** About as many characters as fit on the line under the name on a phone before it would be cut off. */
const SUBTITLE_FITS = 36;

/**
 * The line under Professor Ollie's name: the student's level and their subjects, written out ("GCE O/L · Chemistry,
 * Physics, Biology"). When that is too long for the line the level goes first, then subjects are left off the end with a
 * count ("Chemistry, Physics +1 more"), so a subject is never cut off mid-word. Just the level when none was picked.
 */
export function tutorSubtitle(profile: AcademicProfile, language: Language = 'en'): string {
  const { short } = pathInfo(profile.path);
  const names = profile.subjects.map((id) => getSubject(id)?.name).filter((n): n is string => !!n);
  if (!names.length) return short;

  const all = names.join(', ');
  if (`${short} · ${all}`.length <= SUBTITLE_FITS) return `${short} · ${all}`;
  if (all.length <= SUBTITLE_FITS) return all;

  // As many whole subject names as fit, then how many more there are.
  for (let shown = names.length - 1; shown >= 1; shown--) {
    const line = `${names.slice(0, shown).join(', ')} ${translate(language, 'tutor.moreSubjects', { n: names.length - shown })}`;
    if (line.length <= SUBTITLE_FITS || shown === 1) return line;
  }
  return names[0];
}

/** Suggested prompts, worded for the student's own path and first subject (and language) so Professor Ollie is asked path-appropriate questions. */
export function tutorChipsFor(profile: AcademicProfile, language: Language = 'en', focusSubject?: string, focusTopic?: string) {
  const info = pathInfo(profile.path);
  const subject = focusSubject ?? studentSubjectNames(profile)[0];
  const scope = subject ? `${info.short} ${subject}` : info.short;
  const fr = language === 'fr';
  // A topic only when it really belongs to what is asked about: one the student practised in the chosen subject, or,
  // with no subject chosen, the path's sample topic. A chosen subject without a known topic is asked about as a whole.
  const topic = focusTopic ? focusTopic.toLowerCase() : focusSubject ? null : TUTOR_DEMOS[profile.path].topic.toLowerCase();
  const explain = topic
    ? fr ? `Explique ${topic} pour ${scope}, étape par étape.` : `Explain ${topic} for ${scope}, step by step.`
    : fr ? `Choisis un thème important de ${scope} pour mon examen et explique-le étape par étape.` : `Pick an important ${scope} topic for my exam and explain it step by step.`;
  const quiz = topic
    ? fr ? `Interroge-moi avec 3 questions de ${scope} sur ${topic}, une à la fois.` : `Quiz me with 3 ${scope} questions on ${topic}, one at a time.`
    : fr ? `Interroge-moi avec 3 questions de ${scope}, une à la fois.` : `Quiz me with 3 ${scope} questions, one at a time.`;
  const past = topic
    ? fr ? `Donne-moi un sujet d'examen de ${scope} sur ${topic}.` : `Give me a ${scope} past exam question on ${topic}.`
    : fr ? `Donne-moi un sujet d'examen de ${scope}.` : `Give me a ${scope} past exam question.`;
  const revise = topic
    ? fr ? `Aide-moi à réviser ${topic} pour mon examen de ${info.short} : les points clés, puis un petit contrôle.` : `Help me revise ${topic} for my ${info.short} exam: the key points, then a quick check.`
    : fr ? `Aide-moi à réviser ${scope} pour mon examen : les points clés, puis un petit contrôle.` : `Help me revise ${scope} for my exam: the key points, then a quick check.`;
  return [
    { icon: 'lightbulb', color: '#183ce6', label: translate(language, 'tutor.chip.explain'), prompt: explain },
    { icon: 'quiz', color: '#5e25e1', label: translate(language, 'tutor.chip.quiz'), prompt: quiz },
    { icon: 'assignment', color: '#775a00', label: translate(language, 'tutor.chip.past'), prompt: past },
    { icon: 'event_repeat', color: '#2848ee', label: translate(language, 'tutor.chip.revise'), prompt: revise },
  ];
}


type Tone = 'plain' | 'comment' | 'keyword' | 'fn' | 'string';
export type CodeSeg = { text: string; tone?: Tone };

/** Inline emphasis inside an explanation paragraph. */
export type Run = { text: string; style?: 'primary' | 'tertiary' | 'underline' | 'error' };

export interface TutorDemo {
  topic: string;
  /** Short prompt shown on the Practice card. */
  sample: string;
  question: string;
  analogy: string;
  paragraphs: Run[][];
  code?: { file: string; lines: { indent: number; segments: CodeSeg[] }[]; text: string };
  takeaway: string;
}

/** The sample exchange on the tutor screen, one per academic path. */
const TUTOR_DEMOS: Record<AcademicPath, TutorDemo> = {
  GCE_OL: {
    topic: 'Quadratic equations',
    sample: '"Solve x² + 5x + 6 = 0"',
    question: 'How do I solve a quadratic equation by factorising? I always get stuck on the signs!',
    analogy: ' Number Detective',
    paragraphs: [
      [{ text: 'Think of ' }, { text: 'x² + 5x + 6 = 0', style: 'primary' }, { text: ' as a little puzzle: find two numbers that multiply to give 6 and add up to give 5.' }],
      [
        { text: 'Those numbers are ' },
        { text: '2 and 3', style: 'tertiary' },
        { text: ', so the equation becomes (x + 2)(x + 3) = 0. If two things multiply to give zero, one of them ' },
        { text: 'must', style: 'underline' },
        { text: ' be zero, so x = −2 or x = −3.' },
      ],
    ],
    takeaway: 'Multiply to give the last number, add to give the middle number, then set each bracket to zero.',
  },
  GCE_AL: {
    topic: 'Differentiation',
    sample: '"Differentiate x² sin x"',
    question: 'Explain the product rule for differentiation. How do I know when to use it?',
    analogy: ' Two Moving Parts',
    paragraphs: [
      [{ text: 'Picture a rectangle whose width ' }, { text: 'u', style: 'primary' }, { text: ' and height ' }, { text: 'v', style: 'primary' }, { text: ' both change as x changes. The area uv changes in two ways at once.' }],
      [
        { text: 'The width grows while the height stays put, ' },
        { text: 'plus', style: 'tertiary' },
        { text: ' the height grows while the width stays put: (uv)′ = u′v + uv′. Use it whenever two functions of x are ' },
        { text: 'multiplied', style: 'underline' },
        { text: ', for example y = x² sin x gives y′ = 2x sin x + x² cos x.' },
      ],
    ],
    takeaway: 'Product of two functions of x? Differentiate one at a time and add: u′v + uv′.',
  },
  HND: {
    topic: 'Database normalisation',
    sample: '"Explain 3NF with an example"',
    question: 'Explain database normalisation up to 3NF. I always mix up 2NF and 3NF!',
    analogy: ' Tidying the Spreadsheet',
    paragraphs: [
      [{ text: 'Imagine one big spreadsheet where a customer’s city is repeated on ' }, { text: 'every order row', style: 'primary' }, { text: '. Normalisation splits it so each fact is stored exactly once.' }],
      [
        { text: '2NF removes ' },
        { text: 'partial dependencies', style: 'tertiary' },
        { text: ' on part of a composite key. 3NF removes ' },
        { text: 'transitive dependencies', style: 'error' },
        { text: ': a non-key column (city) that depends on another non-key column (customer) must move to its own table.' },
      ],
    ],
    code: {
      file: ' sql · normalise.sql',
      lines: [
        { indent: 0, segments: [{ text: '-- city depends on customer_id, not on the order', tone: 'comment' }] },
        { indent: 0, segments: [{ text: 'CREATE TABLE ', tone: 'keyword' }, { text: 'customers', tone: 'fn' }, { text: ' (customer_id INT PRIMARY KEY, city VARCHAR(50));' }] },
        { indent: 0, segments: [{ text: 'CREATE TABLE ', tone: 'keyword' }, { text: 'orders', tone: 'fn' }, { text: ' (order_id INT PRIMARY KEY,' }] },
        { indent: 1, segments: [{ text: 'customer_id INT REFERENCES customers(customer_id));' }] },
      ],
      text: `-- city depends on customer_id, not on the order
CREATE TABLE customers (customer_id INT PRIMARY KEY, city VARCHAR(50));
CREATE TABLE orders (order_id INT PRIMARY KEY,
    customer_id INT REFERENCES customers(customer_id));`,
    },
    takeaway: 'Every non-key column should depend on the key, the whole key, and nothing but the key.',
  },
  BTS: {
    topic: 'Double-entry bookkeeping',
    sample: '"Record a cash purchase of equipment"',
    question: 'Why does every transaction have both a debit and a credit?',
    analogy: ' Two Sides of One Coin',
    paragraphs: [
      [{ text: 'Whenever value moves, it moves ' }, { text: 'from somewhere to somewhere', style: 'primary' }, { text: '. Double entry records both ends so the books always balance.' }],
      [
        { text: 'Buy a 100,000 FCFA machine with cash: ' },
        { text: 'Machinery', style: 'tertiary' },
        { text: ' goes up (debit 100,000) and ' },
        { text: 'Cash', style: 'tertiary' },
        { text: ' goes down (credit 100,000). Total debits equal total credits, so if the trial balance ' },
        { text: 'does not', style: 'underline' },
        { text: ' balance, there is an error to find.' },
      ],
    ],
    takeaway: 'Every entry has equal debits and credits, so the trial balance is your built-in error check.',
  },
};

/** The sample exchange for the student's path. */
export const tutorDemoFor = (path: AcademicPath): TutorDemo => TUTOR_DEMOS[path];

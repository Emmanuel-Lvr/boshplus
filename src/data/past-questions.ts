import type { SubjectKey } from '@/theme';

import type { QuizQuestion } from './quiz';

/**
 * Sample past-paper content. Each subject has one playable sample set; the older years
 * reuse it and are Premium-gated (the paywall opens instead). Real papers plug in here
 * once the backend exists.
 */

export type ExamId = 'gce-ol' | 'gce-al' | 'hnd';

export const exams: { id: ExamId; label: string; full: string }[] = [
  { id: 'gce-ol', label: 'GCE O/L', full: 'GCE Ordinary Level' },
  { id: 'gce-al', label: 'GCE A/L', full: 'GCE Advanced Level' },
  { id: 'hnd', label: 'HND', full: 'Higher National Diploma' },
];

export interface PaperSubject {
  id: string;
  exam: ExamId;
  name: string;
  /** Fixed subject colour token (same everywhere in the app). */
  key: SubjectKey;
  icon: string;
}

export const paperSubjects: PaperSubject[] = [
  { id: 'al-math', exam: 'gce-al', name: 'Mathematics', key: 'math', icon: 'functions' },
  { id: 'al-physics', exam: 'gce-al', name: 'Physics', key: 'physics', icon: 'wifi_tethering' },
  { id: 'al-cs', exam: 'gce-al', name: 'Computer Science', key: 'compsci', icon: 'terminal' },
  { id: 'ol-math', exam: 'gce-ol', name: 'Mathematics', key: 'math', icon: 'functions' },
  { id: 'ol-english', exam: 'gce-ol', name: 'English Language', key: 'english', icon: 'menu_book' },
  { id: 'hnd-cs', exam: 'hnd', name: 'Computer Science', key: 'compsci', icon: 'terminal' },
];

export interface PastPaper {
  id: string;
  subjectId: string;
  year: number;
  paper: number;
  title: string;
  durationMin: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  /** Free papers open directly; the rest need Premium. */
  free: boolean;
  questions: QuizQuestion[];
}

const q = (
  id: string,
  prompt: string,
  options: string[],
  correct: number,
  tip: string,
  explanation: string,
): QuizQuestion => ({ id, prompt, options, correct, tip, xp: 10, explanation: [{ text: explanation }] });

const SETS: Record<string, QuizQuestion[]> = {
  'al-math': [
    q('m1', 'Differentiate y = x³ ln x with respect to x.', ['3x² ln x + x²', '3x² ln x', 'x² + ln x', '3x² + 1/x'], 0, 'Product rule: (uv)′ = u′v + uv′.', 'With u = x³ and v = ln x, y′ = 3x² ln x + x³·(1/x) = 3x² ln x + x².'),
    q('m2', 'Evaluate ∫ 2x e^(x²) dx.', ['e^(x²) + C', '2e^(x²) + C', 'x² e^(x²) + C', 'e^(2x) + C'], 0, 'Let u = x². What is du?', 'Substituting u = x² gives du = 2x dx, so the integral becomes ∫ eᵘ du = eᵘ + C = e^(x²) + C.'),
    q('m3', 'Solve 2x² − 5x + 2 = 0.', ['x = 2 or x = ½', 'x = −2 or x = −½', 'x = 1 or x = 2', 'x = 5 or x = 2'], 0, 'Factorise: (2x − 1)(x − 2).', '2x² − 5x + 2 = (2x − 1)(x − 2), so x = ½ or x = 2.'),
    q('m4', 'Find the sum to infinity of the geometric series 8 + 4 + 2 + 1 + …', ['16', '15', '12', '8'], 0, 'S∞ = a / (1 − r).', 'Here a = 8 and r = ½, so S∞ = 8 / (1 − ½) = 16.'),
    q('m5', 'Given a = (1, 2, 3) and b = (2, −1, 4), find a · b.', ['12', '8', '−12', '10'], 0, 'Multiply matching components, then add.', 'a · b = (1)(2) + (2)(−1) + (3)(4) = 2 − 2 + 12 = 12.'),
  ],
  'al-physics': [
    q('p1', 'What is the SI unit of momentum?', ['kg m s⁻¹', 'N s⁻¹', 'kg m s⁻²', 'J s'], 0, 'Momentum = mass × velocity.', 'Momentum is mass (kg) times velocity (m s⁻¹), so its unit is kg m s⁻¹ (equivalent to N s).'),
    q('p2', 'A ball is launched at 20 m s⁻¹ at 30° above the horizontal. Taking g = 9.81 m s⁻², its maximum height is about…', ['5.1 m', '10.2 m', '20.4 m', '2.5 m'], 0, 'H = u² sin²θ / 2g.', 'H = (20² × sin²30°) / (2 × 9.81) = (400 × 0.25) / 19.62 ≈ 5.1 m.'),
    q('p3', 'Resistors of 4 Ω and 6 Ω are connected in parallel. The combined resistance is…', ['2.4 Ω', '10 Ω', '5 Ω', '1.2 Ω'], 0, 'Product over sum for two resistors.', 'R = (4 × 6) / (4 + 6) = 24 / 10 = 2.4 Ω.'),
    q('p4', 'A wave has frequency 50 Hz and wavelength 0.8 m. What is its speed?', ['40 m s⁻¹', '62.5 m s⁻¹', '0.016 m s⁻¹', '400 m s⁻¹'], 0, 'v = f λ.', 'v = fλ = 50 × 0.8 = 40 m s⁻¹.'),
    q('p5', 'Which of these is a vector quantity?', ['Displacement', 'Distance', 'Speed', 'Energy'], 0, 'A vector has both size and direction.', 'Displacement has magnitude and direction. Distance, speed and energy are scalars.'),
  ],
  'al-cs': [
    q('c1', 'What is the time complexity of binary search on a sorted array of n items?', ['O(log n)', 'O(n)', 'O(n log n)', 'O(1)'], 0, 'Each step halves the search space.', 'Binary search halves the remaining range each time, so it needs about log₂ n comparisons: O(log n).'),
    q('c2', 'Which data structure follows the Last-In, First-Out (LIFO) principle?', ['Stack', 'Queue', 'Linked list', 'Binary tree'], 0, 'Think of a pile of plates.', 'A stack adds and removes items at the same end, so the last item pushed is the first popped.'),
    q('c3', 'Which normal form removes transitive dependencies?', ['Third Normal Form (3NF)', 'First Normal Form (1NF)', 'Second Normal Form (2NF)', 'Boyce-Codd only'], 0, 'It builds on 2NF.', '3NF requires that non-key attributes depend only on the key, removing transitive dependencies.'),
    q('c4', 'In object-oriented programming, method overriding is an example of…', ['Polymorphism', 'Encapsulation', 'Abstraction only', 'Compilation'], 0, 'Same method name, behaviour chosen by the object.', 'A subclass supplies its own version of an inherited method; which one runs depends on the object, which is polymorphism.'),
    q('c5', 'What is the decimal value of the binary number 10110110?', ['182', '178', '190', '166'], 0, 'Add the place values: 128 + 32 + 16 + 4 + 2.', '10110110₂ = 128 + 32 + 16 + 4 + 2 = 182.'),
  ],
  'ol-math': [
    q('om1', 'Simplify 3(2x − 4) − 2(x − 5).', ['4x − 2', '4x − 22', '8x − 2', '4x + 2'], 0, 'Expand both brackets first.', '6x − 12 − 2x + 10 = 4x − 2.'),
    q('om2', 'Find the area of a circle of radius 7 cm. (Take π = 22/7.)', ['154 cm²', '44 cm²', '308 cm²', '49 cm²'], 0, 'Area = πr².', 'A = πr² = (22/7) × 7 × 7 = 154 cm².'),
    q('om3', 'What is 15% of 240?', ['36', '24', '32', '48'], 0, '10% is 24, and 5% is half of that.', '15% of 240 = 0.15 × 240 = 36.'),
    q('om4', 'Find the gradient of the line through (1, 2) and (3, 8).', ['3', '2', '6', '1/3'], 0, 'Change in y over change in x.', 'Gradient = (8 − 2) / (3 − 1) = 6 / 2 = 3.'),
    q('om5', 'Solve 3x + 5 = 20.', ['x = 5', 'x = 8', 'x = 15', 'x = 25/3'], 0, 'Subtract 5, then divide by 3.', '3x = 20 − 5 = 15, so x = 5.'),
  ],
  'ol-english': [
    q('oe1', 'Choose the correct sentence.', ['Neither of the boys is here.', 'Neither of the boys are here.', 'Neither of the boys were here.', 'Neither of the boys be here.'], 0, '"Neither" takes a singular verb.', '"Neither" means "not one of the two", so it takes the singular verb "is".'),
    q('oe2', 'Choose the word closest in meaning to "benevolent".', ['Kind', 'Strict', 'Careless', 'Proud'], 0, 'Think "well-meaning".', '"Benevolent" means kind and generous.'),
    q('oe3', 'Which figure of speech is used in "The wind whispered through the trees"?', ['Personification', 'Simile', 'Hyperbole', 'Alliteration'], 0, 'Can the wind really whisper?', 'Giving a human action (whispering) to the wind is personification.'),
    q('oe4', 'Which sentence is in the passive voice?', ['The letter was written by Ama.', 'Ama wrote the letter.', 'Ama is writing a letter.', 'Ama will write the letter.'], 0, 'Look for "was/is + past participle" and "by".', 'In the passive voice the subject receives the action: "The letter was written by Ama."'),
    q('oe5', 'Choose the word opposite in meaning to "scarce".', ['Abundant', 'Rare', 'Limited', 'Tiny'], 0, 'Scarce means hard to find.', 'The opposite of scarce (not plentiful) is abundant (plentiful).'),
  ],
  'hnd-cs': [
    q('h1', 'Which SQL clause filters groups after an aggregate function has been applied?', ['HAVING', 'WHERE', 'GROUP BY', 'ORDER BY'], 0, 'WHERE runs before grouping.', 'HAVING filters grouped results, for example HAVING COUNT(*) > 5. WHERE filters rows before grouping.'),
    q('h2', 'Which protocol translates domain names into IP addresses?', ['DNS', 'DHCP', 'FTP', 'SMTP'], 0, 'The internet’s phone book.', 'The Domain Name System (DNS) resolves names such as example.com to IP addresses.'),
    q('h3', 'Which software development model is iterative and centred on risk analysis?', ['Spiral model', 'Waterfall model', 'V-model', 'Big-bang model'], 0, 'Think of repeating loops of planning and risk.', 'The Spiral model repeats planning, risk analysis, engineering and evaluation in loops.'),
    q('h4', 'In database transactions, what does the "C" in ACID stand for?', ['Consistency', 'Concurrency', 'Compression', 'Caching'], 0, 'The database must stay valid after a transaction.', 'ACID = Atomicity, Consistency, Isolation, Durability. Consistency keeps the database in a valid state.'),
    q('h5', 'Which sorting algorithm divides the data around a pivot and has average time O(n log n)?', ['Quick sort', 'Bubble sort', 'Insertion sort', 'Selection sort'], 0, 'It partitions around one chosen element.', 'Quick sort partitions around a pivot and sorts each part recursively, averaging O(n log n).'),
  ],
};

const YEARS = [
  { year: 2024, free: true },
  { year: 2023, free: false },
  { year: 2022, free: false },
];

/** Shuffle answer order deterministically so the correct answer is not always "A". */
function shuffled(questions: QuizQuestion[], seed: number): QuizQuestion[] {
  return questions.map((qn, qi) => {
    const shift = (seed + qi) % qn.options.length;
    const order = qn.options.map((_, i) => (i + shift) % qn.options.length);
    return { ...qn, options: order.map((i) => qn.options[i]), correct: order.indexOf(qn.correct) };
  });
}

export const pastPapers: PastPaper[] = paperSubjects.flatMap((subject, si) =>
  YEARS.map(({ year, free }, yi) => ({
    id: `${subject.id}-${year}-p1`,
    subjectId: subject.id,
    year,
    paper: 1,
    title: 'Multiple Choice',
    durationMin: SETS[subject.id].length * 4,
    difficulty: (['Medium', 'Hard', 'Easy'] as const)[(si + yi) % 3],
    free,
    questions: shuffled(SETS[subject.id], si + yi),
  })),
);

export const getPaper = (id?: string) => pastPapers.find((p) => p.id === id);
export const getPaperSubject = (id: string) => paperSubjects.find((s) => s.id === id)!;
export const papersFor = (subjectId: string) => pastPapers.filter((p) => p.subjectId === subjectId).sort((a, b) => b.year - a.year);

import type { CodeLine } from '@/components/ui/CodeBlock';

export const lesson = {
  id: 'oop-inheritance',
  number: 7,
  total: 12,
  percent: 58,
  subjectLabel: 'Computer Science · OOP',
  title: 'Understanding Inheritance',
  minutes: 4,
  xp: 50,
  intro: [
    'Imagine you are designing a virtual garage. Instead of defining common behaviors like accelerating and steering separately for trucks, sports cars, and buses, you build a master blueprint once.',
  ],
  definitionPrefix: 'In Object-Oriented Programming, ',
  definitionTerm: 'Inheritance',
  definitionSuffix: ' is the mechanism where a new class inherits traits and behaviors from an existing superclass.',
  takeawayPrefix: 'Inheritance allows a child class to reuse properties and methods of an existing parent class, avoiding redundant code (',
  takeawayEmphasis: "DRY: Don't Repeat Yourself",
  takeawaySuffix: ' principle).',
  diagram: {
    parent: { name: 'Vehicle', members: ['brand', 'honk()'] },
    child: { name: 'Car', members: ['wheels', 'doors'], own: 'startEngine()', inherits: 'Inherits: brand, honk() automatically' },
  },
  check: {
    prompt: 'Which keyword calls and passes parent attributes in modern Python subclasses?',
    options: [
      { letter: 'A', code: 'this()', correct: false },
      { letter: 'B', code: 'super()', correct: true },
    ],
    correctFeedback: 'Correct! super() accesses parent methods seamlessly.',
    wrongFeedback: 'Not quite! In Python, super() delegates calls to the parent.',
  },
  tutorBlurb:
    'Confused about multiple inheritance or polymorphism? Tap below to ask your Socratic tutor for a quick car-mechanic analogy.',
};

export const lessonCode: CodeLine[] = [
  { segments: [{ text: '# 1. Define Parent Class', tone: 'comment' }] },
  { segments: [{ text: 'class ', tone: 'keyword' }, { text: 'Vehicle', tone: 'class' }, { text: ':' }] },
  { indent: 1, segments: [{ text: 'def ', tone: 'keyword' }, { text: '__init__', tone: 'fn' }, { text: '(self, brand):' }] },
  { indent: 2, segments: [{ text: 'self.brand = brand' }] },
  { segments: [] },
  { segments: [{ text: '# 2. Child Class inherits from Vehicle', tone: 'comment' }] },
  { segments: [{ text: 'class ', tone: 'keyword' }, { text: 'Car', tone: 'class' }, { text: '(' }, { text: 'Vehicle', tone: 'parent' }, { text: '):' }] },
  { indent: 1, segments: [{ text: 'def ', tone: 'keyword' }, { text: '__init__', tone: 'fn' }, { text: '(self, brand, model):' }] },
  {
    indent: 2,
    segments: [
      { text: 'super', tone: 'builtin' },
      { text: '().', tone: 'fn' },
      { text: '__init__', tone: 'fn' },
      { text: '(brand)', tone: 'fn' },
    ],
  },
  { indent: 2, segments: [{ text: 'self.model = model' }] },
];

/** Plain-text version used by the Copy button. */
export const lessonCodeText = `# 1. Define Parent Class
class Vehicle:
    def __init__(self, brand):
        self.brand = brand

# 2. Child Class inherits from Vehicle
class Car(Vehicle):
    def __init__(self, brand, model):
        super().__init__(brand)
        self.model = model
`;

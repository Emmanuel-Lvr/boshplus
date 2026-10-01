export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  /** Index into `options`. */
  correct: number;
  /** Plain string segments; `code` segments render in monospace, `bold` segments in bold. */
  explanation: { text: string; style?: 'bold' | 'code' }[];
  xp: number;
  /** Short nudge shown in Professor Ollie's box and by the Hint button. */
  tip?: string;
}

export const quizSession = {
  title: 'Active Quiz Session',
  subjectLabel: 'COMPUTER SCIENCE · OOP · GCE ADVANCED LEVEL',
  /** The Stitch frame shows question 7 of 20; the mock session starts there. */
  startNumber: 7,
  total: 20,
  streak: 12,
  runningXp: 140,
  timer: '04:12',
  pace: { accuracy: 85, projected: '17/20', targetXp: 340 },
  tutor: { quote: '"Data integrity is key! Think about access modifiers."', speed: '1.8s' },
};

export const quizQuestions: QuizQuestion[] = [
  {
    id: 'encapsulation',
    prompt: 'What is the primary purpose of encapsulation in object-oriented programming?',
    options: [
      'Allowing a class to inherit methods from multiple parents simultaneously.',
      'Bundling data and methods into a single unit and restricting direct access to internal state.',
      'Compiling source code directly into machine instructions for faster execution.',
      'Converting relational database tables into object instances automatically.',
    ],
    correct: 1,
    xp: 10,
    tip: 'Data integrity is key! Think about access modifiers.',
    explanation: [
      { text: 'Encapsulation', style: 'bold' },
      {
        text: ' hides the internal representation of an object from the outside, protecting data integrity using getters, setters, and restricted visibility (e.g. ',
      },
      { text: 'private', style: 'code' },
      { text: ' / ' },
      { text: 'protected', style: 'code' },
      { text: ').' },
    ],
  },
  {
    id: 'inheritance',
    prompt: 'Which keyword is used in Java to create a subclass that inherits from a parent class?',
    options: ['implements', 'extends', 'inherits', 'super'],
    correct: 1,
    xp: 10,
    tip: 'Which word links a child class to its parent?',
    explanation: [
      { text: 'extends', style: 'code' },
      { text: ' declares that a class is a subclass of another, so it inherits the parent’s fields and methods.' },
    ],
  },
  {
    id: 'polymorphism',
    prompt: 'Polymorphism allows objects of different classes to…',
    options: [
      'Share the same memory address.',
      'Respond to the same method call in their own way.',
      'Be stored only in arrays.',
      'Skip constructor execution.',
    ],
    correct: 1,
    xp: 10,
    tip: 'Same call, different behaviour. That is the clue.',
    explanation: [
      { text: 'Polymorphism', style: 'bold' },
      { text: ' lets one interface (a method name) have many implementations, chosen by the object’s actual type at run time.' },
    ],
  },
];

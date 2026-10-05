import { questions } from './author';
import type { Course, Lesson, Unit } from './types';

/**
 * GCE Advanced Level Mathematics (Pure). PLACEHOLDER CONTENT: written to prove the content format
 * end to end. A subject expert should review every lesson and question against the syllabus
 * before this reaches students.
 */

const L11 = 'maths-al-1-1';
const L12 = 'maths-al-1-2';
const L13 = 'maths-al-1-3';
const L21 = 'maths-al-2-1';
const L22 = 'maths-al-2-2';
const L23 = 'maths-al-2-3';
const L31 = 'maths-al-3-1';
const L32 = 'maths-al-3-2';
const L33 = 'maths-al-3-3';
const L41 = 'maths-al-4-1';
const L42 = 'maths-al-4-2';
const L43 = 'maths-al-4-3';

/* ------------------------------------------------------------------ Unit 1: Algebra */

const indices: Lesson = {
  id: L11,
  title: 'Indices and Surds',
  minutes: 6,
  xp: 40,
  blocks: [
    { type: 'text', text: 'An **index** (or power) says how many times a number is multiplied by itself. Algebra with indices follows a few laws. Learn them once and they work for every base.' },
    {
      type: 'formula',
      title: 'Laws of indices',
      lines: ['aᵐ × aⁿ = aᵐ⁺ⁿ', 'aᵐ ÷ aⁿ = aᵐ⁻ⁿ', '(aᵐ)ⁿ = aᵐⁿ', 'a⁰ = 1', 'a⁻ⁿ = 1 / aⁿ', 'a^(1/2) = √a      a^(m/n) = (ⁿ√a)ᵐ'],
    },
    {
      type: 'example',
      title: 'Worked example',
      question: 'Simplify (2x³)² × x⁻⁴',
      steps: ['Square each factor: (2x³)² = 4x⁶', 'Multiply by x⁻⁴: 4x⁶ × x⁻⁴', 'Add the powers: 6 + (−4) = 2'],
      answer: '4x²',
    },
    { type: 'definition', term: 'Surd', text: 'A **surd** is a root that cannot be written exactly as a whole number or fraction, such as √2 or √7. Keep surds exact instead of rounding them.' },
    { type: 'formula', title: 'Rules for surds', lines: ['√a × √b = √(ab)', '√a ÷ √b = √(a/b)', '(√a)² = a'] },
    {
      type: 'example',
      title: 'Worked example',
      question: 'Simplify √50 + √8',
      steps: ['Pull out square numbers: √50 = √(25 × 2) = 5√2', '√8 = √(4 × 2) = 2√2', 'Add the like surds: 5√2 + 2√2'],
      answer: '7√2',
    },
    {
      type: 'example',
      title: 'Rationalising the denominator',
      question: 'Write 6 / √3 with a whole-number denominator',
      steps: ['Multiply top and bottom by √3', '(6 × √3) / (√3 × √3) = 6√3 / 3'],
      answer: '2√3',
    },
    { type: 'takeaway', text: 'To simplify a surd, look for the **largest square number** that divides it. To rationalise, multiply top and bottom by the surd in the denominator.' },
    {
      type: 'check',
      prompt: 'What is 8^(2/3)?',
      options: ['2', '4', '16', '32'],
      correct: 1,
      right: 'Correct! Cube root first (8^(1/3) = 2), then square: 2² = 4.',
      wrong: 'Take the cube root first (8^(1/3) = 2), then square the result: 2² = 4.',
    },
  ],
  questions: questions(L11, [
    ['Simplify x⁵ × x³', ['x⁸', 'x¹⁵', 'x²', '2x⁸'], 0, 'When multiplying powers of the same base, add the indices: 5 + 3 = 8, so x⁸.', 'Same base, so add the powers.'],
    ['Simplify (3a²)³', ['9a⁵', '27a⁶', '27a⁵', '9a⁶'], 1, 'Cube both the 3 and the a²: 3³ = 27 and (a²)³ = a⁶.', 'The bracket power applies to the number too.'],
    ['What is the value of 2⁻³?', ['−8', '−6', '1/8', '1/6'], 2, 'A negative power means a reciprocal: 2⁻³ = 1/2³ = 1/8.', 'Negative power: flip it.'],
    ['Evaluate 25^(3/2)', ['75', '125', '15', '37.5'], 1, 'Root first: √25 = 5. Then cube: 5³ = 125.', 'The denominator of the fraction is the root.'],
    ['Simplify √72', ['4√3', '9√2', '8√2', '6√2'], 3, '72 = 36 × 2, so √72 = √36 × √2 = 6√2.', 'Which square number goes into 72?'],
    ['Rationalise the denominator of 10 / √5', ['5√2', '2√5', '10√5', '√5 / 2'], 1, 'Multiply top and bottom by √5: 10√5 / 5 = 2√5.', 'Multiply by √5 over √5.'],
  ]),
};

const quadratics: Lesson = {
  id: L12,
  title: 'Quadratic Equations',
  minutes: 7,
  xp: 50,
  blocks: [
    { type: 'text', text: 'A **quadratic equation** has the form ax² + bx + c = 0 with a ≠ 0. It can have two, one or no real solutions. You can solve it by factorising, completing the square, or using the quadratic formula.' },
    {
      type: 'example',
      title: 'Factorising',
      question: 'Solve x² − 5x + 6 = 0',
      steps: ['Find two numbers that multiply to +6 and add to −5: −2 and −3', 'So (x − 2)(x − 3) = 0', 'Either x − 2 = 0 or x − 3 = 0'],
      answer: 'x = 2 or x = 3',
    },
    { type: 'formula', title: 'The quadratic formula', lines: ['x = (−b ± √(b² − 4ac)) / 2a'] },
    { type: 'definition', term: 'Discriminant', text: 'The **discriminant** is b² − 4ac. Its sign tells you how many real roots the equation has, without solving it.' },
    { type: 'formula', title: 'What the discriminant tells you', lines: ['b² − 4ac > 0  →  two different real roots', 'b² − 4ac = 0  →  one repeated root', 'b² − 4ac < 0  →  no real roots'] },
    {
      type: 'example',
      title: 'Using the formula',
      question: 'Solve 2x² + 3x − 5 = 0',
      steps: ['a = 2, b = 3, c = −5', 'b² − 4ac = 9 + 40 = 49, and √49 = 7', 'x = (−3 ± 7) / 4', 'x = 4/4 = 1  or  x = −10/4 = −2.5'],
      answer: 'x = 1 or x = −2.5',
    },
    {
      type: 'example',
      title: 'Completing the square',
      question: 'Write x² + 6x + 1 in the form (x + p)² + q',
      steps: ['Halve the coefficient of x: p = 3', '(x + 3)² = x² + 6x + 9', 'That is 8 too big, so subtract 8'],
      answer: '(x + 3)² − 8',
    },
    { type: 'takeaway', text: 'Check the **discriminant first** when a question asks how many roots there are. You do not need to solve the equation.' },
    {
      type: 'check',
      prompt: 'How many real roots does x² + 4x + 5 = 0 have?',
      options: ['Two', 'One', 'None', 'Three'],
      correct: 2,
      right: 'Correct! b² − 4ac = 16 − 20 = −4, which is negative.',
      wrong: 'Work out b² − 4ac = 16 − 20 = −4. A negative discriminant means no real roots.',
    },
  ],
  questions: questions(L12, [
    ['Solve x² − 7x + 12 = 0', ['x = −3 or x = −4', 'x = 3 or x = 4', 'x = 2 or x = 6', 'x = 1 or x = 12'], 1, '(x − 3)(x − 4) = 0 because 3 × 4 = 12 and 3 + 4 = 7.', 'Two numbers: product 12, sum 7.'],
    ['What is the discriminant of 3x² − 2x + 1?', ['8', '16', '−8', '−16'], 2, 'b² − 4ac = (−2)² − 4(3)(1) = 4 − 12 = −8.', 'Use b² − 4ac.'],
    ['Solve x² − 4x − 5 = 0', ['x = 5 or x = −1', 'x = −5 or x = 1', 'x = 4 or x = −5', 'x = 1 or x = 5'], 0, '(x − 5)(x + 1) = 0 because −5 × 1 = −5 and −5 + 1 = −4.', 'Product −5, sum −4.'],
    ['Complete the square: x² − 8x + 3 =', ['(x − 4)² + 13', '(x − 8)² + 3', '(x − 4)² − 13', '(x + 4)² − 13'], 2, '(x − 4)² = x² − 8x + 16, which is 13 too big, so x² − 8x + 3 = (x − 4)² − 13.', 'Halve −8 to get the number in the bracket.'],
    ['For what positive value of k does x² + kx + 9 = 0 have one repeated root?', ['3', '6', '9', '18'], 1, 'Repeated root means k² − 36 = 0, so k = 6 (positive).', 'Set the discriminant equal to zero.'],
    ['x² + 2x + k = 0 has no real roots when', ['k < 1', 'k > 4', 'k < 4', 'k > 1'], 3, 'No real roots needs 4 − 4k < 0, which gives k > 1.', 'Discriminant must be negative.'],
  ]),
};

const factorTheorem: Lesson = {
  id: L13,
  title: 'The Remainder and Factor Theorems',
  minutes: 7,
  xp: 50,
  blocks: [
    { type: 'text', text: 'A **polynomial** such as f(x) = x³ − 2x² − 5x + 6 is a sum of powers of x. Dividing by a linear factor (x − a) leaves a remainder. These two theorems find it without long division.' },
    {
      type: 'formula',
      title: 'The theorems',
      lines: ['Remainder Theorem: dividing f(x) by (x − a) leaves remainder f(a)', 'Factor Theorem: (x − a) is a factor of f(x) exactly when f(a) = 0', 'For a divisor (px − q), use f(q/p)'],
    },
    {
      type: 'example',
      title: 'Finding a remainder',
      question: 'Find the remainder when f(x) = x³ + 2x² − 3x + 4 is divided by (x − 2)',
      steps: ['The remainder is f(2)', 'f(2) = 8 + 8 − 6 + 4 = 14'],
      answer: 'Remainder 14',
    },
    {
      type: 'example',
      title: 'Using the Factor Theorem',
      question: 'Show (x − 1) is a factor of f(x) = x³ − 2x² − 5x + 6, then factorise fully',
      steps: ['f(1) = 1 − 2 − 5 + 6 = 0, so (x − 1) is a factor', 'Divide: f(x) = (x − 1)(x² − x − 6)', 'Factorise the quadratic: x² − x − 6 = (x − 3)(x + 2)'],
      answer: '(x − 1)(x − 3)(x + 2)',
    },
    { type: 'takeaway', text: 'Try small whole numbers such as ±1, ±2, ±3 until f(a) = 0. When it does, you have found a factor.' },
    {
      type: 'check',
      prompt: 'Which of these is a factor of x³ − 7x + 6?',
      options: ['(x + 1)', '(x − 1)', '(x − 6)', '(x + 2)'],
      correct: 1,
      right: 'Correct! f(1) = 1 − 7 + 6 = 0.',
      wrong: 'Test each value in the Factor Theorem. Only f(1) = 1 − 7 + 6 = 0, so (x − 1) is the factor.',
    },
  ],
  questions: questions(L13, [
    ['Find the remainder when f(x) = x² + 3x − 4 is divided by (x − 1)', ['0', '−4', '1', '4'], 0, 'f(1) = 1 + 3 − 4 = 0, so the remainder is 0. That means (x − 1) is a factor.', 'Work out f(1).'],
    ['Find the remainder when f(x) = 2x³ − x + 5 is divided by (x + 1)', ['6', '4', '−4', '2'], 1, 'Divisor x + 1 means a = −1. f(−1) = −2 + 1 + 5 = 4.', 'x + 1 = x − (−1)'],
    ['Which is a factor of x³ − 4x² + x + 6?', ['(x − 1)', '(x + 2)', '(x + 3)', '(x − 3)'], 3, 'f(3) = 27 − 36 + 3 + 6 = 0, so (x − 3) is a factor. The other options give non-zero values.', 'Test f(1), f(−2), f(−3), f(3).'],
    ['(x − 2) is a factor of x³ + kx − 10. Find k.', ['−1', '0', '1', '2'], 2, 'f(2) = 8 + 2k − 10 = 0, so 2k = 2 and k = 1.', 'Set f(2) = 0.'],
    ['Find the remainder when 3x³ − 2x² + 1 is divided by (x − 2)', ['17', '25', '9', '15'], 0, 'f(2) = 24 − 8 + 1 = 17.', 'Substitute x = 2.'],
    ['Fully factorise x³ − 6x² + 11x − 6, given that (x − 1) is a factor', ['(x − 1)(x + 2)(x + 3)', '(x + 1)(x − 2)(x − 3)', '(x − 1)(x − 2)(x − 3)', '(x − 1)(x − 1)(x − 6)'], 2, 'Dividing gives (x − 1)(x² − 5x + 6) = (x − 1)(x − 2)(x − 3). Check: the roots 1, 2, 3 add to 6.', 'Divide by (x − 1) first, then factorise the quadratic.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 2: Trigonometry */

const radians: Lesson = {
  id: L21,
  title: 'Radians, Arcs and Sectors',
  minutes: 6,
  xp: 50,
  blocks: [
    { type: 'text', text: 'One **radian** is the angle at the centre of a circle when the arc is the same length as the radius. A full turn is 2π radians, so 180° = π radians.' },
    { type: 'formula', title: 'Converting', lines: ['degrees → radians: multiply by π/180', 'radians → degrees: multiply by 180/π', '30° = π/6     45° = π/4     60° = π/3     90° = π/2'] },
    { type: 'formula', title: 'Arcs and sectors (θ in radians)', lines: ['Arc length: s = rθ', 'Sector area: A = ½r²θ'] },
    {
      type: 'example',
      title: 'Worked example',
      question: 'A sector has radius 6 cm and angle 0.5 radians. Find its arc length and area.',
      steps: ['Arc length: s = rθ = 6 × 0.5 = 3 cm', 'Area: A = ½r²θ = ½ × 36 × 0.5 = 9 cm²'],
      answer: 'Arc 3 cm, area 9 cm²',
    },
    {
      type: 'example',
      title: 'Converting an angle',
      question: 'Write 150° in radians',
      steps: ['Multiply by π/180', '150 × π/180 = 5π/6'],
      answer: '5π/6 radians',
    },
    { type: 'takeaway', text: 'The formulae s = rθ and A = ½r²θ **only work when θ is in radians**. Check your calculator mode.' },
    {
      type: 'check',
      prompt: 'Convert 2π/3 radians to degrees.',
      options: ['60°', '90°', '120°', '240°'],
      correct: 2,
      right: 'Correct! 2π/3 × 180/π = 120°.',
      wrong: 'Multiply by 180/π: (2π/3) × (180/π) = 120°.',
    },
  ],
  questions: questions(L21, [
    ['Convert 45° to radians', ['π/2', 'π/4', 'π/3', 'π/6'], 1, '45 × π/180 = π/4.', 'Multiply by π/180.'],
    ['Convert 5π/6 radians to degrees', ['120°', '135°', '150°', '165°'], 2, '(5π/6) × (180/π) = 150°.', 'Multiply by 180/π.'],
    ['Find the arc length of a sector with radius 8 cm and angle 0.75 radians', ['6 cm', '8.75 cm', '10.7 cm', '12 cm'], 0, 's = rθ = 8 × 0.75 = 6 cm.', 'Use s = rθ.'],
    ['Find the area of a sector with radius 10 cm and angle π/5 radians', ['5π cm²', '10π cm²', '20π cm²', '50π cm²'], 1, 'A = ½r²θ = ½ × 100 × π/5 = 10π cm².', 'Use A = ½r²θ.'],
    ['A sector of radius 4 cm has area 24 cm². Find the angle in radians.', ['1.5', '6', '12', '3'], 3, '24 = ½ × 16 × θ = 8θ, so θ = 3.', 'Put the numbers into A = ½r²θ.'],
    ['How many radians are in 360°?', ['π', '3π/2', '2π', '4π'], 2, 'A full turn is 2π radians.', 'Half a turn is π.'],
  ]),
};

const identities: Lesson = {
  id: L22,
  title: 'Trigonometric Identities',
  minutes: 6,
  xp: 50,
  blocks: [
    { type: 'text', text: 'An **identity** is true for every value of the angle. Two identities do most of the work in A-Level trigonometry.' },
    { type: 'formula', title: 'The key identities', lines: ['tan θ ≡ sin θ / cos θ', 'sin²θ + cos²θ ≡ 1', 'so sin²θ ≡ 1 − cos²θ and cos²θ ≡ 1 − sin²θ'] },
    {
      type: 'example',
      title: 'Proving an identity',
      question: 'Show that (1 − cos²θ) / sin θ ≡ sin θ',
      steps: ['Use sin²θ ≡ 1 − cos²θ on the top', 'The left side becomes sin²θ / sin θ', 'Cancel one sin θ'],
      answer: 'sin θ, which matches the right side',
    },
    {
      type: 'example',
      title: 'Finding exact values',
      question: 'sin θ = 3/5 and θ is acute. Find cos θ and tan θ.',
      steps: ['cos²θ = 1 − sin²θ = 1 − 9/25 = 16/25', 'θ is acute so cos θ is positive: cos θ = 4/5', 'tan θ = sin θ / cos θ = (3/5) / (4/5) = 3/4'],
      answer: 'cos θ = 4/5, tan θ = 3/4',
    },
    { type: 'takeaway', text: 'To prove an identity, **work on one side only** and use the two key identities until it matches the other side.' },
    {
      type: 'check',
      prompt: 'Simplify 1 − sin²θ',
      options: ['cos θ', 'cos²θ', 'sin²θ', '−sin²θ'],
      correct: 1,
      right: 'Correct! Rearranging sin²θ + cos²θ ≡ 1 gives cos²θ.',
      wrong: 'Rearrange sin²θ + cos²θ ≡ 1 to get 1 − sin²θ ≡ cos²θ.',
    },
  ],
  questions: questions(L22, [
    ['sin²θ + cos²θ is equal to', ['sin 2θ', '0', 'tan θ', '1'], 3, 'This is the basic Pythagorean identity: it is always 1.', 'The Pythagorean identity.'],
    ['tan θ is equal to', ['cos θ / sin θ', 'sin θ / cos θ', 'sin θ × cos θ', '1 / sin θ'], 1, 'tan θ ≡ sin θ / cos θ.', 'Opposite over adjacent, written with sin and cos.'],
    ['Simplify 1 − cos²θ', ['sin²θ', 'cos²θ', 'tan²θ', '−sin²θ'], 0, 'From sin²θ + cos²θ ≡ 1, we get 1 − cos²θ ≡ sin²θ.', 'Rearrange the Pythagorean identity.'],
    ['sin θ = 5/13 and θ is acute. Find cos θ.', ['5/12', '13/12', '12/13', '8/13'], 2, 'cos²θ = 1 − 25/169 = 144/169, so cos θ = 12/13.', 'Use cos²θ = 1 − sin²θ.'],
    ['cos θ = 3/5 and θ is acute. Find tan θ.', ['3/4', '5/4', '4/5', '4/3'], 3, 'sin²θ = 1 − 9/25 = 16/25, so sin θ = 4/5. Then tan θ = (4/5) / (3/5) = 4/3.', 'Find sin θ first.'],
    ['Simplify sin θ / tan θ', ['tan θ', 'sin²θ', 'cos θ', '1'], 2, 'sin θ ÷ (sin θ / cos θ) = sin θ × cos θ / sin θ = cos θ.', 'Replace tan θ with sin θ / cos θ.'],
  ]),
};

const trigEquations: Lesson = {
  id: L23,
  title: 'Solving Trigonometric Equations',
  minutes: 8,
  xp: 60,
  blocks: [
    { type: 'text', text: 'To solve an equation such as sin θ = k, find the **principal value** with your calculator. Then use the symmetry of the graph to find the other solutions in the given range.' },
    {
      type: 'formula',
      title: 'Finding the other solutions (degrees)',
      lines: ['sin θ = k:  θ and 180° − θ', 'cos θ = k:  θ and 360° − θ', 'tan θ = k:  θ and θ + 180°', 'Then add or subtract 360° to stay in range'],
    },
    {
      type: 'example',
      title: 'Worked example',
      question: 'Solve sin θ = 0.5 for 0° ≤ θ ≤ 360°',
      steps: ['Principal value: sin⁻¹(0.5) = 30°', 'Second solution: 180° − 30° = 150°'],
      answer: 'θ = 30° or 150°',
    },
    {
      type: 'example',
      title: 'Cosine',
      question: 'Solve cos θ = −0.5 for 0° ≤ θ ≤ 360°',
      steps: ['Principal value: cos⁻¹(−0.5) = 120°', 'Second solution: 360° − 120° = 240°'],
      answer: 'θ = 120° or 240°',
    },
    {
      type: 'example',
      title: 'A quadratic in sin θ',
      question: 'Solve 2sin²θ + sin θ − 1 = 0 for 0° ≤ θ ≤ 360°',
      steps: ['Let s = sin θ: 2s² + s − 1 = (2s − 1)(s + 1) = 0', 's = 1/2 or s = −1', 'sin θ = 1/2 gives 30° and 150°', 'sin θ = −1 gives 270°'],
      answer: 'θ = 30°, 150° or 270°',
    },
    { type: 'takeaway', text: 'Always check how many solutions the **range** allows. A sine or cosine equation usually has two in 0° to 360°.' },
    {
      type: 'check',
      prompt: 'How many solutions does sin θ = 0.3 have for 0° ≤ θ ≤ 360°?',
      options: ['1', '2', '3', '4'],
      correct: 1,
      right: 'Correct! One in the first quadrant and one in the second.',
      wrong: 'Sine is positive in the first and second quadrants, so there are two solutions.',
    },
  ],
  questions: questions(L23, [
    ['Solve sin θ = √3/2 for 0° ≤ θ ≤ 180°', ['30° and 150°', '60° only', '45° and 135°', '60° and 120°'], 3, 'sin⁻¹(√3/2) = 60°, and the second solution is 180° − 60° = 120°.', 'Use θ and 180° − θ.'],
    ['Solve cos θ = 0.5 for 0° ≤ θ ≤ 360°', ['30° and 330°', '60° and 120°', '60° and 300°', '120° and 240°'], 2, 'cos⁻¹(0.5) = 60°, and the second solution is 360° − 60° = 300°.', 'Use θ and 360° − θ.'],
    ['Solve tan θ = −1 for 0° ≤ θ ≤ 360°', ['45° and 225°', '135° and 315°', '45° and 315°', '135° and 225°'], 1, 'The calculator gives −45°. Add 180° and 360° to get 135° and 315°.', 'Tan repeats every 180°.'],
    ['Solve sin θ = −0.5 for 0° ≤ θ ≤ 360°', ['210° and 330°', '30° and 330°', '150° and 210°', '240° and 300°'], 0, 'Sine is negative in the third and fourth quadrants: 180° + 30° = 210° and 360° − 30° = 330°.', 'Ignore the sign first: sin⁻¹(0.5) = 30°.'],
    ['Solve cos θ = 0 for 0° ≤ θ ≤ 360°', ['90° only', '90° and 270°', '0° and 180°', '180° and 360°'], 1, 'cos θ = 0 at 90° and again at 270°.', 'Think about the cosine graph crossing the axis.'],
    ['Solve 2sin²θ − sin θ = 0 for 0° ≤ θ ≤ 180°', ['30° and 150° only', '0° and 180° only', '0°, 60°, 120°, 180°', '0°, 30°, 150°, 180°'], 3, 'Factorise: sin θ(2sin θ − 1) = 0. So sin θ = 0 (0°, 180°) or sin θ = 1/2 (30°, 150°).', 'Factorise first, do not divide by sin θ.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 3: Differentiation */

const powers: Lesson = {
  id: L31,
  title: 'Differentiating Powers of x',
  minutes: 6,
  xp: 50,
  blocks: [
    { type: 'text', text: 'The **derivative** dy/dx gives the gradient of a curve at any point. It is the rate at which y changes as x changes.' },
    {
      type: 'formula',
      title: 'The rules',
      lines: ['y = xⁿ  →  dy/dx = nxⁿ⁻¹', 'y = axⁿ  →  dy/dx = anxⁿ⁻¹', 'y = a (a constant)  →  dy/dx = 0', 'Differentiate each term separately'],
    },
    {
      type: 'example',
      title: 'Worked example',
      question: 'Differentiate y = 4x³ − 5x² + 2x − 7',
      steps: ['4x³ → 12x²', '−5x² → −10x', '2x → 2', '−7 → 0'],
      answer: 'dy/dx = 12x² − 10x + 2',
    },
    {
      type: 'example',
      title: 'Roots and fractions',
      question: 'Differentiate y = √x + 3/x²',
      steps: ['Rewrite as powers: y = x^(1/2) + 3x⁻²', 'x^(1/2) → ½x^(−1/2)', '3x⁻² → −6x⁻³'],
      answer: 'dy/dx = 1/(2√x) − 6/x³',
    },
    {
      type: 'example',
      title: 'Gradient at a point',
      question: 'Find the gradient of y = x² − 3x at x = 4',
      steps: ['dy/dx = 2x − 3', 'Substitute x = 4: 2(4) − 3 = 5'],
      answer: 'Gradient 5',
    },
    { type: 'takeaway', text: 'Before differentiating, **rewrite roots and fractions as powers of x**: √x = x^(1/2) and 1/xⁿ = x⁻ⁿ.' },
    {
      type: 'check',
      prompt: 'Differentiate y = 5x²',
      options: ['5x', '10x', '10x²', '2.5x'],
      correct: 1,
      right: 'Correct! Multiply by the power (2), then reduce the power by one: 10x.',
      wrong: 'Multiply the coefficient by the power (5 × 2 = 10), then reduce the power by 1: 10x.',
    },
  ],
  questions: questions(L31, [
    ['Differentiate y = x⁴', ['x³', '4x³', '4x⁴', '3x⁴'], 1, 'Bring the power down and reduce it by one: 4x³.', 'Multiply by the power, then subtract 1 from it.'],
    ['Differentiate y = 3x² + 6x − 1', ['6x + 6', '3x + 6', '6x − 1', '6x² + 6'], 0, '3x² → 6x, 6x → 6, and −1 → 0.', 'Differentiate each term.'],
    ['Differentiate y = 7', ['7', '1', '0', '7x'], 2, 'The derivative of a constant is 0.', 'A constant has no gradient.'],
    ['Differentiate y = 2x³ − x', ['6x² − x', '6x² − 1', '2x² − 1', '6x³ − 1'], 1, '2x³ → 6x² and −x → −1.', 'x has power 1.'],
    ['Differentiate y = 1/x²', ['2/x³', '−2/x', '−1/x³', '−2/x³'], 3, 'Write y = x⁻². Then dy/dx = −2x⁻³ = −2/x³.', 'Rewrite as x to a negative power.'],
    ['Find the gradient of y = x³ − 2x at x = 2', ['4', '6', '10', '12'], 2, 'dy/dx = 3x² − 2. At x = 2: 3(4) − 2 = 10.', 'Differentiate, then substitute.'],
  ]),
};

const tangents: Lesson = {
  id: L32,
  title: 'Tangents and Normals',
  minutes: 7,
  xp: 55,
  blocks: [
    { type: 'text', text: 'At a point on a curve, the **tangent** is the straight line that touches the curve with the same gradient. The **normal** is the line perpendicular to the tangent at that point.' },
    {
      type: 'formula',
      title: 'Key facts',
      lines: ['Gradient of tangent: m = dy/dx at the point', 'Gradient of normal: −1/m', 'Line through (x₁, y₁): y − y₁ = m(x − x₁)'],
    },
    {
      type: 'example',
      title: 'Equation of a tangent',
      question: 'Find the tangent to y = x² − 4x + 5 at x = 3',
      steps: ['y = 9 − 12 + 5 = 2, so the point is (3, 2)', 'dy/dx = 2x − 4 = 2 at x = 3', 'y − 2 = 2(x − 3)'],
      answer: 'y = 2x − 4',
    },
    {
      type: 'example',
      title: 'Equation of a normal',
      question: 'Find the normal to the same curve at the same point',
      steps: ['Tangent gradient is 2, so normal gradient is −1/2', 'y − 2 = −½(x − 3)', 'Multiply by 2: 2y − 4 = −x + 3'],
      answer: 'x + 2y = 7',
    },
    { type: 'takeaway', text: 'You need **a point and a gradient**. Find the point from the curve, and the gradient from dy/dx.' },
    {
      type: 'check',
      prompt: 'The tangent to a curve has gradient 4. What is the gradient of the normal?',
      options: ['4', '−4', '1/4', '−1/4'],
      correct: 3,
      right: 'Correct! Flip it and change the sign: −1/4.',
      wrong: 'Perpendicular gradients multiply to −1, so the normal gradient is −1/4.',
    },
  ],
  questions: questions(L32, [
    ['Find the gradient of the tangent to y = x² at x = 3', ['3', '6', '9', '2'], 1, 'dy/dx = 2x. At x = 3 the gradient is 6.', 'Differentiate first.'],
    ['The tangent to a curve has gradient 5. What is the gradient of the normal?', ['−5', '5', '1/5', '−1/5'], 3, 'The normal gradient is −1/5, since 5 × (−1/5) = −1.', 'Negative reciprocal.'],
    ['Find the tangent to y = 2x² at the point (1, 2)', ['y = 2x', 'y = 4x + 2', 'y = 4x − 2', 'y = x + 1'], 2, 'dy/dx = 4x = 4 at x = 1. Then y − 2 = 4(x − 1), so y = 4x − 2.', 'Gradient first, then y − y₁ = m(x − x₁).'],
    ['Find the normal to y = x² at the point (2, 4)', ['4x + y = 12', 'x + 4y = 18', 'x − 4y = −14', 'y = 4x − 4'], 1, 'The tangent gradient is 4, so the normal gradient is −1/4: y − 4 = −¼(x − 2), which gives x + 4y = 18.', 'Use the negative reciprocal.'],
    ['At which value of x is the gradient of y = x² − 6x zero?', ['x = −3', 'x = 6', 'x = 0', 'x = 3'], 3, 'dy/dx = 2x − 6 = 0, so x = 3.', 'Set dy/dx = 0.'],
    ['Find the tangent to y = x³ at x = 1', ['y = 3x − 3', 'y = 3x − 2', 'y = 3x + 2', 'y = x'], 1, 'The point is (1, 1) and dy/dx = 3x² = 3. So y − 1 = 3(x − 1), giving y = 3x − 2.', 'Work out the point on the curve first.'],
  ]),
};

const stationary: Lesson = {
  id: L33,
  title: 'Stationary Points',
  minutes: 8,
  xp: 60,
  blocks: [
    { type: 'text', text: 'A **stationary point** is where the gradient is zero: dy/dx = 0. It is a maximum, a minimum or a point of inflection.' },
    {
      type: 'formula',
      title: 'Finding and classifying',
      lines: ['Solve dy/dx = 0 to find x', 'd²y/dx² > 0  →  minimum', 'd²y/dx² < 0  →  maximum', 'd²y/dx² = 0  →  test further'],
    },
    {
      type: 'example',
      title: 'Worked example',
      question: 'Find and classify the stationary points of y = x³ − 3x² − 9x + 5',
      steps: [
        'dy/dx = 3x² − 6x − 9 = 3(x − 3)(x + 1) = 0, so x = 3 or x = −1',
        'd²y/dx² = 6x − 6',
        'At x = 3: 12 > 0, a minimum, with y = −22',
        'At x = −1: −12 < 0, a maximum, with y = 10',
      ],
      answer: 'Minimum at (3, −22), maximum at (−1, 10)',
    },
    {
      type: 'example',
      title: 'A maximum in context',
      question: 'Two numbers add up to 20. Find the largest possible product.',
      steps: ['Let the numbers be x and 20 − x, so P = 20x − x²', 'dP/dx = 20 − 2x = 0, so x = 10', 'd²P/dx² = −2 < 0, so this is a maximum', 'P = 10 × 10'],
      answer: 'Maximum product 100',
    },
    { type: 'takeaway', text: 'Set **dy/dx = 0** to find where, then use the **second derivative** to decide what kind of point it is.' },
    {
      type: 'check',
      prompt: 'At a stationary point d²y/dx² = −4. What kind of point is it?',
      options: ['Minimum', 'Maximum', 'Point of inflection', 'Cannot tell'],
      correct: 1,
      right: 'Correct! A negative second derivative means a maximum.',
      wrong: 'A negative second derivative means the curve bends downwards: a maximum.',
    },
  ],
  questions: questions(L33, [
    ['Find the x-coordinate of the stationary point of y = x² − 6x + 5', ['x = −3', 'x = 3', 'x = 6', 'x = 5'], 1, 'dy/dx = 2x − 6 = 0, so x = 3.', 'Set dy/dx = 0.'],
    ['What is the stationary point of y = x² − 4x?', ['A maximum', 'A point of inflection', 'A minimum', 'There is none'], 2, 'dy/dx = 2x − 4 = 0 at x = 2. d²y/dx² = 2 > 0, so it is a minimum.', 'Use the second derivative.'],
    ['y = 12x − x² has a maximum at x =', ['x = 12', 'x = 2', 'x = 3', 'x = 6'], 3, 'dy/dx = 12 − 2x = 0, so x = 6. The second derivative is −2, a maximum.', 'Set dy/dx = 0.'],
    ['Find the x-coordinates of the stationary points of y = x³ − 12x', ['x = ±2', 'x = ±4', 'x = ±3', 'x = 0 only'], 0, 'dy/dx = 3x² − 12 = 0, so x² = 4 and x = ±2.', 'Solve 3x² = 12.'],
    ['For y = 2x³ − 3x², the stationary point at x = 1 is a', ['maximum', 'minimum', 'point of inflection', 'neither'], 1, 'd²y/dx² = 12x − 6, which is 6 > 0 at x = 1: a minimum.', 'Work out d²y/dx² at x = 1.'],
    ['Find the maximum value of y = 4x − x²', ['4', '2', '8', '16'], 0, 'dy/dx = 4 − 2x = 0 gives x = 2. Then y = 8 − 4 = 4.', 'Find x, then substitute back into y.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 4: Integration */

const integrate: Lesson = {
  id: L41,
  title: 'Integrating Powers of x',
  minutes: 6,
  xp: 50,
  blocks: [
    { type: 'text', text: '**Integration** reverses differentiation. It finds a function whose derivative is the one you were given.' },
    {
      type: 'formula',
      title: 'The rules',
      lines: ['∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + c    (n ≠ −1)', '∫ a dx = ax + c', 'Integrate each term separately'],
    },
    { type: 'definition', term: 'Constant of integration', text: 'The **+ c** is needed because many functions share the same derivative, differing only by a constant.' },
    {
      type: 'example',
      title: 'Worked example',
      question: 'Find ∫ (6x² − 4x + 3) dx',
      steps: ['6x² → 6x³/3 = 2x³', '−4x → −4x²/2 = −2x²', '3 → 3x'],
      answer: '2x³ − 2x² + 3x + c',
    },
    {
      type: 'example',
      title: 'Roots',
      question: 'Find ∫ √x dx',
      steps: ['Write √x = x^(1/2)', 'Add 1 to the power: 3/2', 'Divide by 3/2, which is the same as multiplying by 2/3'],
      answer: '(2/3)x^(3/2) + c',
    },
    { type: 'takeaway', text: '**Add one to the power, then divide by the new power.** Never forget + c on an indefinite integral.' },
    {
      type: 'check',
      prompt: 'Find ∫ 4x³ dx',
      options: ['12x² + c', 'x⁴ + c', '4x⁴ + c', 'x⁴/4 + c'],
      correct: 1,
      right: 'Correct! 4x⁴/4 = x⁴.',
      wrong: 'Add one to the power (x⁴) and divide by 4: 4x⁴/4 = x⁴, plus c.',
    },
  ],
  questions: questions(L41, [
    ['Find ∫ x² dx', ['2x + c', 'x³/3 + c', 'x³ + c', '3x³ + c'], 1, 'Add one to the power and divide by it: x³/3 + c.', 'Power up by one, then divide.'],
    ['Find ∫ 6x dx', ['6x² + c', '6 + c', '3x² + c', '3x + c'], 2, '6x²/2 = 3x², plus c.', 'x has power 1.'],
    ['Find ∫ (3x² + 2) dx', ['6x + c', 'x³ + 2 + c', '3x³ + 2x + c', 'x³ + 2x + c'], 3, '3x² → x³ and 2 → 2x, plus c.', 'Do not forget to integrate the constant.'],
    ['Find ∫ 1/x² dx', ['1/x + c', '−2/x³ + c', '−1/x + c', 'x⁻¹ + c'], 2, 'Write it as x⁻². Then x⁻¹ / (−1) = −x⁻¹ = −1/x, plus c.', 'Rewrite as x to a negative power.'],
    ['Find ∫ x^(1/2) dx', ['(2/3)x^(3/2) + c', '½x^(−1/2) + c', '(3/2)x^(3/2) + c', 'x^(3/2) + c'], 0, 'Add 1 to get the power 3/2, then divide by 3/2: (2/3)x^(3/2) + c.', 'Dividing by 3/2 is multiplying by 2/3.'],
    ['Find ∫ 8x³ dx', ['8x⁴ + c', '4x⁴ + c', '24x² + c', '2x⁴ + c'], 3, '8x⁴ / 4 = 2x⁴, plus c.', 'Divide by the new power, 4.'],
  ]),
};

const definite: Lesson = {
  id: L42,
  title: 'Definite Integrals and Area',
  minutes: 8,
  xp: 60,
  blocks: [
    { type: 'text', text: 'A **definite integral** has limits. It gives a number: the area between the curve and the x-axis from x = a to x = b, when the curve is above the axis.' },
    {
      type: 'formula',
      title: 'Evaluating',
      lines: ['Find F(x), the integral of f(x)', 'Then ∫ f(x) dx from a to b = F(b) − F(a)', 'No + c is needed: it cancels'],
    },
    {
      type: 'example',
      title: 'Worked example',
      question: 'Evaluate ∫ 2x dx from x = 1 to x = 3',
      steps: ['F(x) = x²', 'F(3) − F(1) = 9 − 1'],
      answer: '8',
    },
    {
      type: 'example',
      title: 'Area under a curve',
      question: 'Find the area between y = x² + 1, the x-axis, x = 0 and x = 3',
      steps: ['F(x) = x³/3 + x', 'F(3) = 9 + 3 = 12', 'F(0) = 0'],
      answer: '12 square units',
    },
    {
      type: 'example',
      title: 'Below the axis',
      question: 'Find the area between y = x² − 4, the x-axis, x = 0 and x = 2',
      steps: ['F(x) = x³/3 − 4x', 'F(2) − F(0) = 8/3 − 8 = −16/3', 'The curve is below the axis, so the integral is negative. Area is the positive value.'],
      answer: '16/3 square units',
    },
    { type: 'takeaway', text: 'Area is never negative. If the curve is **below the x-axis**, the integral is negative, so take the positive value.' },
    {
      type: 'check',
      prompt: 'Evaluate ∫ 3x² dx from x = 0 to x = 2',
      options: ['4', '6', '8', '12'],
      correct: 2,
      right: 'Correct! [x³] from 0 to 2 = 8 − 0 = 8.',
      wrong: 'The integral of 3x² is x³. Then F(2) − F(0) = 8 − 0 = 8.',
    },
  ],
  questions: questions(L42, [
    ['Evaluate ∫ 2x dx from x = 0 to x = 4', ['8', '16', '4', '32'], 1, 'F(x) = x². F(4) − F(0) = 16.', 'The integral of 2x is x².'],
    ['Evaluate ∫ 3x² dx from x = 1 to x = 2', ['8', '3', '7', '9'], 2, 'F(x) = x³. F(2) − F(1) = 8 − 1 = 7.', 'The integral of 3x² is x³.'],
    ['Find the area under y = x between x = 0 and x = 6', ['18', '36', '12', '6'], 0, 'F(x) = x²/2. F(6) − F(0) = 18.', 'Integrate x to get x²/2.'],
    ['Evaluate ∫ (x + 1) dx from x = 0 to x = 3', ['4.5', '7.5', '6', '12'], 1, 'F(x) = x²/2 + x. F(3) = 4.5 + 3 = 7.5 and F(0) = 0.', 'Integrate each term.'],
    ['Evaluate ∫ √x dx from x = 1 to x = 4', ['7', '3', '2/3', '14/3'], 3, 'F(x) = (2/3)x^(3/2). F(4) = (2/3)(8) = 16/3 and F(1) = 2/3. The difference is 14/3.', 'x^(3/2) at 4 is 8.'],
    ['Find the area between y = 4 − x², the x-axis and the lines x = 0 and x = 2', ['8', '4', '16/3', '8/3'], 2, 'F(x) = 4x − x³/3. F(2) = 8 − 8/3 = 16/3 and F(0) = 0.', 'Integrate, then substitute 2 and 0.'],
  ]),
};

const constant: Lesson = {
  id: L43,
  title: 'Finding the Constant of Integration',
  minutes: 6,
  xp: 55,
  blocks: [
    { type: 'text', text: 'If you are told one point on the curve, you can find the value of **c** and so identify the exact function.' },
    {
      type: 'example',
      title: 'Worked example',
      question: 'A curve has dy/dx = 6x² − 2 and passes through (1, 5). Find y.',
      steps: ['Integrate: y = 2x³ − 2x + c', 'Substitute x = 1, y = 5: 5 = 2 − 2 + c', 'So c = 5'],
      answer: 'y = 2x³ − 2x + 5',
    },
    {
      type: 'example',
      title: 'Another curve',
      question: 'dy/dx = 4x − 3 and the curve passes through (2, 1). Find y.',
      steps: ['Integrate: y = 2x² − 3x + c', 'Substitute: 1 = 8 − 6 + c', 'So c = −1'],
      answer: 'y = 2x² − 3x − 1',
    },
    {
      type: 'example',
      title: 'In context',
      question: 'A particle has velocity v = 3t² m/s and is at the start (s = 0) when t = 0. Find its distance when t = 2.',
      steps: ['Integrate: s = t³ + c', 'When t = 0, s = 0, so c = 0', 'When t = 2: s = 2³'],
      answer: 's = t³, so 8 m',
    },
    { type: 'takeaway', text: 'Integrate first, then **substitute the known point** into your answer to solve for c.' },
    {
      type: 'check',
      prompt: 'dy/dx = 2x and the curve passes through (0, 3). What is y?',
      options: ['x²', 'x² + 3', 'x² − 3', '2 + 3x'],
      correct: 1,
      right: 'Correct! y = x² + c and 3 = 0 + c, so c = 3.',
      wrong: 'Integrate to get y = x² + c. Put in x = 0, y = 3 to find c = 3.',
    },
  ],
  questions: questions(L43, [
    ['dy/dx = 2x + 1 and the curve passes through (0, 4). Find y.', ['x² + x + 4', 'x² + x', 'x² + 4', '2x² + x + 4'], 0, 'y = x² + x + c. At (0, 4): 4 = c.', 'Integrate, then use the point.'],
    ['dy/dx = 3x² and the curve passes through (2, 10). Find c in y = x³ + c.', ['−2', '10', '2', '18'], 2, '10 = 2³ + c = 8 + c, so c = 2.', 'Substitute x = 2 and y = 10.'],
    ['dy/dx = 4x − 1 and the curve passes through (1, 3). Find y.', ['2x² − x + 3', '4x² − x + 2', '2x² − x + 2', '2x² − x − 2'], 2, 'y = 2x² − x + c. At (1, 3): 3 = 2 − 1 + c, so c = 2.', 'Integrate, then find c.'],
    ['A particle has velocity v = 6t m/s and s = 0 at t = 0. Find s at t = 3.', ['18 m', '27 m', '9 m', '54 m'], 1, 's = 3t² + c with c = 0. At t = 3: 3 × 9 = 27 m.', 'Integrate v to get s.'],
    ['dy/dx = x² and the curve passes through the origin. Find y.', ['x³/3 + 1', 'x³', 'x³/3', '2x'], 2, 'y = x³/3 + c. At (0, 0), c = 0.', 'The origin is (0, 0).'],
    ['f′(x) = 8x − 2 and f(1) = 7. Find f(x).', ['4x² − 2x + 7', '8x² − 2x + 5', '4x² − 2x − 5', '4x² − 2x + 5'], 3, 'f(x) = 4x² − 2x + c. f(1) = 4 − 2 + c = 7, so c = 5.', 'Use f(1) = 7 to find c.'],
  ]),
};

/* ------------------------------------------------------------------ Course */

const units: Unit[] = [
  { id: 'maths-al-1', title: 'Algebra and Functions', short: 'Algebra', blurb: 'Indices, surds, quadratics and polynomials', lessons: [indices, quadratics, factorTheorem] },
  { id: 'maths-al-2', title: 'Trigonometry', short: 'Trigonometry', blurb: 'Radians, identities and equations', lessons: [radians, identities, trigEquations] },
  { id: 'maths-al-3', title: 'Differentiation', short: 'Calculus I', blurb: 'Gradients, tangents and stationary points', lessons: [powers, tangents, stationary] },
  { id: 'maths-al-4', title: 'Integration', short: 'Calculus II', blurb: 'Antiderivatives, area and constants', lessons: [integrate, definite, constant] },
];

export const mathsAL: Course = {
  id: 'maths-al',
  academicPath: 'GCE_AL',
  subjectId: 'al-math',
  subject: 'Mathematics',
  level: 'GCE Advanced Level',
  levelTag: 'GCE A-Level',
  icon: 'functions',
  theme: { accent: '#3D5AFE', edge: '#2741D9', light: '#8FA0FF', ink: '#183CE6' },
  units,
};

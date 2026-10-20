import { questions } from './author';
import type { Course, Lesson, Unit } from './types';

/**
 * GCE Ordinary Level Mathematics (570): core topics in number, algebra, geometry, trigonometry and statistics. Written from the usual
 * O Level scheme of work, not from a supplied syllabus file: a subject teacher should review every lesson and question against the
 * Board's syllabus before it reaches students.
 */

const M11 = 'maths-ol-1-1';
const M12 = 'maths-ol-1-2';
const M21 = 'maths-ol-2-1';
const M22 = 'maths-ol-2-2';
const M31 = 'maths-ol-3-1';
const M32 = 'maths-ol-3-2';

/* ------------------------------------------------------------------ Unit 1: Number */

const fractions: Lesson = {
  id: M11,
  title: 'Fractions, Decimals and Percentages',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'Fractions, decimals and percentages are three ways to write the same amount. For example ½ = 0.5 = 50%. Being able to move between them makes many problems easy.' },
    { type: 'formula', title: 'Changing between them', lines: ['Fraction → decimal: divide the top by the bottom (3/4 = 3 ÷ 4 = 0.75)', 'Decimal → percentage: multiply by 100 (0.75 = 75%)', 'Percentage → fraction: write over 100 and simplify (75% = 75/100 = 3/4)'] },
    { type: 'formula', title: 'Working with fractions', lines: ['Add or subtract: use a common denominator, a/c + b/c = (a + b)/c', 'Multiply: top × top, bottom × bottom', 'Divide: flip the second fraction and multiply', 'Simplify by dividing top and bottom by the same number'] },
    { type: 'example', title: 'Fractions', question: 'Work out 2/3 + 1/4.', steps: ['Common denominator of 3 and 4 is 12', '2/3 = 8/12 and 1/4 = 3/12', '8/12 + 3/12 = 11/12'], answer: '11/12' },
    { type: 'formula', title: 'Percentages', lines: ['Percentage of an amount: (percent ÷ 100) × amount', 'Percentage change = (change ÷ original) × 100', 'Increase by p%: multiply by (1 + p/100); decrease: multiply by (1 − p/100)', 'Profit % = (profit ÷ cost price) × 100'] },
    { type: 'example', title: 'Percentage increase', question: 'A shirt costs 8 000 FCFA and the price rises by 15%. What is the new price?', steps: ['15% of 8 000 = 0.15 × 8 000 = 1 200', 'New price = 8 000 + 1 200 = 9 200', 'Or multiply once: 8 000 × 1.15 = 9 200'], answer: '9 200 FCFA' },
    { type: 'takeaway', text: 'A percentage change is always found **against the original amount**, not the new one.' },
    { type: 'check', prompt: 'What is 0.35 as a percentage?', options: ['3.5%', '35%', '0.35%', '350%'], correct: 1, right: 'Correct! 0.35 × 100 = 35%.', wrong: 'Multiply the decimal by 100: 0.35 × 100 = 35%.' },
  ],
  questions: questions(M11, [
    ['What is 3/5 as a percentage?', ['35%', '53%', '60%', '30%'], 2, '3 ÷ 5 = 0.6, which is 60%.', 'Divide, then × 100.'],
    ['Work out 1/2 + 1/3.', ['2/5', '5/6', '1/6', '3/5'], 1, '3/6 + 2/6 = 5/6.', 'Common denominator 6.'],
    ['Find 20% of 450.', ['45', '90', '120', '900'], 1, '0.2 × 450 = 90.', 'A fifth.'],
    ['A price of 5 000 FCFA is reduced by 10%. The new price is:', ['4 000', '4 500', '4 900', '5 500'], 1, '5 000 × 0.9 = 4 500.', 'Multiply by 0.9.'],
    ['Work out 3/4 ÷ 1/2.', ['3/8', '3/2', '2/3', '1/4'], 1, '3/4 × 2/1 = 6/4 = 3/2.', 'Flip and multiply.'],
    ['A trader buys for 2 000 FCFA and sells for 2 500 FCFA. The profit percentage is:', ['20%', '25%', '50%', '500%'], 1, 'Profit 500 ÷ cost 2 000 = 0.25 = 25%.', 'Divide by the cost price.'],
  ]),
};

const ratio: Lesson = {
  id: M12,
  title: 'Ratio, Proportion and Standard Form',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'A **ratio** compares quantities of the same kind, for example 2 : 3. **Proportion** says that two ratios are equal, or that quantities change together at a steady rate.' },
    { type: 'formula', title: 'Ratio', lines: ['Simplify by dividing both parts by the same number (12 : 18 = 2 : 3)', 'Share in a ratio a : b: total parts = a + b, one part = amount ÷ (a + b)', 'Scale: 1 : 50 000 means 1 cm on the map is 50 000 cm in real life'] },
    { type: 'example', title: 'Sharing in a ratio', question: 'Share 60 000 FCFA between Ama and Bo in the ratio 2 : 3.', steps: ['Total parts = 2 + 3 = 5', 'One part = 60 000 ÷ 5 = 12 000', 'Ama = 2 × 12 000 = 24 000; Bo = 3 × 12 000 = 36 000'], answer: 'Ama 24 000, Bo 36 000 FCFA' },
    { type: 'formula', title: 'Direct and inverse proportion', lines: ['Direct: if one doubles, so does the other (y = kx)', 'Inverse: if one doubles, the other halves (y = k/x)', 'Unitary method: find the value of one unit first'] },
    { type: 'example', title: 'Inverse proportion', question: '4 workers build a wall in 6 days. How long would 8 workers take?', steps: ['More workers means fewer days: inverse proportion', 'Total work = 4 × 6 = 24 worker-days', '24 ÷ 8 = 3 days'], answer: '3 days' },
    { type: 'formula', title: 'Standard form', lines: ['A × 10ⁿ with 1 ≤ A < 10', '4 500 000 = 4.5 × 10⁶', '0.00032 = 3.2 × 10⁻⁴', 'Multiply: multiply the numbers and add the powers'] },
    { type: 'takeaway', text: 'In a ratio problem, always **add the parts first** to find the number of equal shares.' },
    { type: 'check', prompt: 'What is 3 200 in standard form?', options: ['32 × 10²', '3.2 × 10³', '0.32 × 10⁴', '3.2 × 10²'], correct: 1, right: 'Correct! 3.2 × 1 000 = 3 200.', wrong: 'Move the decimal point so that the number is between 1 and 10: 3.2 × 10³.' },
  ],
  questions: questions(M12, [
    ['Simplify the ratio 15 : 25.', ['3 : 5', '5 : 3', '1 : 2', '15 : 5'], 0, 'Divide both parts by 5.', 'Common factor.'],
    ['Share 90 in the ratio 4 : 5. The larger share is:', ['40', '45', '50', '60'], 2, '90 ÷ 9 = 10; 5 × 10 = 50.', 'Add 4 and 5.'],
    ['5 books cost 3 500 FCFA. What do 8 books cost?', ['4 800', '5 600', '5 800', '6 000'], 1, 'One book = 700; 8 × 700 = 5 600.', 'Unitary method.'],
    ['Write 0.0075 in standard form.', ['7.5 × 10⁻³', '7.5 × 10³', '75 × 10⁻⁴', '0.75 × 10⁻²'], 0, 'Move the point 3 places right: 7.5 × 10⁻³.', 'Small number, negative power.'],
    ['On a map with scale 1 : 20 000, 3 cm represents how many metres?', ['60', '600', '6 000', '60 000'], 1, '3 × 20 000 = 60 000 cm = 600 m.', 'Convert cm to m.'],
    ['6 pumps empty a tank in 10 hours. How many hours do 15 pumps take?', ['4', '6', '25', '9'], 0, 'Work = 60 pump-hours; 60 ÷ 15 = 4.', 'Inverse proportion.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 2: Algebra */

const equations: Lesson = {
  id: M21,
  title: 'Equations and Simultaneous Equations',
  minutes: 8,
  xp: 40,
  blocks: [
    { type: 'text', text: 'An **equation** says two expressions are equal. To solve it, do the same thing to both sides until the unknown stands alone.' },
    { type: 'formula', title: 'Solving linear equations', lines: ['Expand brackets first: 3(x + 2) = 3x + 6', 'Collect the x terms on one side and numbers on the other', 'Add or subtract the same amount on both sides', 'Multiply or divide both sides by the same non-zero number', 'Check by putting your answer back in the equation'] },
    { type: 'example', title: 'A linear equation', question: 'Solve 3(x − 2) = 2x + 5.', steps: ['Expand: 3x − 6 = 2x + 5', 'Subtract 2x: x − 6 = 5', 'Add 6: x = 11', 'Check: 3(9) = 27 and 2(11) + 5 = 27 ✓'], answer: 'x = 11' },
    { type: 'formula', title: 'Changing the subject', lines: ['Treat a formula like an equation', 'Make v the subject of s = vt: v = s ÷ t', 'Make r the subject of A = πr²: r = √(A ÷ π)'] },
    { type: 'formula', title: 'Simultaneous equations', lines: ['Two equations, two unknowns', 'Elimination: make one coefficient the same, then add or subtract the equations', 'Substitution: write one letter in terms of the other and replace it', 'Find one unknown, then substitute to find the other'] },
    { type: 'example', title: 'Elimination', question: 'Solve x + y = 7 and 2x − y = 5.', steps: ['Add the equations to remove y: 3x = 12', 'x = 4', 'Substitute in x + y = 7: y = 3'], answer: 'x = 4, y = 3' },
    { type: 'takeaway', text: 'Whatever you do to one side you must do to the **other side**. Always check your answers by substitution.' },
    { type: 'check', prompt: 'Solve 2x + 5 = 17.', options: ['x = 6', 'x = 11', 'x = 12', 'x = 22'], correct: 0, right: 'Correct! 2x = 12, so x = 6.', wrong: 'Subtract 5 from both sides: 2x = 12. Then divide by 2: x = 6.' },
  ],
  questions: questions(M21, [
    ['Solve 5x − 3 = 12.', ['x = 2', 'x = 3', 'x = 9', 'x = 15'], 1, '5x = 15, so x = 3.', 'Add 3 then divide.'],
    ['Solve 4(x + 1) = 20.', ['x = 4', 'x = 5', 'x = 6', 'x = 19'], 0, 'x + 1 = 5, so x = 4.', 'Divide by 4 first.'],
    ['Make t the subject of v = u + at.', ['t = (v − u)/a', 't = (v + u)/a', 't = a(v − u)', 't = v − u − a'], 0, 'Subtract u, then divide by a.', 'Undo in reverse order.'],
    ['Solve x + y = 10 and x − y = 2. The value of x is:', ['4', '5', '6', '8'], 2, 'Add: 2x = 12, so x = 6.', 'Add the equations.'],
    ['Solve x + 2y = 8 and x = 2. The value of y is:', ['2', '3', '4', '6'], 1, '2 + 2y = 8, so y = 3.', 'Substitute.'],
    ['The sum of two numbers is 20 and their difference is 6. The larger number is:', ['7', '13', '14', '26'], 1, 'x + y = 20 and x − y = 6 give x = 13.', 'Two equations.'],
  ]),
};

const quadratics: Lesson = {
  id: M22,
  title: 'Quadratic Equations and Graphs',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'A **quadratic expression** has x² as its highest power, such as x² + 5x + 6. A quadratic equation can have two solutions, called **roots**. Its graph is a smooth curve called a **parabola**.' },
    { type: 'formula', title: 'Factorising', lines: ['x² + (a + b)x + ab = (x + a)(x + b)', 'Difference of two squares: x² − a² = (x − a)(x + a)', 'Common factor first: 3x² + 6x = 3x(x + 2)', 'If (x − p)(x − q) = 0 then x = p or x = q'] },
    { type: 'example', title: 'Solving by factorising', question: 'Solve x² − 5x + 6 = 0.', steps: ['Find two numbers with product 6 and sum −5: −2 and −3', 'Factorise: (x − 2)(x − 3) = 0', 'x − 2 = 0 or x − 3 = 0'], answer: 'x = 2 or x = 3' },
    { type: 'formula', title: 'The quadratic formula', lines: ['For ax² + bx + c = 0:', 'x = (−b ± √(b² − 4ac)) ÷ 2a', 'The discriminant is b² − 4ac', 'Positive: two real roots; zero: one repeated root; negative: no real roots'] },
    { type: 'example', title: 'Using the formula', question: 'Solve x² + 2x − 3 = 0 with the formula.', steps: ['a = 1, b = 2, c = −3', 'b² − 4ac = 4 + 12 = 16', 'x = (−2 ± 4) ÷ 2', 'x = 1 or x = −3'], answer: 'x = 1 or x = −3' },
    { type: 'formula', title: 'The graph of y = ax² + bx + c', lines: ['Parabola: a > 0 opens upward (U-shape), a < 0 opens downward (∩-shape)', 'The roots are where the curve cuts the x-axis', 'The y-intercept is c', 'The axis of symmetry is x = −b ÷ 2a'] },
    { type: 'takeaway', text: 'Always rearrange to “= 0” first, then factorise or use the formula. A product is zero only when **one of the factors is zero**.' },
    { type: 'check', prompt: 'Factorise x² + 7x + 12.', options: ['(x + 3)(x + 4)', '(x + 2)(x + 6)', '(x + 1)(x + 12)', '(x − 3)(x − 4)'], correct: 0, right: 'Correct! 3 × 4 = 12 and 3 + 4 = 7.', wrong: 'You need two numbers with product 12 and sum 7: 3 and 4.' },
  ],
  questions: questions(M22, [
    ['Solve x² − 9 = 0.', ['x = 3 only', 'x = ±3', 'x = 9', 'x = ±9'], 1, 'x² = 9, so x = 3 or x = −3.', 'Two roots.'],
    ['Solve (x − 4)(x + 1) = 0.', ['x = 4 or x = −1', 'x = −4 or x = 1', 'x = 4 or x = 1', 'x = 5'], 0, 'Each bracket can equal zero.', 'Flip the signs.'],
    ['Factorise x² − 7x + 10.', ['(x − 2)(x − 5)', '(x + 2)(x + 5)', '(x − 1)(x − 10)', '(x − 3)(x − 4)'], 0, '−2 × −5 = 10 and −2 + −5 = −7.', 'Both negative.'],
    ['The discriminant of x² + 2x + 5 is:', ['−16', '16', '24', '4'], 0, '4 − 20 = −16, so there are no real roots.', 'b² − 4ac.'],
    ['The curve y = x² − 4x + 3 cuts the y-axis at:', ['(0, 3)', '(0, −4)', '(0, 1)', '(3, 0)'], 0, 'At x = 0, y = c = 3.', 'Put x = 0.'],
    ['Solve x² + x − 6 = 0.', ['x = 2 or −3', 'x = −2 or 3', 'x = 1 or −6', 'x = 6 or −1'], 0, '(x + 3)(x − 2) = 0.', 'Product −6, sum 1.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 3: Geometry, trigonometry and statistics */

const geometry: Lesson = {
  id: M31,
  title: 'Angles, Pythagoras and Circles',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Geometry uses facts about angles, triangles and circles to find unknown lengths and angles. State the fact you use at each step.' },
    { type: 'formula', title: 'Angle facts', lines: ['Angles on a straight line add up to 180°', 'Angles at a point add up to 360°', 'Vertically opposite angles are equal', 'Angles in a triangle add up to 180°; in a quadrilateral, 360°', 'Parallel lines: alternate angles are equal; corresponding angles are equal; co-interior angles add up to 180°', 'Interior angles of an n-sided polygon add up to (n − 2) × 180°', 'Exterior angles of any polygon add up to 360°'] },
    { type: 'formula', title: 'Pythagoras’ theorem', lines: ['In a right-angled triangle: a² + b² = c²', 'c is the hypotenuse, the side opposite the right angle', 'Converse: if a² + b² = c², the triangle has a right angle', 'Common triples: 3, 4, 5 and 5, 12, 13'] },
    { type: 'example', title: 'Finding a side', question: 'A ladder 13 m long leans on a wall. Its foot is 5 m from the wall. How high up the wall does it reach?', steps: ['Hypotenuse = 13, one side = 5', 'h² = 13² − 5² = 169 − 25 = 144', 'h = √144 = 12'], answer: '12 m' },
    { type: 'formula', title: 'Circle facts', lines: ['Circumference = 2πr = πd; area = πr²', 'The angle in a semicircle is 90°', 'The angle at the centre is twice the angle at the circumference', 'A tangent is perpendicular to the radius at the point of contact', 'Angles in the same segment are equal; opposite angles of a cyclic quadrilateral add up to 180°'] },
    { type: 'example', title: 'Area of a circle', question: 'Find the area of a circle of radius 7 cm. Use π = 22/7.', steps: ['A = πr²', '= 22/7 × 7 × 7', '= 22 × 7 = 154'], answer: '154 cm²' },
    { type: 'takeaway', text: 'In every geometry answer, **give a reason** for each angle you find, such as “angles in a triangle add up to 180°”.' },
    { type: 'check', prompt: 'A triangle has angles 50° and 70°. What is the third angle?', options: ['50°', '60°', '70°', '120°'], correct: 1, right: 'Correct! 180 − 50 − 70 = 60°.', wrong: 'Angles in a triangle add up to 180°: 180 − 120 = 60°.' },
  ],
  questions: questions(M31, [
    ['The hypotenuse of a right-angled triangle with sides 6 cm and 8 cm is:', ['10 cm', '14 cm', '12 cm', '9 cm'], 0, '36 + 64 = 100, and √100 = 10.', '6, 8, 10 triple.'],
    ['The interior angles of a hexagon add up to:', ['540°', '720°', '900°', '360°'], 1, '(6 − 2) × 180 = 720°.', '(n − 2) × 180.'],
    ['An angle in a semicircle is:', ['45°', '60°', '90°', '180°'], 2, 'The angle in a semicircle is a right angle.', 'Thales.'],
    ['Two parallel lines are cut by a transversal. Alternate angles are:', ['Supplementary', 'Equal', 'Complementary', 'Always 90°'], 1, 'Alternate angles between parallel lines are equal.', 'Z shape.'],
    ['The circumference of a circle with diameter 14 cm (π = 22/7) is:', ['22 cm', '44 cm', '88 cm', '154 cm'], 1, 'πd = 22/7 × 14 = 44.', 'πd.'],
    ['The angle at the centre of a circle is 80°. The angle at the circumference on the same arc is:', ['40°', '80°', '160°', '100°'], 0, 'The centre angle is twice the circumference angle.', 'Half.'],
  ]),
};

const statistics: Lesson = {
  id: M32,
  title: 'Trigonometry, Statistics and Probability',
  minutes: 10,
  xp: 50,
  blocks: [
    { type: 'text', text: 'This lesson covers three tools used in many O Level questions: the trigonometric ratios, the averages of data, and simple probability.' },
    { type: 'formula', title: 'Right-angled trigonometry (SOH CAH TOA)', lines: ['sin θ = opposite ÷ hypotenuse', 'cos θ = adjacent ÷ hypotenuse', 'tan θ = opposite ÷ adjacent', 'Use sin⁻¹, cos⁻¹ or tan⁻¹ to find an angle', 'Special values: sin 30° = ½, cos 60° = ½, tan 45° = 1'] },
    { type: 'example', title: 'Finding a side', question: 'In a right-angled triangle the hypotenuse is 10 cm and one angle is 30°. Find the side opposite the 30° angle.', steps: ['sin 30° = opposite ÷ 10', 'opposite = 10 × sin 30°', '= 10 × 0.5 = 5'], answer: '5 cm' },
    { type: 'formula', title: 'Averages and spread', lines: ['Mean = sum of values ÷ number of values', 'Median = the middle value when the data are in order (for an even count, the mean of the middle two)', 'Mode = the most common value', 'Range = largest − smallest', 'From a frequency table: mean = Σfx ÷ Σf'] },
    { type: 'example', title: 'Mean and median', question: 'Find the mean and median of 3, 5, 5, 7, 10.', steps: ['Sum = 30 and there are 5 values: mean = 6', 'The values are already in order; the middle one is the third: 5'], answer: 'Mean 6, median 5' },
    { type: 'formula', title: 'Probability', lines: ['P(event) = number of favourable outcomes ÷ total outcomes', 'Probabilities lie between 0 (impossible) and 1 (certain)', 'P(not A) = 1 − P(A)', 'Independent events: P(A and B) = P(A) × P(B)', 'Mutually exclusive events: P(A or B) = P(A) + P(B)'] },
    { type: 'example', title: 'Two coins', question: 'A fair coin is tossed twice. Find the probability of two heads.', steps: ['P(head) = ½ each time', 'The tosses are independent', '½ × ½ = ¼'], answer: '1/4' },
    { type: 'takeaway', text: 'Always put data **in order** before finding the median, and remember that probability can never be greater than 1.' },
    { type: 'check', prompt: 'A bag has 3 red and 7 blue balls. What is the probability of picking a red ball?', options: ['3/7', '3/10', '7/10', '1/3'], correct: 1, right: 'Correct! 3 red out of 10 balls.', wrong: 'Favourable outcomes 3, total outcomes 10: 3/10.' },
  ],
  questions: questions(M32, [
    ['The median of 2, 9, 4, 7, 5 is:', ['4', '5', '7', '9'], 1, 'In order: 2, 4, 5, 7, 9. The middle is 5.', 'Sort first.'],
    ['The mean of 4, 6, 8, 10 is:', ['6', '7', '8', '28'], 1, '28 ÷ 4 = 7.', 'Sum over count.'],
    ['In a right triangle, tan θ equals:', ['opp ÷ hyp', 'adj ÷ hyp', 'opp ÷ adj', 'hyp ÷ opp'], 2, 'TOA: tangent = opposite ÷ adjacent.', 'TOA.'],
    ['The probability of rolling a 6 on a fair die is:', ['1/2', '1/3', '1/6', '6'], 2, 'One favourable outcome out of 6.', 'One in six.'],
    ['If P(rain) = 0.3, then P(no rain) is:', ['0.3', '0.7', '0.03', '1.3'], 1, '1 − 0.3 = 0.7.', 'The complement.'],
    ['In a right triangle the side next to angle θ is 4 and the hypotenuse is 8. What is θ?', ['30°', '45°', '60°', '90°'], 2, 'cos θ = 4/8 = ½, so θ = 60°.', 'Use cos.'],
  ]),
};

/* ------------------------------------------------------------------ Course */

const units: Unit[] = [
  { id: 'maths-ol-1', title: 'Number', short: 'Number', blurb: 'Fractions, percentages, ratio, proportion and standard form', lessons: [fractions, ratio] },
  { id: 'maths-ol-2', title: 'Algebra', short: 'Algebra', blurb: 'Linear and simultaneous equations, quadratics and their graphs', lessons: [equations, quadratics] },
  { id: 'maths-ol-3', title: 'Shape and Data', short: 'Shape & data', blurb: 'Angles, Pythagoras, circles, trigonometry, statistics and probability', lessons: [geometry, statistics] },
];

/** GCE Ordinary Level Mathematics: 6 lessons across number, algebra, geometry, trigonometry and statistics. */
export const mathsOL: Course = {
  id: 'maths-ol',
  academicPath: 'GCE_OL',
  subjectId: 'ol-math',
  subject: 'Mathematics',
  level: 'GCE Ordinary Level',
  levelTag: 'GCE O-Level',
  icon: 'functions',
  theme: { accent: '#3D5AFE', edge: '#2741D9', light: '#8FA0FF', ink: '#183CE6' },
  units,
};

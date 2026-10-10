import type { CodeFile } from './templates';

/**
 * Practice challenges: short exercises checked by running the student's program. A Python exercise is a list of runs, each with
 * the text typed in (`stdin`) and the exact text it must print; a web exercise is a list of DOM checks run on the rendered page.
 * Every exercise carries a reference `solution`, and a test runs those solutions through real Python so no expected output is
 * a guess.
 */

export interface StdoutTest {
  name: string;
  stdin?: string;
  /** What the program must print (compared ignoring trailing spaces and blank lines at the end). */
  expect: string;
}

export interface DomCheck {
  name: string;
  /** A JavaScript expression evaluated in the page once it has loaded; must be truthy to pass. */
  js: string;
}

export interface Exercise {
  id: string;
  title: string;
  prompt: string;
  hint: string;
  starter: CodeFile[];
  solution: CodeFile[];
  tests?: StdoutTest[];
  checks?: DomCheck[];
}

export type ChallengeLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Web Dev';

export interface Challenge {
  id: string;
  title: string;
  level: ChallengeLevel;
  minutes: number;
  /** Paid once, when every exercise has passed. */
  xp: number;
  /** Material Symbols name. */
  icon: string;
  summary: string;
  language: 'python' | 'web';
  exercises: Exercise[];
}

const py = (content: string): CodeFile[] => [{ name: 'main.py', content }];

const WEB_STYLE_START = '/* Style the page here */\n';

export const CHALLENGES: readonly Challenge[] = [
  {
    id: 'python-fundamentals',
    title: 'Python Fundamentals',
    level: 'Beginner',
    minutes: 10,
    xp: 15,
    icon: 'data_object',
    summary: 'Printing, input, numbers and simple decisions.',
    language: 'python',
    exercises: [
      {
        id: 'python-fundamentals.1',
        title: 'Say hello',
        prompt: 'Print exactly this line:\n\nHello, BoshPlus!',
        hint: 'Use print("...") and put the words inside the quotes.',
        starter: py('# Print the greeting\n'),
        solution: py('print("Hello, BoshPlus!")\n'),
        tests: [{ name: 'Prints the greeting', expect: 'Hello, BoshPlus!' }],
      },
      {
        id: 'python-fundamentals.2',
        title: 'Add two marks',
        prompt: 'Two whole numbers are typed in, one per line. Print their sum.',
        hint: 'input() gives text. Wrap it with int() to get a number, then add.',
        starter: py('a = int(input())\nb = int(input())\n# Print the sum of a and b\n'),
        solution: py('a = int(input())\nb = int(input())\nprint(a + b)\n'),
        tests: [
          { name: '12 + 30', stdin: '12\n30', expect: '42' },
          { name: '-5 + 9', stdin: '-5\n9', expect: '4' },
        ],
      },
      {
        id: 'python-fundamentals.3',
        title: 'Greet by name',
        prompt: 'A name is typed in. Print Hello, then the name, then an exclamation mark.\n\nFor Amina print: Hello, Amina!',
        hint: 'An f-string helps: f"Hello, {name}!"',
        starter: py('name = input()\n# Print the greeting\n'),
        solution: py('name = input()\nprint(f"Hello, {name}!")\n'),
        tests: [
          { name: 'Name: Amina', stdin: 'Amina', expect: 'Hello, Amina!' },
          { name: 'Name: Neba', stdin: 'Neba', expect: 'Hello, Neba!' },
        ],
      },
      {
        id: 'python-fundamentals.4',
        title: 'Average mark',
        prompt: 'Three marks are typed in, one per line. Print their average with exactly 2 decimal places.\n\nFor 70, 80 and 90 print: 80.00',
        hint: 'Add them, divide by 3, and format with f"{value:.2f}".',
        starter: py('a = int(input())\nb = int(input())\nc = int(input())\n# Print the average with 2 decimals\n'),
        solution: py('a = int(input())\nb = int(input())\nc = int(input())\nprint(f"{(a + b + c) / 3:.2f}")\n'),
        tests: [
          { name: '70, 80, 90', stdin: '70\n80\n90', expect: '80.00' },
          { name: '65, 72, 80', stdin: '65\n72\n80', expect: '72.33' },
        ],
      },
      {
        id: 'python-fundamentals.5',
        title: 'Even or odd',
        prompt: 'A whole number is typed in. Print even if it is even, or odd if it is odd.',
        hint: 'n % 2 is 0 for even numbers.',
        starter: py('n = int(input())\n# Print even or odd\n'),
        solution: py('n = int(input())\nif n % 2 == 0:\n    print("even")\nelse:\n    print("odd")\n'),
        tests: [
          { name: '7', stdin: '7', expect: 'odd' },
          { name: '10', stdin: '10', expect: 'even' },
          { name: '0', stdin: '0', expect: 'even' },
        ],
      },
    ],
  },
  {
    id: 'loops-conditions',
    title: 'Loops & Conditions',
    level: 'Intermediate',
    minutes: 15,
    xp: 25,
    icon: 'repeat',
    summary: 'while-loops, for-loops and decisions tested in GCE Paper 2.',
    language: 'python',
    exercises: [
      {
        id: 'loops-conditions.1',
        title: 'Count up',
        prompt: 'A number n is typed in. Print the numbers from 1 to n, one per line.',
        hint: 'for i in range(1, n + 1): runs i from 1 up to n.',
        starter: py('n = int(input())\n# Print 1 to n, one per line\n'),
        solution: py('n = int(input())\nfor i in range(1, n + 1):\n    print(i)\n'),
        tests: [
          { name: 'n = 3', stdin: '3', expect: '1\n2\n3' },
          { name: 'n = 1', stdin: '1', expect: '1' },
        ],
      },
      {
        id: 'loops-conditions.2',
        title: 'Sum to n',
        prompt: 'A number n is typed in. Print 1 + 2 + ... + n.',
        hint: 'Keep a total that starts at 0 and add each number to it in a loop.',
        starter: py('n = int(input())\ntotal = 0\n# Add 1 to n into total, then print it\n'),
        solution: py('n = int(input())\ntotal = 0\nfor i in range(1, n + 1):\n    total += i\nprint(total)\n'),
        tests: [
          { name: 'n = 10', stdin: '10', expect: '55' },
          { name: 'n = 100', stdin: '100', expect: '5050' },
          { name: 'n = 1', stdin: '1', expect: '1' },
        ],
      },
      {
        id: 'loops-conditions.3',
        title: 'FizzBuzz',
        prompt:
          'A number n is typed in. For each number from 1 to n print one line:\n\n- FizzBuzz if it divides by 3 and by 5\n- Fizz if it divides by 3\n- Buzz if it divides by 5\n- otherwise the number itself',
        hint: 'Test for "both 3 and 5" first, before the single cases.',
        starter: py('n = int(input())\n# Print the FizzBuzz lines\n'),
        solution: py(
          'n = int(input())\nfor i in range(1, n + 1):\n    if i % 15 == 0:\n        print("FizzBuzz")\n    elif i % 3 == 0:\n        print("Fizz")\n    elif i % 5 == 0:\n        print("Buzz")\n    else:\n        print(i)\n',
        ),
        tests: [
          { name: 'n = 5', stdin: '5', expect: '1\n2\nFizz\n4\nBuzz' },
          { name: 'n = 15', stdin: '15', expect: '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz' },
        ],
      },
    ],
  },
  {
    id: 'algorithms-structures',
    title: 'Algorithms & Structures',
    level: 'Advanced',
    minutes: 25,
    xp: 40,
    icon: 'account_tree',
    summary: 'Strings, lists and binary search as set in A-Level papers.',
    language: 'python',
    exercises: [
      {
        id: 'algorithms-structures.1',
        title: 'Reverse a word',
        prompt: 'A word is typed in. Print it reversed.\n\nFor bosh print: hsob',
        hint: 'A slice with a negative step reverses text: word[::-1].',
        starter: py('word = input()\n# Print the word reversed\n'),
        solution: py('word = input()\nprint(word[::-1])\n'),
        tests: [
          { name: 'bosh', stdin: 'bosh', expect: 'hsob' },
          { name: 'level', stdin: 'level', expect: 'level' },
        ],
      },
      {
        id: 'algorithms-structures.2',
        title: 'Largest number',
        prompt: 'One line of whole numbers separated by spaces is typed in. Print the largest.',
        hint: 'line.split() gives the pieces as text; turn each into an int, then use max().',
        starter: py('numbers = [int(x) for x in input().split()]\n# Print the largest number\n'),
        solution: py('numbers = [int(x) for x in input().split()]\nprint(max(numbers))\n'),
        tests: [
          { name: '3 9 2', stdin: '3 9 2', expect: '9' },
          { name: 'negatives', stdin: '-4 -9 -1', expect: '-1' },
        ],
      },
      {
        id: 'algorithms-structures.3',
        title: 'Binary search',
        prompt:
          'Line 1 is a sorted list of whole numbers separated by spaces. Line 2 is the target. Print the index of the target (counting from 0), or -1 if it is not in the list. Use binary search.',
        hint: 'Keep low and high; look at the middle; throw away the half that cannot hold the target.',
        starter: py(
          'numbers = [int(x) for x in input().split()]\ntarget = int(input())\n\ndef binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    # Fill in the loop\n    return -1\n\nprint(binary_search(numbers, target))\n',
        ),
        solution: py(
          'numbers = [int(x) for x in input().split()]\ntarget = int(input())\n\ndef binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if arr[mid] == target:\n            return mid\n        if arr[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n\nprint(binary_search(numbers, target))\n',
        ),
        tests: [
          { name: 'Found in the middle', stdin: '1 3 5 7 9 11\n7', expect: '3' },
          { name: 'Not found', stdin: '2 4 6 8\n5', expect: '-1' },
          { name: 'First element', stdin: '10 20 30\n10', expect: '0' },
        ],
      },
    ],
  },
  {
    id: 'html-css-basics',
    title: 'HTML & CSS Basics',
    level: 'Web Dev',
    minutes: 12,
    xp: 20,
    icon: 'web',
    summary: 'Headings, lists and a styled button, checked on the live page.',
    language: 'web',
    exercises: [
      {
        id: 'html-css-basics.1',
        title: 'A heading and a paragraph',
        prompt: 'Inside the body, add an <h1> heading with some text and a <p> paragraph with some text.',
        hint: '<h1>My page</h1> then <p>Some words.</p>',
        starter: [
          { name: 'index.html', content: '<!DOCTYPE html>\n<html>\n<head>\n  <title>Exercise</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <!-- Add your heading and paragraph here -->\n</body>\n</html>\n' },
          { name: 'style.css', content: WEB_STYLE_START },
          { name: 'script.js', content: '' },
        ],
        solution: [
          { name: 'index.html', content: '<!DOCTYPE html>\n<html>\n<head>\n  <title>Exercise</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>My page</h1>\n  <p>Some words.</p>\n</body>\n</html>\n' },
          { name: 'style.css', content: WEB_STYLE_START },
          { name: 'script.js', content: '' },
        ],
        checks: [
          { name: 'There is an <h1> with text', js: "!!document.querySelector('h1') && document.querySelector('h1').textContent.trim().length > 0" },
          { name: 'There is a <p> with text', js: "!!document.querySelector('p') && document.querySelector('p').textContent.trim().length > 0" },
        ],
      },
      {
        id: 'html-css-basics.2',
        title: 'A list of subjects',
        prompt: 'Add an unordered list <ul> with at least 3 list items <li>, each with a subject name.',
        hint: '<ul><li>Maths</li> ... </ul>',
        starter: [
          { name: 'index.html', content: '<!DOCTYPE html>\n<html>\n<head>\n  <title>Exercise</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>My subjects</h1>\n  <!-- Add the list here -->\n</body>\n</html>\n' },
          { name: 'style.css', content: WEB_STYLE_START },
          { name: 'script.js', content: '' },
        ],
        solution: [
          { name: 'index.html', content: '<!DOCTYPE html>\n<html>\n<head>\n  <title>Exercise</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>My subjects</h1>\n  <ul>\n    <li>Maths</li>\n    <li>Physics</li>\n    <li>Computer Science</li>\n  </ul>\n</body>\n</html>\n' },
          { name: 'style.css', content: WEB_STYLE_START },
          { name: 'script.js', content: '' },
        ],
        checks: [
          { name: 'There is a <ul>', js: "document.querySelectorAll('ul').length >= 1" },
          { name: 'It has at least 3 <li>', js: "document.querySelectorAll('ul li').length >= 3" },
          { name: 'Every <li> has text', js: "Array.from(document.querySelectorAll('ul li')).every(function (li) { return li.textContent.trim().length > 0; })" },
        ],
      },
      {
        id: 'html-css-basics.3',
        title: 'Style a button',
        prompt: 'In style.css, style the button: give it a green background (#22c55e) and rounded corners with border-radius.',
        hint: 'button { background: #22c55e; border-radius: 12px; }',
        starter: [
          { name: 'index.html', content: '<!DOCTYPE html>\n<html>\n<head>\n  <title>Exercise</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <button>Start studying</button>\n</body>\n</html>\n' },
          { name: 'style.css', content: 'button {\n  /* background and border-radius go here */\n}\n' },
          { name: 'script.js', content: '' },
        ],
        solution: [
          { name: 'index.html', content: '<!DOCTYPE html>\n<html>\n<head>\n  <title>Exercise</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <button>Start studying</button>\n</body>\n</html>\n' },
          { name: 'style.css', content: 'button {\n  background: #22c55e;\n  border-radius: 12px;\n}\n' },
          { name: 'script.js', content: '' },
        ],
        checks: [
          { name: 'There is a button', js: "!!document.querySelector('button')" },
          { name: 'Its background is green (#22c55e)', js: "!!document.querySelector('button') && getComputedStyle(document.querySelector('button')).backgroundColor === 'rgb(34, 197, 94)'" },
          { name: 'It has rounded corners', js: "!!document.querySelector('button') && parseFloat(getComputedStyle(document.querySelector('button')).borderTopLeftRadius) > 0" },
        ],
      },
    ],
  },
];

export const getChallenge = (id: string): Challenge | undefined => CHALLENGES.find((c) => c.id === id);

/** The exercise with this id, with the challenge it belongs to. */
export function getExercise(id: string): { challenge: Challenge; exercise: Exercise; index: number } | undefined {
  for (const challenge of CHALLENGES) {
    const index = challenge.exercises.findIndex((e) => e.id === id);
    if (index !== -1) return { challenge, exercise: challenge.exercises[index], index };
  }
  return undefined;
}

/** Same text if only trailing spaces and blank lines at the end differ (the way an exam marker would be forgiving). */
export const normalizeOutput = (text: string): string =>
  text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');

export const outputMatches = (actual: string, expected: string): boolean => normalizeOutput(actual) === normalizeOutput(expected);

/**
 * Coding challenges: a small task, some code to write, and tests that say whether it is right. Each task is a function (or a short
 * program that reads input) so it can be checked by running the student's code and comparing what it prints, with the same
 * Python and JavaScript runners the editor uses. Nothing here needs a network.
 */

export type ChallengeLanguage = 'python' | 'javascript' | 'cpp' | 'sql';

export const LANGUAGE_NAME: Record<ChallengeLanguage, string> = { python: 'Python', javascript: 'JavaScript', cpp: 'C++', sql: 'SQL' };
export type ChallengeLevel = 1 | 2 | 3;

export const LEVEL_NAME: Record<ChallengeLevel, string> = { 1: 'Starter', 2: 'Getting there', 3: 'Stretch' };

export interface ChallengeTest {
  /**
   * An expression to print after the student's code (`is_even(4)`). Left out for a program that reads its input: then `stdin`
   * holds the answers it is given.
   */
  expr?: string;
  stdin?: string;
  /** Exactly what the program should print. */
  expected: string;
  /** What to call this test when there is no expression (a short phrase, such as `name Amina`). */
  label?: string;
  /** C++: statements that run before the expression is printed, inside main (to declare an array to pass in). */
  before?: string;
  /** SQL: the tables and rows this test uses instead of the challenge's own (so a hard-coded answer fails). */
  setup?: string;
  /** SQL: the rows must come back in this order. Without it only the rows themselves are compared. */
  ordered?: boolean;
}

export interface Challenge {
  id: string;
  title: string;
  /** The part of the syllabus it practises, in a few words. */
  topic: string;
  language: ChallengeLanguage;
  level: ChallengeLevel;
  /** What to do, in plain words. */
  brief: string;
  /** The code the student starts from. */
  starter: string;
  /** A nudge that does not give the answer away. */
  hint: string;
  tests: ChallengeTest[];
  /** SQL: the tables and rows the query runs on, run before the student's query and shown on the task card. */
  setup?: string;
  /** Written by the AI for this student rather than by us (such a task is always checked against its own worked answer first). */
  generated?: boolean;
  /** A worked answer, shown only after a few tries. Every one is run against its own tests in the test suite. */
  solution: string;
}

const py = (strings: TemplateStringsArray): string => strings[0].replace(/^\n/, '');

const PYTHON_AND_JAVASCRIPT: readonly Challenge[] = [
  // ------------------------------------------------------------ Python
  {
    id: 'py-hello-name',
    title: 'Greet by name',
    topic: 'Input and output',
    language: 'python',
    level: 1,
    brief: 'Ask for the person\'s name with input(), then print Hello, followed by the name and an exclamation mark.',
    starter: py`# Read a name, then print the greeting.
name = input()
`,
    hint: 'print() can join pieces of text with +, or take several things separated by commas. Mind the space after the comma in "Hello,".',
    tests: [
      { stdin: 'Amina', expected: 'Hello, Amina!', label: 'name Amina' },
      { stdin: 'Joe', expected: 'Hello, Joe!', label: 'name Joe' },
    ],
    solution: py`name = input()
print("Hello, " + name + "!")
`,
  },
  {
    id: 'py-double',
    title: 'Double it',
    topic: 'Variables and arithmetic',
    language: 'python',
    level: 1,
    brief: 'Write a function double(n) that returns n multiplied by 2.',
    starter: py`def double(n):
    # return n times two
    pass
`,
    hint: 'A function hands back its answer with return. Multiplication is written with *.',
    tests: [
      { expr: 'double(4)', expected: '8' },
      { expr: 'double(0)', expected: '0' },
      { expr: 'double(-3)', expected: '-6' },
    ],
    solution: py`def double(n):
    return n * 2
`,
  },
  {
    id: 'py-area',
    title: 'Area of a rectangle',
    topic: 'Variables and arithmetic',
    language: 'python',
    level: 1,
    brief: 'Write a function rectangle_area(width, height) that returns the area of a rectangle.',
    starter: py`def rectangle_area(width, height):
    pass
`,
    hint: 'The area of a rectangle is its width times its height.',
    tests: [
      { expr: 'rectangle_area(3, 4)', expected: '12' },
      { expr: 'rectangle_area(2.5, 2)', expected: '5.0' },
      { expr: 'rectangle_area(0, 9)', expected: '0' },
    ],
    solution: py`def rectangle_area(width, height):
    return width * height
`,
  },
  {
    id: 'py-even',
    title: 'Even or odd',
    topic: 'Selection',
    language: 'python',
    level: 1,
    brief: 'Write a function is_even(n) that returns True when n is even and False when it is odd.',
    starter: py`def is_even(n):
    pass
`,
    hint: 'The remainder operator % gives what is left after dividing. An even number leaves 0 when divided by 2.',
    tests: [
      { expr: 'is_even(4)', expected: 'True' },
      { expr: 'is_even(7)', expected: 'False' },
      { expr: 'is_even(0)', expected: 'True' },
    ],
    solution: py`def is_even(n):
    return n % 2 == 0
`,
  },
  {
    id: 'py-grade',
    title: 'Mark to grade',
    topic: 'Selection',
    language: 'python',
    level: 2,
    brief: 'Write a function grade(mark) that returns "A" for 70 or more, "B" for 50 to 69, "C" for 40 to 49, and "F" for anything lower.',
    starter: py`def grade(mark):
    if mark >= 70:
        return "A"
    # add the other grades here
`,
    hint: 'Check the highest boundary first and use elif for the next ones. else catches everything left.',
    tests: [
      { expr: 'grade(85)', expected: 'A' },
      { expr: 'grade(70)', expected: 'A' },
      { expr: 'grade(55)', expected: 'B' },
      { expr: 'grade(42)', expected: 'C' },
      { expr: 'grade(12)', expected: 'F' },
    ],
    solution: py`def grade(mark):
    if mark >= 70:
        return "A"
    elif mark >= 50:
        return "B"
    elif mark >= 40:
        return "C"
    else:
        return "F"
`,
  },
  {
    id: 'py-sum-to',
    title: 'Add up to n',
    topic: 'Iteration',
    language: 'python',
    level: 2,
    brief: 'Write a function sum_to(n) that returns 1 + 2 + 3 + ... + n. For 0 it should return 0.',
    starter: py`def sum_to(n):
    total = 0
    # add each number from 1 to n to total
    return total
`,
    hint: 'for i in range(1, n + 1): goes through 1 up to n. Add i to total each time round.',
    tests: [
      { expr: 'sum_to(5)', expected: '15' },
      { expr: 'sum_to(1)', expected: '1' },
      { expr: 'sum_to(10)', expected: '55' },
      { expr: 'sum_to(0)', expected: '0' },
    ],
    solution: py`def sum_to(n):
    total = 0
    for i in range(1, n + 1):
        total = total + i
    return total
`,
  },
  {
    id: 'py-vowels',
    title: 'Count the vowels',
    topic: 'Strings',
    language: 'python',
    level: 2,
    brief: 'Write a function count_vowels(text) that returns how many of the letters a, e, i, o, u are in the text. Capital letters count too.',
    starter: py`def count_vowels(text):
    count = 0
    # look at each letter
    return count
`,
    hint: 'A for loop can go through the letters of a string one by one. text.lower() turns capitals into small letters, and "aeiou" is a handy string to check against with in.',
    tests: [
      { expr: 'count_vowels("education")', expected: '5' },
      { expr: 'count_vowels("rhythm")', expected: '0' },
      { expr: 'count_vowels("AEIOU")', expected: '5' },
    ],
    solution: py`def count_vowels(text):
    count = 0
    for letter in text.lower():
        if letter in "aeiou":
            count = count + 1
    return count
`,
  },
  {
    id: 'py-largest',
    title: 'Find the largest',
    topic: 'Lists',
    language: 'python',
    level: 2,
    brief: 'Write a function largest(numbers) that returns the biggest number in a list. Do it with a loop, without using max().',
    starter: py`def largest(numbers):
    best = numbers[0]
    # compare best with every number in the list
    return best
`,
    hint: 'Keep the biggest number seen so far in best. When you meet a bigger one, replace best with it.',
    tests: [
      { expr: 'largest([3, 9, 2])', expected: '9' },
      { expr: 'largest([-5, -2, -8])', expected: '-2' },
      { expr: 'largest([7])', expected: '7' },
    ],
    solution: py`def largest(numbers):
    best = numbers[0]
    for n in numbers:
        if n > best:
            best = n
    return best
`,
  },
  {
    id: 'py-palindrome',
    title: 'Is it a palindrome?',
    topic: 'Strings',
    language: 'python',
    level: 3,
    brief: 'Write a function is_palindrome(word) that returns True when the word reads the same backwards. Ignore capital letters, so "Racecar" counts.',
    starter: py`def is_palindrome(word):
    pass
`,
    hint: 'word[::-1] gives the word backwards, and word.lower() makes every letter small. Compare the two.',
    tests: [
      { expr: 'is_palindrome("level")', expected: 'True' },
      { expr: 'is_palindrome("owl")', expected: 'False' },
      { expr: 'is_palindrome("Racecar")', expected: 'True' },
    ],
    solution: py`def is_palindrome(word):
    word = word.lower()
    return word == word[::-1]
`,
  },
  {
    id: 'py-linear-search',
    title: 'Linear search',
    topic: 'Algorithms',
    language: 'python',
    level: 3,
    brief: 'Write a function find_index(items, target) that returns the position of target in the list, or -1 when it is not there. Check the items one by one, from the start.',
    starter: py`def find_index(items, target):
    # go through the positions 0, 1, 2, ...
    return -1
`,
    hint: 'for i in range(len(items)): gives each position. If items[i] equals target, return i straight away. Only return -1 after the loop.',
    tests: [
      { expr: 'find_index([4, 8, 15], 15)', expected: '2' },
      { expr: 'find_index([4, 8, 15], 3)', expected: '-1' },
      { expr: 'find_index(["a", "b"], "a")', expected: '0' },
      { expr: 'find_index([], 1)', expected: '-1' },
    ],
    solution: py`def find_index(items, target):
    for i in range(len(items)):
        if items[i] == target:
            return i
    return -1
`,
  },

  // ------------------------------------------------------------ JavaScript
  {
    id: 'js-double',
    title: 'Double it',
    topic: 'Variables and arithmetic',
    language: 'javascript',
    level: 1,
    brief: 'Write a function double(n) that returns n multiplied by 2.',
    starter: `function double(n) {
  // return n times two
}
`,
    hint: 'A function hands back its answer with return. Multiplication is written with *.',
    tests: [
      { expr: 'double(4)', expected: '8' },
      { expr: 'double(0)', expected: '0' },
      { expr: 'double(-3)', expected: '-6' },
    ],
    solution: `function double(n) {
  return n * 2;
}
`,
  },
  {
    id: 'js-even',
    title: 'Even or odd',
    topic: 'Selection',
    language: 'javascript',
    level: 1,
    brief: 'Write a function isEven(n) that returns true when n is even and false when it is odd.',
    starter: `function isEven(n) {
}
`,
    hint: 'The remainder operator % gives what is left after dividing. An even number leaves 0 when divided by 2.',
    tests: [
      { expr: 'isEven(4)', expected: 'true' },
      { expr: 'isEven(7)', expected: 'false' },
      { expr: 'isEven(0)', expected: 'true' },
    ],
    solution: `function isEven(n) {
  return n % 2 === 0;
}
`,
  },
  {
    id: 'js-grade',
    title: 'Mark to grade',
    topic: 'Selection',
    language: 'javascript',
    level: 2,
    brief: 'Write a function grade(mark) that returns "A" for 70 or more, "B" for 50 to 69, "C" for 40 to 49, and "F" for anything lower.',
    starter: `function grade(mark) {
  if (mark >= 70) {
    return "A";
  }
  // add the other grades here
}
`,
    hint: 'Check the highest boundary first and use else if for the next ones. A final else catches everything left.',
    tests: [
      { expr: 'grade(85)', expected: 'A' },
      { expr: 'grade(70)', expected: 'A' },
      { expr: 'grade(55)', expected: 'B' },
      { expr: 'grade(42)', expected: 'C' },
      { expr: 'grade(12)', expected: 'F' },
    ],
    solution: `function grade(mark) {
  if (mark >= 70) {
    return "A";
  } else if (mark >= 50) {
    return "B";
  } else if (mark >= 40) {
    return "C";
  } else {
    return "F";
  }
}
`,
  },
  {
    id: 'js-sum-to',
    title: 'Add up to n',
    topic: 'Iteration',
    language: 'javascript',
    level: 2,
    brief: 'Write a function sumTo(n) that returns 1 + 2 + 3 + ... + n. For 0 it should return 0.',
    starter: `function sumTo(n) {
  let total = 0;
  // add each number from 1 to n to total
  return total;
}
`,
    hint: 'for (let i = 1; i <= n; i++) goes through 1 up to n. Add i to total each time round.',
    tests: [
      { expr: 'sumTo(5)', expected: '15' },
      { expr: 'sumTo(1)', expected: '1' },
      { expr: 'sumTo(10)', expected: '55' },
      { expr: 'sumTo(0)', expected: '0' },
    ],
    solution: `function sumTo(n) {
  let total = 0;
  for (let i = 1; i <= n; i++) {
    total = total + i;
  }
  return total;
}
`,
  },
  {
    id: 'js-vowels',
    title: 'Count the vowels',
    topic: 'Strings',
    language: 'javascript',
    level: 2,
    brief: 'Write a function countVowels(text) that returns how many of the letters a, e, i, o, u are in the text. Capital letters count too.',
    starter: `function countVowels(text) {
  let count = 0;
  // look at each letter
  return count;
}
`,
    hint: 'A for...of loop goes through the letters of a string. text.toLowerCase() turns capitals into small letters, and "aeiou".includes(letter) tells you if a letter is a vowel.',
    tests: [
      { expr: 'countVowels("education")', expected: '5' },
      { expr: 'countVowels("rhythm")', expected: '0' },
      { expr: 'countVowels("AEIOU")', expected: '5' },
    ],
    solution: `function countVowels(text) {
  let count = 0;
  for (const letter of text.toLowerCase()) {
    if ("aeiou".includes(letter)) {
      count = count + 1;
    }
  }
  return count;
}
`,
  },
  {
    id: 'js-largest',
    title: 'Find the largest',
    topic: 'Arrays',
    language: 'javascript',
    level: 2,
    brief: 'Write a function largest(numbers) that returns the biggest number in an array. Do it with a loop, without using Math.max().',
    starter: `function largest(numbers) {
  let best = numbers[0];
  // compare best with every number in the array
  return best;
}
`,
    hint: 'Keep the biggest number seen so far in best. When you meet a bigger one, replace best with it.',
    tests: [
      { expr: 'largest([3, 9, 2])', expected: '9' },
      { expr: 'largest([-5, -2, -8])', expected: '-2' },
      { expr: 'largest([7])', expected: '7' },
    ],
    solution: `function largest(numbers) {
  let best = numbers[0];
  for (const n of numbers) {
    if (n > best) {
      best = n;
    }
  }
  return best;
}
`,
  },
  {
    id: 'js-fizzbuzz',
    title: 'Fizz Buzz',
    topic: 'Selection and iteration',
    language: 'javascript',
    level: 3,
    brief: 'Write a function fizzBuzz(n) that returns "FizzBuzz" when n divides by both 3 and 5, "Fizz" when it divides by 3, "Buzz" when it divides by 5, and otherwise the number itself.',
    starter: `function fizzBuzz(n) {
}
`,
    hint: 'Test the "both" case first, otherwise a number like 15 stops at the first check. n % 3 === 0 means n divides by 3.',
    tests: [
      { expr: 'fizzBuzz(15)', expected: 'FizzBuzz' },
      { expr: 'fizzBuzz(9)', expected: 'Fizz' },
      { expr: 'fizzBuzz(10)', expected: 'Buzz' },
      { expr: 'fizzBuzz(7)', expected: '7' },
    ],
    solution: `function fizzBuzz(n) {
  if (n % 15 === 0) {
    return "FizzBuzz";
  } else if (n % 3 === 0) {
    return "Fizz";
  } else if (n % 5 === 0) {
    return "Buzz";
  }
  return n;
}
`,
  },
  {
    id: 'js-reverse',
    title: 'Reverse a word',
    topic: 'Strings',
    language: 'javascript',
    level: 3,
    brief: 'Write a function reverseText(text) that returns the text with its letters in the opposite order.',
    starter: `function reverseText(text) {
}
`,
    hint: 'You can build the answer one letter at a time, adding each new letter to the front of the result. Or split the text into letters, reverse the array and join it back.',
    tests: [
      { expr: 'reverseText("owl")', expected: 'lwo' },
      { expr: 'reverseText("a")', expected: 'a' },
      { expr: 'reverseText("BoshPlus")', expected: 'sulPhsoB' },
    ],
    solution: `function reverseText(text) {
  return text.split("").reverse().join("");
}
`,
  },
];


const sql = (strings: TemplateStringsArray): string => strings[0].replace(/^\n/, '');

const CLASS_LIST = sql`CREATE TABLE students (id INTEGER, name TEXT, class TEXT, mark INTEGER);
INSERT INTO students VALUES (1, 'Amina', 'A', 78);
INSERT INTO students VALUES (2, 'Joe', 'B', 45);
INSERT INTO students VALUES (3, 'Mercy', 'A', 91);
INSERT INTO students VALUES (4, 'Paul', 'B', 62);
INSERT INTO students VALUES (5, 'Grace', 'C', 38);
`;

/** A different class: a query that only works on the first list (a hard-coded answer) fails on this one. */
const OTHER_CLASS_LIST = sql`CREATE TABLE students (id INTEGER, name TEXT, class TEXT, mark INTEGER);
INSERT INTO students VALUES (1, 'Ben', 'A', 55);
INSERT INTO students VALUES (2, 'Chi', 'B', 72);
INSERT INTO students VALUES (3, 'Dina', 'A', 40);
INSERT INTO students VALUES (4, 'Eli', 'C', 88);
`;

const WITH_TEACHERS = sql`CREATE TABLE classes (code TEXT, teacher TEXT);
INSERT INTO classes VALUES ('A', 'Mr Fon');
INSERT INTO classes VALUES ('B', 'Mrs Ngu');
INSERT INTO classes VALUES ('C', 'Mr Tabi');
`;
const OTHER_TEACHERS = sql`CREATE TABLE classes (code TEXT, teacher TEXT);
INSERT INTO classes VALUES ('A', 'Ms Eko');
INSERT INTO classes VALUES ('B', 'Mr Ade');
INSERT INTO classes VALUES ('C', 'Mrs Bih');
`;

const SQL_STARTER = '-- Write your query below, then press Check.\n';

const CPP_HEAD = '#include <iostream>\nusing namespace std;\n\n';

const CPP_AND_SQL: readonly Challenge[] = [
  // ------------------------------------------------------------ C++
  {
    id: 'cpp-double',
    title: 'Double it',
    topic: 'Variables and arithmetic',
    language: 'cpp',
    level: 1,
    brief: 'Write a function doubleIt(n) that returns n multiplied by 2. Do not write main: it is added for you.',
    starter: `${CPP_HEAD}int doubleIt(int n) {
    // return n times two
    return 0;
}
`,
    hint: 'A function hands back its answer with return. Multiplication is written with *.',
    tests: [
      { expr: 'doubleIt(4)', expected: '8' },
      { expr: 'doubleIt(0)', expected: '0' },
      { expr: 'doubleIt(-3)', expected: '-6' },
    ],
    solution: `${CPP_HEAD}int doubleIt(int n) {
    return n * 2;
}
`,
  },
  {
    id: 'cpp-biggest',
    title: 'The bigger of two',
    topic: 'Selection',
    language: 'cpp',
    level: 1,
    brief: 'Write a function biggest(a, b) that returns the larger of two whole numbers.',
    starter: `${CPP_HEAD}int biggest(int a, int b) {
    return 0;
}
`,
    hint: 'Use if (a > b) to decide which one to return. When they are equal, either one is right.',
    tests: [
      { expr: 'biggest(3, 9)', expected: '9' },
      { expr: 'biggest(9, 3)', expected: '9' },
      { expr: 'biggest(-2, -7)', expected: '-2' },
      { expr: 'biggest(5, 5)', expected: '5' },
    ],
    solution: `${CPP_HEAD}int biggest(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}
`,
  },
  {
    id: 'cpp-even',
    title: 'Even or odd',
    topic: 'Selection',
    language: 'cpp',
    level: 1,
    brief: 'Write a function isEven(n) that returns true when n is even and false when it is odd. (C++ prints true as 1 and false as 0.)',
    starter: `${CPP_HEAD}bool isEven(int n) {
    return false;
}
`,
    hint: 'The remainder operator % gives what is left after dividing. An even number leaves 0 when divided by 2.',
    tests: [
      { expr: 'isEven(4)', expected: '1' },
      { expr: 'isEven(7)', expected: '0' },
      { expr: 'isEven(0)', expected: '1' },
    ],
    solution: `${CPP_HEAD}bool isEven(int n) {
    return n % 2 == 0;
}
`,
  },
  {
    id: 'cpp-grade',
    title: 'Mark to grade',
    topic: 'Selection',
    language: 'cpp',
    level: 2,
    brief: "Write a function grade(mark) that returns the letter 'A' for 70 or more, 'B' for 50 to 69, 'C' for 40 to 49, and 'F' for anything lower.",
    starter: `${CPP_HEAD}char grade(int mark) {
    if (mark >= 70) {
        return 'A';
    }
    // add the other grades here
    return 'F';
}
`,
    hint: "Check the highest boundary first and use else if for the next ones. A letter is written between single quotes, like 'B'.",
    tests: [
      { expr: 'grade(85)', expected: 'A' },
      { expr: 'grade(70)', expected: 'A' },
      { expr: 'grade(55)', expected: 'B' },
      { expr: 'grade(42)', expected: 'C' },
      { expr: 'grade(12)', expected: 'F' },
    ],
    solution: `${CPP_HEAD}char grade(int mark) {
    if (mark >= 70) {
        return 'A';
    } else if (mark >= 50) {
        return 'B';
    } else if (mark >= 40) {
        return 'C';
    }
    return 'F';
}
`,
  },
  {
    id: 'cpp-sum-to',
    title: 'Add up to n',
    topic: 'Iteration',
    language: 'cpp',
    level: 2,
    brief: 'Write a function sumTo(n) that returns 1 + 2 + 3 + ... + n. For 0 it should return 0.',
    starter: `${CPP_HEAD}int sumTo(int n) {
    int total = 0;
    // add each number from 1 to n to total
    return total;
}
`,
    hint: 'for (int i = 1; i <= n; i++) goes through 1 up to n. Add i to total each time round.',
    tests: [
      { expr: 'sumTo(5)', expected: '15' },
      { expr: 'sumTo(1)', expected: '1' },
      { expr: 'sumTo(10)', expected: '55' },
      { expr: 'sumTo(0)', expected: '0' },
    ],
    solution: `${CPP_HEAD}int sumTo(int n) {
    int total = 0;
    for (int i = 1; i <= n; i++) {
        total = total + i;
    }
    return total;
}
`,
  },
  {
    id: 'cpp-factorial',
    title: 'Factorial',
    topic: 'Iteration',
    language: 'cpp',
    level: 2,
    brief: 'Write a function factorial(n) that returns n! = 1 x 2 x 3 x ... x n. The factorial of 0 is 1.',
    starter: `${CPP_HEAD}int factorial(int n) {
    int result = 1;
    // multiply result by each number from 2 up to n
    return result;
}
`,
    hint: 'Start result at 1 and multiply it by i for each i from 2 up to n. For 0 and 1 the loop does nothing, which is right.',
    tests: [
      { expr: 'factorial(5)', expected: '120' },
      { expr: 'factorial(0)', expected: '1' },
      { expr: 'factorial(1)', expected: '1' },
      { expr: 'factorial(6)', expected: '720' },
    ],
    solution: `${CPP_HEAD}int factorial(int n) {
    int result = 1;
    for (int i = 2; i <= n; i++) {
        result = result * i;
    }
    return result;
}
`,
  },
  {
    id: 'cpp-count-even',
    title: 'Count the even numbers',
    topic: 'Arrays',
    language: 'cpp',
    level: 3,
    brief: 'Write a function countEven(numbers, size) that returns how many of the first size numbers in the array are even.',
    starter: `${CPP_HEAD}int countEven(int numbers[], int size) {
    int count = 0;
    // look at each number in the array
    return count;
}
`,
    hint: 'for (int i = 0; i < size; i++) visits each position. numbers[i] is the number at position i, and numbers[i] % 2 == 0 is true for an even one.',
    tests: [
      { before: 'int data[5] = {3, 8, 5, 10, 2};', expr: 'countEven(data, 5)', expected: '3' },
      { before: 'int data[3] = {1, 3, 5};', expr: 'countEven(data, 3)', expected: '0' },
      { before: 'int data[2] = {4, 7};', expr: 'countEven(data, 2)', expected: '1' },
    ],
    solution: `${CPP_HEAD}int countEven(int numbers[], int size) {
    int count = 0;
    for (int i = 0; i < size; i++) {
        if (numbers[i] % 2 == 0) {
            count = count + 1;
        }
    }
    return count;
}
`,
  },
  {
    id: 'cpp-power',
    title: 'Powers',
    topic: 'Iteration',
    language: 'cpp',
    level: 3,
    brief: 'Write a function power(base, exponent) that returns base multiplied by itself exponent times, without using pow(). Any number to the power 0 is 1.',
    starter: `${CPP_HEAD}int power(int base, int exponent) {
    int result = 1;
    // multiply result by base, exponent times
    return result;
}
`,
    hint: 'Start result at 1 and use a loop that runs exponent times, multiplying result by base each time.',
    tests: [
      { expr: 'power(2, 3)', expected: '8' },
      { expr: 'power(5, 0)', expected: '1' },
      { expr: 'power(3, 4)', expected: '81' },
      { expr: 'power(7, 1)', expected: '7' },
    ],
    solution: `${CPP_HEAD}int power(int base, int exponent) {
    int result = 1;
    for (int i = 0; i < exponent; i++) {
        result = result * base;
    }
    return result;
}
`,
  },

  // ------------------------------------------------------------ SQL
  {
    id: 'sql-all',
    title: 'Show everything',
    topic: 'SELECT',
    language: 'sql',
    level: 1,
    brief: 'Show every column of every row in the students table.',
    setup: CLASS_LIST,
    starter: SQL_STARTER,
    hint: 'SELECT * FROM table_name; shows every column. The star means "all of them".',
    tests: [
      { expected: '1|Amina|A|78\n2|Joe|B|45\n3|Mercy|A|91\n4|Paul|B|62\n5|Grace|C|38', label: 'the class list' },
      { setup: OTHER_CLASS_LIST, expected: '1|Ben|A|55\n2|Chi|B|72\n3|Dina|A|40\n4|Eli|C|88', label: 'another class list' },
    ],
    solution: 'SELECT * FROM students;\n',
  },
  {
    id: 'sql-names',
    title: 'Just the names',
    topic: 'SELECT',
    language: 'sql',
    level: 1,
    brief: 'Show only the name column of the students table.',
    setup: CLASS_LIST,
    starter: SQL_STARTER,
    hint: 'Put the column name after SELECT instead of the star: SELECT column FROM table;',
    tests: [
      { expected: 'Amina\nJoe\nMercy\nPaul\nGrace', label: 'the class list' },
      { setup: OTHER_CLASS_LIST, expected: 'Ben\nChi\nDina\nEli', label: 'another class list' },
    ],
    solution: 'SELECT name FROM students;\n',
  },
  {
    id: 'sql-pass',
    title: 'Who passed?',
    topic: 'WHERE',
    language: 'sql',
    level: 2,
    brief: 'Show the names of the students who scored 50 or more.',
    setup: CLASS_LIST,
    starter: SQL_STARTER,
    hint: 'WHERE comes after the table name and keeps only the rows that match: WHERE mark >= 50.',
    tests: [
      { expected: 'Amina\nMercy\nPaul', label: 'the class list' },
      { setup: OTHER_CLASS_LIST, expected: 'Ben\nChi\nEli', label: 'another class list' },
    ],
    solution: 'SELECT name FROM students WHERE mark >= 50;\n',
  },
  {
    id: 'sql-order',
    title: 'Best first',
    topic: 'ORDER BY',
    language: 'sql',
    level: 2,
    brief: 'Show each name and mark, with the highest mark first.',
    setup: CLASS_LIST,
    starter: SQL_STARTER,
    hint: 'ORDER BY mark DESC puts the biggest marks at the top. DESC means descending.',
    tests: [
      { expected: 'Mercy|91\nAmina|78\nPaul|62\nJoe|45\nGrace|38', label: 'the class list', ordered: true },
      { setup: OTHER_CLASS_LIST, expected: 'Eli|88\nChi|72\nBen|55\nDina|40', label: 'another class list', ordered: true },
    ],
    solution: 'SELECT name, mark FROM students ORDER BY mark DESC;\n',
  },
  {
    id: 'sql-count',
    title: 'How many failed?',
    topic: 'COUNT',
    language: 'sql',
    level: 2,
    brief: 'Count how many students scored below 50.',
    setup: CLASS_LIST,
    starter: SQL_STARTER,
    hint: 'COUNT(*) counts rows. Put a WHERE after the table name so only the low marks are counted.',
    tests: [
      { expected: '2', label: 'the class list' },
      { setup: OTHER_CLASS_LIST, expected: '1', label: 'another class list' },
    ],
    solution: 'SELECT COUNT(*) FROM students WHERE mark < 50;\n',
  },
  {
    id: 'sql-average',
    title: 'The class average',
    topic: 'AVG',
    language: 'sql',
    level: 2,
    brief: 'Show the average mark of all the students, rounded to 1 decimal place.',
    setup: CLASS_LIST,
    starter: SQL_STARTER,
    hint: 'AVG(mark) gives the average. Wrap it in ROUND(..., 1) to keep one decimal place.',
    tests: [
      { expected: '62.8', label: 'the class list' },
      { setup: OTHER_CLASS_LIST, expected: '63.8', label: 'another class list' },
    ],
    solution: 'SELECT ROUND(AVG(mark), 1) FROM students;\n',
  },
  {
    id: 'sql-group',
    title: 'Students in each class',
    topic: 'GROUP BY',
    language: 'sql',
    level: 3,
    brief: 'Show each class and how many students are in it.',
    setup: CLASS_LIST,
    starter: SQL_STARTER,
    hint: 'GROUP BY class makes one row for each class, and COUNT(*) counts the students inside each group. Select the class column too.',
    tests: [
      { expected: 'A|2\nB|2\nC|1', label: 'the class list' },
      { setup: OTHER_CLASS_LIST, expected: 'A|2\nB|1\nC|1', label: 'another class list' },
    ],
    solution: 'SELECT class, COUNT(*) FROM students GROUP BY class;\n',
  },
  {
    id: 'sql-join',
    title: 'Student and teacher',
    topic: 'JOIN',
    language: 'sql',
    level: 3,
    brief: 'Show each student\'s name with the name of their class teacher. The classes table links a class code to its teacher.',
    setup: `${CLASS_LIST}${WITH_TEACHERS}`,
    starter: SQL_STARTER,
    hint: 'JOIN classes ON students.class = classes.code lines up each student with the class row that has the same code.',
    tests: [
      { expected: 'Amina|Mr Fon\nJoe|Mrs Ngu\nMercy|Mr Fon\nPaul|Mrs Ngu\nGrace|Mr Tabi', label: 'the class list' },
      { setup: `${OTHER_CLASS_LIST}${OTHER_TEACHERS}`, expected: 'Ben|Ms Eko\nChi|Mr Ade\nDina|Ms Eko\nEli|Mrs Bih', label: 'another class list' },
    ],
    solution: 'SELECT students.name, classes.teacher FROM students JOIN classes ON students.class = classes.code;\n',
  },
];

/** Every built-in challenge. */
export const CHALLENGES: readonly Challenge[] = [...PYTHON_AND_JAVASCRIPT, ...CPP_AND_SQL];

export const getChallenge = (id: string | undefined): Challenge | undefined => CHALLENGES.find((c) => c.id === id);

/** The challenges for one language (or all of them), easiest first, keeping the written order inside a level. */
export function challengesFor(language: ChallengeLanguage | 'all', extra: readonly Challenge[] = []): Challenge[] {
  return [...CHALLENGES, ...extra].filter((c) => language === 'all' || c.language === language).sort((a, b) => a.level - b.level);
}

/** A built-in challenge, or one the student asked the AI for (`extra`). */
export const findChallenge = (id: string | undefined, extra: readonly Challenge[] = []): Challenge | undefined => extra.find((c) => c.id === id) ?? getChallenge(id);

/** The challenge to offer after `id`: the next unsolved one in its language, easiest first, or undefined when all are solved. */
export function nextChallenge(id: string, solved: Record<string, number>, extra: readonly Challenge[] = []): Challenge | undefined {
  const current = findChallenge(id, extra);
  if (!current) return undefined;
  const pool = challengesFor(current.language, extra);
  const at = pool.findIndex((c) => c.id === id);
  const after = [...pool.slice(at + 1), ...pool.slice(0, at)];
  return after.find((c) => solved[c.id] === undefined);
}

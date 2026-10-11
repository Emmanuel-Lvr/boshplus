/**
 * Coding challenges: a small task, some code to write, and tests that say whether it is right. Each task is a function (or a short
 * program that reads input) so it can be checked by running the student's code and comparing what it prints, with the same
 * Python and JavaScript runners the editor uses. Nothing here needs a network.
 */

export type ChallengeLanguage = 'python' | 'javascript';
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
  /** A worked answer, shown only after a few tries. Every one is run against its own tests in the test suite. */
  solution: string;
}

const py = (strings: TemplateStringsArray): string => strings[0].replace(/^\n/, '');

export const CHALLENGES: readonly Challenge[] = [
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

export const getChallenge = (id: string | undefined): Challenge | undefined => CHALLENGES.find((c) => c.id === id);

/** The challenges for one language (or all of them), easiest first, keeping the written order inside a level. */
export function challengesFor(language: ChallengeLanguage | 'all'): Challenge[] {
  return CHALLENGES.filter((c) => language === 'all' || c.language === language).sort((a, b) => a.level - b.level);
}

/** The challenge to offer after `id`: the next unsolved one in its language, easiest first, or undefined when all are solved. */
export function nextChallenge(id: string, solved: Record<string, number>): Challenge | undefined {
  const current = getChallenge(id);
  if (!current) return undefined;
  const pool = challengesFor(current.language);
  const at = pool.findIndex((c) => c.id === id);
  const after = [...pool.slice(at + 1), ...pool.slice(0, at)];
  return after.find((c) => solved[c.id] === undefined);
}

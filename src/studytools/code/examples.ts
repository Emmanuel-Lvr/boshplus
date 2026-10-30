import type { LanguageId } from './languages';

/** Short, complete programs to start from. The first example of each language is what "New" opens. */

export interface CodeFile {
  name: string;
  content: string;
}

export interface Example {
  id: string;
  language: LanguageId;
  title: string;
  /** One line on what it shows. */
  about: string;
  files: CodeFile[];
  /** Lines for input() / prompt(), so the example runs the moment it is opened. */
  input?: string;
}

export const EXAMPLES: readonly Example[] = [
  {
    id: 'py-hello',
    language: 'python',
    title: 'Hello, Python',
    about: 'Print a message and use a variable.',
    files: [{ name: 'main.py', content: '# A message and a variable\nname = "Scholar"\nprint("Hello,", name)\n\n# Python can do sums\nprint(12 * 3 + 4)\n' }],
  },
  {
    id: 'py-input',
    language: 'python',
    title: 'Ask a question',
    about: 'Read what the user types with input().',
    files: [{ name: 'main.py', content: 'name = input("What is your name? ")\nscore = int(input("What did you score? "))\n\nprint("Well done,", name)\nprint("You scored", score, "out of 100")\n' }],
    input: 'Amina\n78',
  },
  {
    id: 'py-loop',
    language: 'python',
    title: 'Repeat with a loop',
    about: 'Use for and if to check a list of marks.',
    files: [{ name: 'main.py', content: 'marks = [85, 42, 67, 91, 55]\n\nfor mark in marks:\n    if mark >= 50:\n        print(mark, "PASS")\n    else:\n        print(mark, "REVISE")\n' }],
  },
  {
    id: 'py-function',
    language: 'python',
    title: 'Write a function',
    about: 'Package some code so you can use it again.',
    files: [{ name: 'main.py', content: 'def average(numbers):\n    return sum(numbers) / len(numbers)\n\nprint(average([70, 80, 90]))\nprint(average([55, 61, 48]))\n' }],
  },
  {
    id: 'py-search',
    language: 'python',
    title: 'Binary search',
    about: 'The classic exam algorithm, step by step.',
    files: [
      {
        name: 'main.py',
        content:
          'def binary_search(items, target):\n    low = 0\n    high = len(items) - 1\n    while low <= high:\n        middle = (low + high) // 2\n        if items[middle] == target:\n            return middle\n        elif items[middle] < target:\n            low = middle + 1\n        else:\n            high = middle - 1\n    return -1\n\nmarks = [34, 45, 56, 67, 78, 89, 90]\nprint(binary_search(marks, 78))  # found at index 4\nprint(binary_search(marks, 50))  # -1 means not found\n',
      },
    ],
  },
  {
    id: 'js-hello',
    language: 'javascript',
    title: 'Hello, JavaScript',
    about: 'Print a message and use a variable.',
    files: [{ name: 'main.js', content: '// A message and a variable\nconst name = "Scholar";\nconsole.log("Hello,", name);\n\n// JavaScript can do sums\nconsole.log(12 * 3 + 4);\n' }],
  },
  {
    id: 'js-loop',
    language: 'javascript',
    title: 'Repeat with a loop',
    about: 'Use for and if to check a list of marks.',
    files: [{ name: 'main.js', content: 'const marks = [85, 42, 67, 91, 55];\n\nfor (const mark of marks) {\n  if (mark >= 50) {\n    console.log(mark, "PASS");\n  } else {\n    console.log(mark, "REVISE");\n  }\n}\n' }],
  },
  {
    id: 'js-function',
    language: 'javascript',
    title: 'Write a function',
    about: 'Package some code so you can use it again.',
    files: [{ name: 'main.js', content: 'function average(numbers) {\n  let total = 0;\n  for (const n of numbers) {\n    total = total + n;\n  }\n  return total / numbers.length;\n}\n\nconsole.log(average([70, 80, 90]));\nconsole.log(average([55, 61, 48]));\n' }],
  },
  {
    id: 'web-hello',
    language: 'web',
    title: 'My first web page',
    about: 'A heading, some text and a little style.',
    files: [
      {
        name: 'index.html',
        content:
          '<!DOCTYPE html>\n<html>\n<head>\n  <meta charset="UTF-8">\n  <title>My page</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>Hello, world!</h1>\n  <p>This is my first web page.</p>\n  <script src="script.js"></script>\n</body>\n</html>\n',
      },
      { name: 'style.css', content: 'body {\n  font-family: sans-serif;\n  margin: 20px;\n}\n\nh1 {\n  color: #3d5afe;\n}\n' },
      { name: 'script.js', content: '// JavaScript for the page goes here\nconsole.log("The page is ready");\n' },
    ],
  },
  {
    id: 'web-counter',
    language: 'web',
    title: 'A button that counts',
    about: 'JavaScript changing the page when you tap.',
    files: [
      {
        name: 'index.html',
        content:
          '<!DOCTYPE html>\n<html>\n<head>\n  <meta charset="UTF-8">\n  <title>Counter</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>Taps: <span id="count">0</span></h1>\n  <button id="tap">Tap me</button>\n  <script src="script.js"></script>\n</body>\n</html>\n',
      },
      {
        name: 'style.css',
        content: 'body {\n  font-family: sans-serif;\n  text-align: center;\n  margin-top: 40px;\n}\n\nbutton {\n  background: #22c55e;\n  color: white;\n  border: 0;\n  border-radius: 12px;\n  padding: 14px 24px;\n  font-size: 18px;\n}\n',
      },
      { name: 'script.js', content: 'let taps = 0;\n\ndocument.getElementById("tap").addEventListener("click", function () {\n  taps = taps + 1;\n  document.getElementById("count").textContent = taps;\n});\n' },
    ],
  },
  {
    id: 'c-hello',
    language: 'c',
    title: 'Hello, C',
    about: 'Print a message and do a sum.',
    files: [{ name: 'main.c', content: '#include <stdio.h>\n\nint main() {\n    int total = 12 * 3 + 4;\n\n    printf("Hello from C!\\n");\n    printf("12 * 3 + 4 = %d\\n", total);\n    return 0;\n}\n' }],
  },
  {
    id: 'c-input',
    language: 'c',
    title: 'Ask for numbers',
    about: 'Read two numbers with scanf and add them.',
    files: [
      {
        name: 'main.c',
        content: '#include <stdio.h>\n\nint main() {\n    int a, b;\n\n    printf("Enter two numbers: ");\n    scanf("%d %d", &a, &b);\n\n    printf("Sum = %d\\n", a + b);\n    return 0;\n}\n',
      },
    ],
    input: '12 30',
  },
  {
    id: 'c-loop',
    language: 'c',
    title: 'Repeat with a loop',
    about: 'Use for and if to check a list of marks.',
    files: [
      {
        name: 'main.c',
        content:
          '#include <stdio.h>\n\nint main() {\n    int marks[5] = {85, 42, 67, 91, 55};\n\n    for (int i = 0; i < 5; i++) {\n        if (marks[i] >= 50) {\n            printf("%d PASS\\n", marks[i]);\n        } else {\n            printf("%d REVISE\\n", marks[i]);\n        }\n    }\n    return 0;\n}\n',
      },
    ],
  },
  {
    id: 'c-function',
    language: 'c',
    title: 'Write a function',
    about: 'Package some code so you can use it again.',
    files: [
      {
        name: 'main.c',
        content:
          '#include <stdio.h>\n\ndouble average(int a, int b, int c) {\n    return (a + b + c) / 3.0;\n}\n\nint main() {\n    printf("%.2f\\n", average(70, 80, 90));\n    printf("%.2f\\n", average(55, 61, 48));\n    return 0;\n}\n',
      },
    ],
  },
  {
    id: 'cpp-hello',
    language: 'cpp',
    title: 'Hello, C++',
    about: 'Print a message and do a sum.',
    files: [{ name: 'main.cpp', content: '#include <iostream>\nusing namespace std;\n\nint main() {\n    int total = 12 * 3 + 4;\n\n    cout << "Hello from C++!" << endl;\n    cout << "12 * 3 + 4 = " << total << endl;\n    return 0;\n}\n' }],
  },
  {
    id: 'cpp-input',
    language: 'cpp',
    title: 'Ask for numbers',
    about: 'Read two numbers with cin and add them.',
    files: [
      {
        name: 'main.cpp',
        content: '#include <iostream>\nusing namespace std;\n\nint main() {\n    int a, b;\n\n    cout << "Enter two numbers: ";\n    cin >> a >> b;\n\n    cout << "Sum = " << a + b << endl;\n    return 0;\n}\n',
      },
    ],
    input: '12 30',
  },
  {
    id: 'cpp-loop',
    language: 'cpp',
    title: 'Repeat with a loop',
    about: 'Use for and if to check a list of marks.',
    files: [
      {
        name: 'main.cpp',
        content:
          '#include <iostream>\nusing namespace std;\n\nint main() {\n    int marks[5] = {85, 42, 67, 91, 55};\n\n    for (int i = 0; i < 5; i++) {\n        if (marks[i] >= 50) {\n            cout << marks[i] << " PASS" << endl;\n        } else {\n            cout << marks[i] << " REVISE" << endl;\n        }\n    }\n    return 0;\n}\n',
      },
    ],
  },
  {
    id: 'cpp-array',
    language: 'cpp',
    title: 'Store and show values',
    about: 'Fill an array with a loop, then print it.',
    files: [
      {
        name: 'main.cpp',
        content:
          '#include <iostream>\nusing namespace std;\n\nint main() {\n    int arr[5];\n\n    // Store values\n    for (int i = 0; i < 5; i++) {\n        arr[i] = (i + 1) * 10;\n    }\n\n    // Display values\n    for (int i = 0; i < 5; i++) {\n        cout << arr[i] << " ";\n    }\n    cout << endl;\n\n    return 0;\n}\n',
      },
    ],
  },
  {
    id: 'cpp-function',
    language: 'cpp',
    title: 'Find the largest',
    about: 'A function that searches an array.',
    files: [
      {
        name: 'main.cpp',
        content:
          '#include <iostream>\nusing namespace std;\n\nint largest(int numbers[], int count) {\n    int best = numbers[0];\n    for (int i = 1; i < count; i++) {\n        if (numbers[i] > best) {\n            best = numbers[i];\n        }\n    }\n    return best;\n}\n\nint main() {\n    int marks[5] = {34, 78, 56, 91, 67};\n    cout << "Largest: " << largest(marks, 5) << endl;\n    return 0;\n}\n',
      },
    ],
  },
  {
    id: 'sql-select',
    language: 'sql',
    title: 'Your first table',
    about: 'Create a table, add rows and ask a question with SELECT.',
    files: [
      {
        name: 'query.sql',
        content:
          "CREATE TABLE students (\n  id INTEGER PRIMARY KEY,\n  name TEXT,\n  mark INTEGER\n);\n\nINSERT INTO students (name, mark) VALUES\n  ('Amina', 78),\n  ('Tabi', 64),\n  ('Neba', 91),\n  ('Fon', 45);\n\n-- Who passed (50 or more)? Best mark first.\nSELECT name, mark\nFROM students\nWHERE mark >= 50\nORDER BY mark DESC;\n",
      },
    ],
  },
  {
    id: 'sql-aggregate',
    language: 'sql',
    title: 'Count, average and group',
    about: 'Summarise a table with COUNT, AVG and GROUP BY.',
    files: [
      {
        name: 'query.sql',
        content:
          "CREATE TABLE results (\n  student TEXT,\n  subject TEXT,\n  mark INTEGER\n);\n\nINSERT INTO results VALUES\n  ('Amina', 'Maths', 78),\n  ('Amina', 'Physics', 66),\n  ('Tabi', 'Maths', 54),\n  ('Tabi', 'Physics', 71),\n  ('Neba', 'Maths', 91),\n  ('Neba', 'Physics', 83);\n\nSELECT subject,\n       COUNT(*) AS entries,\n       ROUND(AVG(mark), 1) AS average\nFROM results\nGROUP BY subject;\n",
      },
    ],
  },
  {
    id: 'sql-join',
    language: 'sql',
    title: 'Join two tables',
    about: 'Bring data from two tables together with JOIN.',
    files: [
      {
        name: 'query.sql',
        content:
          "CREATE TABLE classes (\n  id INTEGER PRIMARY KEY,\n  title TEXT\n);\n\nCREATE TABLE students (\n  id INTEGER PRIMARY KEY,\n  name TEXT,\n  class_id INTEGER\n);\n\nINSERT INTO classes VALUES (1, 'Lower Sixth'), (2, 'Upper Sixth');\nINSERT INTO students VALUES\n  (1, 'Amina', 1),\n  (2, 'Tabi', 2),\n  (3, 'Neba', 1);\n\nSELECT students.name, classes.title\nFROM students\nJOIN classes ON classes.id = students.class_id\nORDER BY classes.title, students.name;\n",
      },
    ],
  },
];

export const getExample = (id: string): Example | undefined => EXAMPLES.find((e) => e.id === id);

export const examplesFor = (language: LanguageId): Example[] => EXAMPLES.filter((e) => e.language === language);

/** What a new program of a language starts with. */
export const starterFor = (language: LanguageId): Example => examplesFor(language)[0];

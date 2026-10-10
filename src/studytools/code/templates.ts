import type { LanguageId } from './languages';

/** Starter projects for every language: what "Start with a template" lists. */

export type TemplateTopic = 'fundamentals' | 'control' | 'functions' | 'algorithms';

export interface CodeFile {
  name: string;
  content: string;
}

export interface Template {
  id: string;
  language: LanguageId;
  title: string;
  subtitle: string;
  /** The small pill beside the title ("Beginner · 2 mins"). */
  tag: string;
  /** Material Symbols name. */
  icon: string;
  description: string;
  topic: TemplateTopic;
  files: CodeFile[];
  /** What the program reads with `input()`, so it runs the moment it is opened. */
  stdin?: string;
}

const t = (x: Template): Template => x;

export const TEMPLATES: readonly Template[] = [
  /* ------------------------------------------------------------ Python */
  t({
    id: 'py-blank',
    language: 'python',
    title: 'Blank Project',
    subtitle: 'Start from scratch',
    tag: 'Empty File',
    icon: 'note_add',
    description: 'A clean, empty main.py file ready for your custom logic and exploratory algorithms.',
    topic: 'fundamentals',
    files: [{ name: 'main.py', content: '# Write your Python code here\nprint("Hello from BoshPlus!")\n' }],
  }),
  t({
    id: 'py-hello',
    language: 'python',
    title: 'Hello World',
    subtitle: 'First steps',
    tag: 'Beginner · 2 mins',
    icon: 'auto_awesome',
    description: 'Basic print statements, string concatenation, variable storage, and formatted f-strings.',
    topic: 'fundamentals',
    files: [{ name: 'hello.py', content: '# Welcome to BoshPlus Playground!\nstudent_name = "Scholar"\nprint(f"Hello, {student_name}!")\n' }],
  }),
  t({
    id: 'py-input',
    language: 'python',
    title: 'User Input & Variables',
    subtitle: 'Interactive STDIN',
    tag: 'STDIN Ready · Paper 2',
    icon: 'keyboard',
    description: 'Read user input from the console, type-cast integers, and calculate dynamic evaluation outputs.',
    topic: 'fundamentals',
    files: [{ name: 'stdin_calc.py', content: 'name = input("Enter your name: ")\nscore = int(input("Enter mock score: "))\nprint(f"{name} scored {score}%")\n' }],
    stdin: 'Amina\n78',
  }),
  t({
    id: 'py-loops',
    language: 'python',
    title: 'Conditions & Loops',
    subtitle: 'Flow control',
    tag: 'Control Flow',
    icon: 'call_split',
    description: 'If-elif-else branching and for/while iterations with accumulator counters and inline conditions.',
    topic: 'control',
    files: [
      {
        name: 'grades_loop.py',
        content: 'scores = [85, 92, 78, 64]\n\nfor s in scores:\n    status = "PASS" if s >= 70 else "REVISE"\n    print(f"Score {s}: {status}")\n',
      },
    ],
  }),
  t({
    id: 'py-functions',
    language: 'python',
    title: 'Functions & Return Values',
    subtitle: 'Modular code',
    tag: 'Core Modular',
    icon: 'functions',
    description: 'Defining reusable functions with positional arguments, docstrings, and returned calculations.',
    topic: 'functions',
    files: [
      {
        name: 'modular_gpa.py',
        content:
          'def calculate_gpa(grades):\n    """Average of a list of grade points."""\n    return sum(grades) / len(grades)\n\nprint(round(calculate_gpa([3.8, 4.0, 3.5]), 2))\n',
      },
    ],
  }),
  t({
    id: 'py-search',
    language: 'python',
    title: 'Binary & Linear Search',
    subtitle: 'GCE exam classic',
    tag: 'GCE A-Level',
    icon: 'manage_search',
    description: 'The standard binary search taught for Cambridge and Cameroon GCE Board computer science papers.',
    topic: 'algorithms',
    files: [
      {
        name: 'binary_search.py',
        content:
          'def binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if arr[mid] == target:\n            return mid\n        elif arr[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n\nmarks = [34, 45, 56, 67, 78, 89, 90]\nprint(binary_search(marks, 78))  # found at index 4\nprint(binary_search(marks, 50))  # -1 means not found\n',
      },
    ],
  }),

  /* ------------------------------------------------------------ JavaScript */
  t({
    id: 'js-blank',
    language: 'javascript',
    title: 'Blank Project',
    subtitle: 'Start from scratch',
    tag: 'Empty File',
    icon: 'note_add',
    description: 'An empty main.js with a console.log, ready for your own code.',
    topic: 'fundamentals',
    files: [{ name: 'main.js', content: '// Write your JavaScript here\nconsole.log("Hello from BoshPlus!");\n' }],
  }),
  t({
    id: 'js-hello',
    language: 'javascript',
    title: 'Hello World',
    subtitle: 'First steps',
    tag: 'Beginner · 2 mins',
    icon: 'auto_awesome',
    description: 'Variables with const and let, template strings, and printing to the console.',
    topic: 'fundamentals',
    files: [{ name: 'hello.js', content: 'const studentName = "Scholar";\nlet streak = 3;\nstreak += 1;\nconsole.log(`Hello, ${studentName}! Streak: ${streak} days`);\n' }],
  }),
  t({
    id: 'js-loops',
    language: 'javascript',
    title: 'Conditions & Loops',
    subtitle: 'Flow control',
    tag: 'Control Flow',
    icon: 'call_split',
    description: 'if / else branching and for-of loops over an array of scores.',
    topic: 'control',
    files: [
      {
        name: 'grades_loop.js',
        content: 'const scores = [85, 92, 78, 64];\n\nfor (const s of scores) {\n  const status = s >= 70 ? "PASS" : "REVISE";\n  console.log(`Score ${s}: ${status}`);\n}\n',
      },
    ],
  }),
  t({
    id: 'js-functions',
    language: 'javascript',
    title: 'Functions & Arrays',
    subtitle: 'Modular code',
    tag: 'Core Modular',
    icon: 'functions',
    description: 'Arrow functions with return values, and map, filter and reduce on an array.',
    topic: 'functions',
    files: [
      {
        name: 'arrays.js',
        content:
          'const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;\n\nconst marks = [34, 78, 56, 91, 67];\nconst passed = marks.filter((m) => m >= 50);\n\nconsole.log("Passed:", passed);\nconsole.log("Average:", average(marks).toFixed(1));\nconsole.log("Doubled:", marks.map((m) => m * 2));\n',
      },
    ],
  }),
  t({
    id: 'js-search',
    language: 'javascript',
    title: 'Binary Search',
    subtitle: 'GCE exam classic',
    tag: 'GCE A-Level',
    icon: 'manage_search',
    description: 'Binary search on a sorted array, the same algorithm as the Python version.',
    topic: 'algorithms',
    files: [
      {
        name: 'binary_search.js',
        content:
          'function binarySearch(arr, target) {\n  let low = 0;\n  let high = arr.length - 1;\n  while (low <= high) {\n    const mid = Math.floor((low + high) / 2);\n    if (arr[mid] === target) return mid;\n    if (arr[mid] < target) low = mid + 1;\n    else high = mid - 1;\n  }\n  return -1;\n}\n\nconst marks = [34, 45, 56, 67, 78, 89, 90];\nconsole.log(binarySearch(marks, 78)); // 4\nconsole.log(binarySearch(marks, 50)); // -1\n',
      },
    ],
  }),

  /* ------------------------------------------------------------ Web */
  t({
    id: 'web-starter',
    language: 'web',
    title: 'HTML Starter',
    subtitle: 'Semantic HTML5 skeleton',
    tag: 'HTML5',
    icon: 'html',
    description: 'A semantic HTML5 skeleton with a viewport meta tag, linked to an empty stylesheet and script.',
    topic: 'fundamentals',
    files: [
      {
        name: 'index.html',
        content:
          '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>My First Website</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <header>\n    <h1>My First Website</h1>\n  </header>\n  <main>\n    <p>Hello from BoshPlus! Edit this page and press Run.</p>\n  </main>\n  <script src="script.js"></script>\n</body>\n</html>\n',
      },
      { name: 'style.css', content: '/* Your styles go here */\nbody {\n  font-family: sans-serif;\n  margin: 16px;\n}\n' },
      { name: 'script.js', content: '// Your JavaScript goes here\nconsole.log("Page loaded");\n' },
    ],
  }),
  t({
    id: 'web-css',
    language: 'web',
    title: 'HTML + Modern CSS',
    subtitle: 'Flexbox, variables & responsive',
    tag: 'CSS3',
    icon: 'css',
    description: 'CSS variables, a flexbox card layout and a mobile-first design you can restyle.',
    topic: 'control',
    files: [
      {
        name: 'index.html',
        content:
          '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Subject Cards</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>My Subjects</h1>\n  <div class="cards">\n    <div class="card"><h2>Maths</h2><p>Pure with Mechanics</p></div>\n    <div class="card"><h2>Physics</h2><p>Waves &amp; Optics</p></div>\n    <div class="card"><h2>Computer Science</h2><p>Paper 2</p></div>\n  </div>\n</body>\n</html>\n',
      },
      {
        name: 'style.css',
        content:
          ':root {\n  --brand: #3d5afe;\n  --soft: #eef1ff;\n}\n\nbody {\n  font-family: sans-serif;\n  margin: 16px;\n  color: #1b1b2f;\n}\n\n.cards {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 12px;\n}\n\n.card {\n  flex: 1 1 140px;\n  background: var(--soft);\n  border-left: 6px solid var(--brand);\n  border-radius: 12px;\n  padding: 12px 16px;\n}\n\n.card h2 {\n  margin: 0 0 4px;\n  font-size: 18px;\n}\n',
      },
      { name: 'script.js', content: '' },
    ],
  }),
  t({
    id: 'web-dom',
    language: 'web',
    title: 'HTML + CSS + JS (DOM Sandbox)',
    subtitle: 'Events & dynamic nodes',
    tag: 'DOM',
    icon: 'code',
    description: 'A study tracker card with an event listener that changes the page when you tap the button.',
    topic: 'algorithms',
    files: [
      {
        name: 'index.html',
        content:
          '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Study Tracker</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <div class="study-card">\n    <h2>Study Tracker</h2>\n    <div class="formula-box">F = m · a</div>\n    <p>Concepts mastered: <strong id="count">0</strong></p>\n    <button id="counter-btn">+ Master a concept</button>\n  </div>\n  <script src="script.js"></script>\n</body>\n</html>\n',
      },
      {
        name: 'style.css',
        content:
          'body {\n  font-family: sans-serif;\n  background: #eef1ff;\n  display: flex;\n  justify-content: center;\n  padding: 24px;\n}\n\n.study-card {\n  background: white;\n  border-radius: 16px;\n  padding: 20px;\n  width: 100%;\n  max-width: 320px;\n  box-shadow: 0 4px 0 #c9d0ff;\n}\n\n.formula-box {\n  background: #f4f6ff;\n  border-radius: 12px;\n  padding: 16px;\n  font-size: 24px;\n  font-weight: bold;\n  text-align: center;\n}\n\nbutton {\n  background: #22c55e;\n  color: white;\n  border: 0;\n  border-radius: 12px;\n  padding: 12px 16px;\n  font-weight: bold;\n  font-size: 16px;\n}\n',
      },
      {
        name: 'script.js',
        content:
          'let mastered = 0;\n\nfunction addScore() {\n  mastered += 1;\n  document.getElementById("count").textContent = mastered;\n  console.log("Concepts mastered:", mastered);\n}\n\ndocument.getElementById("counter-btn").addEventListener("click", addScore);\n',
      },
    ],
  }),

  /* ------------------------------------------------------------ Editor-only languages */
  t({
    id: 'cpp-hello',
    language: 'cpp',
    title: 'Hello World',
    subtitle: 'First steps',
    tag: 'Beginner · 2 mins',
    icon: 'auto_awesome',
    description: 'A first C++ program: headers, main() and printing with cout.',
    topic: 'fundamentals',
    files: [{ name: 'main.cpp', content: '#include <iostream>\nusing namespace std;\n\nint main() {\n    string name = "Scholar";\n    cout << "Hello, " << name << "!" << endl;\n    return 0;\n}\n' }],
  }),
  t({
    id: 'cpp-loops',
    language: 'cpp',
    title: 'Loops & Arrays',
    subtitle: 'Flow control',
    tag: 'Control Flow',
    icon: 'call_split',
    description: 'A for loop over an array of scores with an if / else.',
    topic: 'control',
    files: [
      {
        name: 'loops.cpp',
        content:
          '#include <iostream>\nusing namespace std;\n\nint main() {\n    int scores[] = {85, 92, 78, 64};\n    for (int s : scores) {\n        if (s >= 70) cout << s << ": PASS" << endl;\n        else cout << s << ": REVISE" << endl;\n    }\n    return 0;\n}\n',
      },
    ],
  }),
  t({
    id: 'java-hello',
    language: 'java',
    title: 'Hello World',
    subtitle: 'First steps',
    tag: 'Beginner · 2 mins',
    icon: 'auto_awesome',
    description: 'A first Java program: a class with a main method.',
    topic: 'fundamentals',
    files: [{ name: 'Main.java', content: 'public class Main {\n    public static void main(String[] args) {\n        String name = "Scholar";\n        System.out.println("Hello, " + name + "!");\n    }\n}\n' }],
  }),
  t({
    id: 'java-class',
    language: 'java',
    title: 'A Simple Class',
    subtitle: 'Object-oriented basics',
    tag: 'OOP',
    icon: 'category',
    description: 'A class with fields, a constructor and a method, then an object made from it.',
    topic: 'functions',
    files: [
      {
        name: 'Student.java',
        content:
          'public class Student {\n    private String name;\n    private int score;\n\n    public Student(String name, int score) {\n        this.name = name;\n        this.score = score;\n    }\n\n    public String describe() {\n        return name + " scored " + score + "%";\n    }\n\n    public static void main(String[] args) {\n        Student s = new Student("Amina", 78);\n        System.out.println(s.describe());\n    }\n}\n',
      },
    ],
  }),
  t({
    id: 'sql-select',
    language: 'sql',
    title: 'Create & Query a Table',
    subtitle: 'Relational basics',
    tag: 'GCE Paper 2',
    icon: 'table_chart',
    description: 'CREATE TABLE, INSERT rows and a SELECT with WHERE and ORDER BY.',
    topic: 'fundamentals',
    files: [
      {
        name: 'query.sql',
        content:
          "CREATE TABLE students (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL,\n  score INTEGER\n);\n\nINSERT INTO students (name, score) VALUES\n  ('Amina', 78),\n  ('Tabi', 64),\n  ('Neba', 91);\n\nSELECT name, score\nFROM students\nWHERE score >= 70\nORDER BY score DESC;\n",
      },
    ],
  }),
  t({
    id: 'csharp-hello',
    language: 'csharp',
    title: 'Hello World',
    subtitle: 'First steps',
    tag: 'Beginner · 2 mins',
    icon: 'auto_awesome',
    description: 'A first C# program with top-level statements.',
    topic: 'fundamentals',
    files: [{ name: 'Program.cs', content: 'string name = "Scholar";\nConsole.WriteLine($"Hello, {name}!");\n' }],
  }),
  t({
    id: 'rust-hello',
    language: 'rust-go',
    title: 'Hello World (Rust)',
    subtitle: 'First steps',
    tag: 'Beginner · 2 mins',
    icon: 'auto_awesome',
    description: 'A first Rust program: fn main and println!.',
    topic: 'fundamentals',
    files: [{ name: 'main.rs', content: 'fn main() {\n    let name = "Scholar";\n    println!("Hello, {}!", name);\n}\n' }],
  }),
  t({
    id: 'bash-hello',
    language: 'bash',
    title: 'Hello Script',
    subtitle: 'First steps',
    tag: 'Beginner · 2 mins',
    icon: 'terminal',
    description: 'Variables, echo and a for loop in a shell script.',
    topic: 'fundamentals',
    files: [{ name: 'script.sh', content: '#!/bin/bash\nname="Scholar"\necho "Hello, $name!"\n\nfor i in 1 2 3; do\n  echo "Lesson $i done"\ndone\n' }],
  }),
];

export const TEMPLATE_TOPICS: { id: TemplateTopic | 'all'; label: string }[] = [
  { id: 'all', label: 'All Templates' },
  { id: 'fundamentals', label: 'Fundamentals' },
  { id: 'control', label: 'Control Flow' },
  { id: 'functions', label: 'Functions' },
  { id: 'algorithms', label: 'Algorithms' },
];

export const templatesFor = (language: LanguageId): Template[] => TEMPLATES.filter((x) => x.language === language);

export const getTemplate = (id: string): Template | undefined => TEMPLATES.find((x) => x.id === id);

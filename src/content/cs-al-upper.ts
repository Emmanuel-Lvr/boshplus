import { questions } from './author';
import type { Lesson, Unit } from './types';

/**
 * GCE Advanced Level Computer Science, Upper Sixth (modules 8 to 11 of the Ministry of Secondary Education syllabus, August 2020;
 * see docs/gce-syllabuses/official/A0795-computer-science-digest.txt). Written from that syllabus: a subject teacher should review
 * every lesson and question before it reaches students.
 */

const C81 = 'cs-al-8-1';
const C82 = 'cs-al-8-2';
const C91 = 'cs-al-9-1';
const C101 = 'cs-al-10-1';
const C102 = 'cs-al-10-2';
const C111 = 'cs-al-11-1';
const C112 = 'cs-al-11-2';
const C113 = 'cs-al-11-3';

/* ------------------------------------------------------------------ Module 8 */

const cpu: Lesson = {
  id: C81,
  title: 'The CPU and the Fetch-Decode-Execute Cycle',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'The **CPU** (central processing unit) carries out the instructions of a program. It has the **ALU** (arithmetic and logic unit) for calculations and comparisons, the **control unit** that directs everything, and **registers**, tiny very fast stores inside the CPU. A **system clock** keeps everything in step.' },
    { type: 'formula', title: 'Important registers', lines: ['PC (program counter): address of the next instruction', 'MAR (memory address register): the address being read or written', 'MDR (memory data register): the data just read or about to be written', 'CIR (current instruction register): the instruction being decoded', 'ACC (accumulator): holds the results of the ALU'] },
    { type: 'formula', title: 'The fetch-decode-execute cycle', lines: ['Fetch: the address in the PC is copied to the MAR; the instruction is read into the MDR and then the CIR; the PC goes up by one', 'Decode: the control unit works out what the instruction means', 'Execute: the instruction is carried out, for example the ALU adds two numbers'] },
    { type: 'formula', title: 'Architectures', lines: ['Von Neumann: program and data share the same memory (the stored program concept)', 'Harvard: separate memories for instructions and data', 'RISC: few simple instructions, each fast; pipelining works well', 'CISC: many complex instructions, so programs are shorter', 'Flynn’s classes: SISD, SIMD, MISD, MIMD (single or multiple instructions and data)'] },
    { type: 'formula', title: 'Memory hierarchy (fastest and smallest first)', lines: ['Registers → cache → RAM → hard disk and other backing storage', 'RAM: volatile, working memory (DRAM is cheaper; SRAM is faster and used for cache)', 'ROM: non-volatile, holds start-up instructions'] },
    { type: 'takeaway', text: '**Pipelining** lets the CPU fetch the next instruction while it decodes and executes others, like an assembly line. Performance depends on clock speed, number of cores, cache size and bus width.' },
    { type: 'check', prompt: 'Which register holds the address of the next instruction to fetch?', options: ['ACC', 'MDR', 'PC', 'CIR'], correct: 2, right: 'Correct! The program counter points to the next instruction.', wrong: 'The accumulator holds results and the MDR holds data. The program counter holds the next address.' },
  ],
  questions: questions(C81, [
    ['Which part of the CPU performs arithmetic and comparisons?', ['Control unit', 'ALU', 'Cache', 'Clock'], 1, 'The ALU does calculations and logic.', 'Arithmetic and logic unit.'],
    ['In the fetch stage, the address in the PC is first copied to the:', ['ACC', 'CIR', 'MAR', 'ALU'], 2, 'The MAR holds the address used to read memory.', 'Memory address.'],
    ['A computer that keeps instructions and data in the same memory follows the:', ['Harvard architecture', 'Von Neumann architecture', 'RISC rule', 'CISC rule'], 1, 'The stored program concept is Von Neumann.', 'Stored program.'],
    ['Which memory is fastest?', ['Hard disk', 'RAM', 'Registers', 'DVD'], 2, 'Registers are inside the CPU and are the fastest.', 'Closest to the ALU.'],
    ['RISC processors are designed with:', ['Many complex instructions', 'A small set of simple instructions', 'No registers', 'No clock'], 1, 'RISC uses few, simple instructions.', 'R is for reduced.'],
    ['Which of these is non-volatile?', ['RAM', 'Cache', 'ROM', 'Registers'], 2, 'ROM keeps its contents when the power is off.', 'It keeps the start-up program.'],
  ]),
};

const binaryLogic: Lesson = {
  id: C82,
  title: 'Binary Arithmetic and Logic Gates',
  minutes: 9,
  xp: 60,
  blocks: [
    { type: 'text', text: 'A computer stores everything as **binary** digits (bits). Programmers also use **octal** (base 8) and **hexadecimal** (base 16) because they are shorter to write.' },
    { type: 'example', title: 'Denary to binary', question: 'Convert 45 to binary', steps: ['Place values: 128, 64, 32, 16, 8, 4, 2, 1', '45 = 32 + 8 + 4 + 1', 'Put 1 under 32, 8, 4 and 1 and 0 elsewhere: 00101101'], answer: '101101 (or 00101101 in 8 bits)' },
    { type: 'formula', title: 'Hexadecimal', lines: ['Digits 0 to 9 and A = 10, B = 11, C = 12, D = 13, E = 14, F = 15', 'One hex digit = four bits', '2F in hex = 2 × 16 + 15 = 47', 'Binary 1111 0000 = F0 in hex'] },
    { type: 'definition', term: 'Two’s complement', text: 'Negative whole numbers are stored using **two’s complement**: write the positive number in binary, **invert** every bit, then **add 1**. In 8 bits, 5 = 00000101, inverted = 11111010, plus 1 = 11111011, so −5 = 11111011.' },
    { type: 'formula', title: 'Logic gates (output for inputs A and B)', lines: ['NOT: flips the input', 'AND: 1 only if both inputs are 1', 'OR: 1 if at least one input is 1', 'NAND: the opposite of AND (0 only when both are 1)', 'NOR: the opposite of OR (1 only when both are 0)', 'XOR: 1 if the inputs are different'] },
    { type: 'formula', title: 'Boolean rules and circuits', lines: ['De Morgan: NOT(A AND B) = (NOT A) OR (NOT B)', 'De Morgan: NOT(A OR B) = (NOT A) AND (NOT B)', 'Half adder: Sum = A XOR B, Carry = A AND B', 'Full adder adds a carry-in too', 'Flip-flop (SR, JK): stores one bit', 'Karnaugh maps simplify Boolean expressions'] },
    { type: 'takeaway', text: 'NAND and NOR are **universal gates**: any other gate can be built from NAND gates alone (or NOR alone).' },
    { type: 'check', prompt: 'What is the binary number 1011 in denary?', options: ['9', '10', '11', '13'], correct: 2, right: 'Correct! 8 + 0 + 2 + 1 = 11.', wrong: 'Add the place values where there is a 1: 8 + 2 + 1 = 11.' },
  ],
  questions: questions(C82, [
    ['Convert the binary number 1100 to denary.', ['10', '11', '12', '14'], 2, '8 + 4 = 12.', 'Add place values 8 and 4.'],
    ['Convert 13 to binary.', ['1011', '1101', '1110', '1001'], 1, '13 = 8 + 4 + 1, so 1101.', 'Use 8, 4, 2, 1.'],
    ['What is hexadecimal B in denary?', ['9', '10', '11', '12'], 2, 'A = 10, so B = 11.', 'A is 10.'],
    ['In 8-bit two’s complement, −1 is stored as:', ['10000001', '11111110', '11111111', '00000001'], 2, '1 = 00000001; inverted 11111110; add 1 gives 11111111.', 'Invert and add 1.'],
    ['The output of an AND gate is 1 only when:', ['Either input is 1', 'Both inputs are 1', 'Both inputs are 0', 'The inputs are different'], 1, 'AND needs both inputs to be 1.', 'And means both.'],
    ['In a half adder, the Sum output is:', ['A AND B', 'A XOR B', 'A OR B', 'NOT A'], 1, 'Sum is A XOR B and the carry is A AND B.', 'Sum is 1 when the bits differ.'],
  ]),
};

/* ------------------------------------------------------------------ Module 9 */

const infoSystems: Lesson = {
  id: C91,
  title: 'Information Systems and Data Flow Diagrams',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'An **information system (IS)** collects, stores, processes and shares data to give useful information to an organisation. Its parts are **people, data, hardware, software and procedures**.' },
    { type: 'formula', title: 'Types of information system', lines: ['TPS: transaction processing system, records daily transactions (sales, withdrawals)', 'MIS: management information system, reports for managers', 'DSS: decision support system, helps choose between options', 'EIS: executive information system, summaries for top managers', 'HIS: hospital information system; GIS: geographic information system (maps)'] },
    { type: 'formula', title: 'Levels of management', lines: ['Operational: daily tasks (supervisors, cashiers) → TPS', 'Tactical (middle): plans for months → MIS, DSS', 'Strategic (top): long-term goals → EIS'] },
    { type: 'formula', title: 'Data flow diagram symbols', lines: ['Process: a rounded box or circle that changes data', 'Data store: two parallel lines, where data is kept', 'External entity: a square, a person or system outside', 'Data flow: an arrow showing data moving'] },
    { type: 'formula', title: 'Developing an IS', lines: ['Study the existing system → find the problem → design the new system → build it → test → implement → maintain', 'Example systems: school marks, a library, a pharmacy stock list'] },
    { type: 'takeaway', text: 'A **GIS** stores data on layers of a map (roads, rivers, schools) and lets you query it, for example to find the nearest health centre.' },
    { type: 'check', prompt: 'Which system records every sale a shop makes during the day?', options: ['EIS', 'DSS', 'TPS', 'GIS'], correct: 2, right: 'Correct! A TPS handles day-to-day transactions.', wrong: 'Recording daily sales is the job of the transaction processing system.' },
  ],
  questions: questions(C91, [
    ['Which of these is NOT a part of an information system?', ['People', 'Data', 'Procedures', 'Weather'], 3, 'The five parts are people, data, hardware, software and procedures.', 'Which one is unrelated?'],
    ['A system that helps a manager choose between several options is a:', ['TPS', 'DSS', 'GIS', 'Bus'], 1, 'DSS stands for decision support system.', 'Decision.'],
    ['In a data flow diagram, an arrow shows:', ['A process', 'A data store', 'A data flow', 'An external entity'], 2, 'Arrows show how data moves.', 'Flow.'],
    ['Top managers who plan the long-term direction of a company work at the:', ['Operational level', 'Tactical level', 'Strategic level', 'Technical level'], 2, 'Long-term planning is the strategic level.', 'Long-term.'],
    ['Which system uses layers of maps?', ['GIS', 'MIS', 'TPS', 'RDBMS'], 0, 'A geographic information system stores map layers.', 'G for geographic.'],
    ['A school wants to computerise its marks. What is done first?', ['Test the system', 'Study the existing system and the problem', 'Train the users', 'Buy the hardware'], 1, 'Analysis of the current system comes first.', 'Understand before building.'],
  ]),
};

/* ------------------------------------------------------------------ Module 10 */

const relational: Lesson = {
  id: C101,
  title: 'Relational Databases and Normalisation',
  minutes: 9,
  xp: 60,
  blocks: [
    { type: 'text', text: 'A **database** is an organised collection of data. In a **relational database** the data is kept in linked **tables**. A table has **fields** (columns, also called attributes) and **records** (rows, also called tuples).' },
    { type: 'formula', title: 'Keys', lines: ['Primary key: a field that uniquely identifies each record', 'Foreign key: a field that holds the primary key of another table, linking them', 'Secondary key: a field used to search or sort', 'Referential integrity: every foreign key must match an existing primary key'] },
    { type: 'formula', title: 'Relationships', lines: ['One-to-one: one person has one passport', 'One-to-many: one class has many students', 'Many-to-many: students and subjects; split with a link table'] },
    { type: 'definition', term: 'Normalisation', text: '**Normalisation** organises tables to remove repeated data and the **anomalies** it causes (update, insertion and deletion problems).' },
    { type: 'formula', title: 'Normal forms', lines: ['1NF: every cell holds one value; no repeating groups; each row is unique', '2NF: in 1NF and no partial dependency (every non-key field depends on the whole key)', '3NF: in 2NF and no transitive dependency (a non-key field must not depend on another non-key field)', 'BCNF: every determinant is a candidate key'] },
    { type: 'example', title: 'Spotting a partial dependency', question: 'OrderLine(OrderID, ProductID, ProductName, Quantity) has the key (OrderID, ProductID). Which normal form is broken?', steps: ['ProductName depends only on ProductID, which is part of the key', 'That is a partial dependency, so the table is not in 2NF', 'Fix: move ProductID and ProductName into a Product table'], answer: 'Second normal form (2NF)' },
    { type: 'takeaway', text: 'An **entity-relationship diagram (ERD)** shows entities, their attributes and the relationships between them. Design on paper first, then build the tables.' },
    { type: 'check', prompt: 'Which key links a table to the primary key of another table?', options: ['Foreign key', 'Secondary key', 'Candidate key', 'Alternate key'], correct: 0, right: 'Correct! A foreign key points to a primary key elsewhere.', wrong: 'The field in one table that matches the primary key of another is the foreign key.' },
  ],
  questions: questions(C101, [
    ['A field that uniquely identifies every record is the:', ['Foreign key', 'Primary key', 'Index', 'Join'], 1, 'The primary key is unique for each record.', 'Unique.'],
    ['One class has many students. This relationship is:', ['One-to-one', 'One-to-many', 'Many-to-many', 'None'], 1, 'One class, many students.', 'One to many.'],
    ['A table where one cell holds “Maths, Physics, Biology” breaks which normal form?', ['1NF', '2NF', '3NF', 'BCNF'], 0, '1NF needs a single value in each cell.', 'More than one value in a cell.'],
    ['A table has a field that depends on another non-key field. It breaks:', ['1NF', '2NF', '3NF', 'Nothing'], 2, 'That is a transitive dependency, which 3NF removes.', 'Transitive.'],
    ['Many students take many subjects. The usual solution is to:', ['Add more fields', 'Create a link table between them', 'Delete one table', 'Use one big table'], 1, 'A link table turns it into two one-to-many relationships.', 'A table in the middle.'],
    ['Referential integrity means that:', ['Every table has a name', 'Every foreign key matches an existing primary key', 'No data is repeated', 'Every field is numeric'], 1, 'It stops links pointing to records that do not exist.', 'Links must be valid.'],
  ]),
};

const sql: Lesson = {
  id: C102,
  title: 'SQL: Creating, Changing and Querying Data',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: '**SQL** (Structured Query Language) is the standard language for working with relational databases. It is a **declarative** language: you say what you want, not how to get it.' },
    { type: 'formula', title: 'Creating and changing', lines: ['CREATE TABLE student (id INT PRIMARY KEY, name TEXT, mark INT);', "INSERT INTO student VALUES (1, 'Ada', 72);", 'UPDATE student SET mark = 80 WHERE id = 1;', 'DELETE FROM student WHERE id = 1;'] },
    { type: 'formula', title: 'Querying', lines: ['SELECT name, mark FROM student;', 'SELECT * FROM student WHERE mark >= 50 ORDER BY mark DESC;', 'SELECT COUNT(*), AVG(mark) FROM student;', 'SELECT class, AVG(mark) FROM student GROUP BY class;'] },
    { type: 'formula', title: 'Joining tables', lines: ['SELECT student.name, class.title', 'FROM student INNER JOIN class ON student.class_id = class.id;', 'INNER JOIN: only rows that match in both tables', 'LEFT OUTER JOIN: all rows from the left table, matched or not'] },
    { type: 'example', title: 'Reading a query', question: 'Marks in the table: Ada 72, Bo 45, Chi 60. What does SELECT name FROM student WHERE mark >= 50 ORDER BY mark DESC give?', steps: ['WHERE keeps the marks 50 or more: Ada 72 and Chi 60', 'ORDER BY mark DESC puts the highest first'], answer: 'Ada, then Chi' },
    { type: 'takeaway', text: 'Always use **WHERE** with UPDATE and DELETE. Without it, the change is applied to **every** row in the table.' },
    { type: 'check', prompt: 'Which clause keeps only the rows that meet a condition?', options: ['ORDER BY', 'GROUP BY', 'WHERE', 'FROM'], correct: 2, right: 'Correct! WHERE filters the rows.', wrong: 'ORDER BY sorts and GROUP BY groups. Filtering rows is the job of WHERE.' },
  ],
  questions: questions(C102, [
    ['Which statement removes a record from a table?', ['SELECT', 'INSERT', 'DELETE', 'CREATE'], 2, 'DELETE FROM removes rows.', 'Remove.'],
    ['What does SELECT COUNT(*) FROM student; return?', ['The names', 'The number of rows', 'The highest mark', 'The table structure'], 1, 'COUNT(*) counts the rows.', 'Count.'],
    ['Which clause sorts the results, highest first?', ['ORDER BY mark DESC', 'WHERE mark DESC', 'GROUP mark DESC', 'SORT mark'], 0, 'ORDER BY with DESC sorts from highest to lowest.', 'Descending.'],
    ['Which statement changes the data in an existing record?', ['UPDATE', 'INSERT', 'SELECT', 'DROP'], 0, 'UPDATE … SET … changes existing rows.', 'Change.'],
    ['Which JOIN returns only the rows that match in both tables?', ['INNER JOIN', 'LEFT OUTER JOIN', 'CROSS only', 'UNION'], 0, 'An inner join keeps only matching rows.', 'Inner is matching.'],
    ['What happens if you run DELETE FROM student; with no WHERE?', ['Nothing', 'Only the first row is deleted', 'Every row is deleted', 'An error is always shown'], 2, 'Without WHERE the statement applies to all rows.', 'No condition, no limit.'],
  ]),
};

/* ------------------------------------------------------------------ Module 11 */

const testing: Lesson = {
  id: C111,
  title: 'The Development Life Cycle, Testing and Debugging',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'The **system development life cycle (SDLC)** has stages: feasibility or planning, analysis, design, documentation, testing, implementation and maintenance. New software is built because a business has a new need, a problem to fix or a chance to improve.' },
    { type: 'formula', title: 'Collecting information', lines: ['Questionnaire: many people, quick, limited detail', 'Interview: detailed answers, takes time', 'Observation and group discussion', 'Study of documents and existing systems'] },
    { type: 'formula', title: 'Testing methods', lines: ['Dry run and walkthrough: check by hand with a trace table', 'White-box testing: tester knows the code and checks every path', 'Black-box testing: tester checks only inputs and outputs', 'Alpha testing: by the developers; beta testing: by chosen real users', 'Integration and acceptance testing'] },
    { type: 'definition', term: 'Test data', text: 'A good **test plan** uses **normal** data (expected), **abnormal** data (should be rejected) and **boundary** data (on the edge of the allowed range).' },
    { type: 'example', title: 'Choosing test data', question: 'A form accepts ages from 18 to 60. Give boundary and abnormal data.', steps: ['Boundary values: 18 and 60 are accepted; 17 and 61 are just outside', 'Abnormal data: −5 or the word “abc” must be rejected'], answer: 'Boundary: 17, 18, 60, 61. Abnormal: −5, “abc”.' },
    { type: 'formula', title: 'Debugging and maintenance', lines: ['Debugging: brute force, backtracking, induction and deduction, code testing', 'Corrective maintenance: fix errors found after release', 'Adaptive maintenance: change the software for a new environment', 'Preventive maintenance: improve the code to avoid future problems', 'Documentation: record the code so others can understand it'] },
    { type: 'takeaway', text: 'Test data should try to **break** the program. A program that passes only normal data has not been tested properly.' },
    { type: 'check', prompt: 'The value 61 for a form that accepts ages 18 to 60 is:', options: ['Normal data', 'Boundary (just outside) data', 'Valid data', 'A syntax error'], correct: 1, right: 'Correct! It is just beyond the upper limit, so it should be rejected.', wrong: '61 is on the edge, just outside the range, so it is a boundary test that must be rejected.' },
  ],
  questions: questions(C111, [
    ['Testing in which the tester only checks the inputs and outputs is:', ['White-box', 'Black-box', 'Dry run', 'Walkthrough'], 1, 'In black-box testing the code is not examined.', 'The inside is hidden.'],
    ['Beta testing is done by:', ['The programmers only', 'Selected real users', 'The compiler', 'Nobody'], 1, 'Beta testers are chosen users outside the team.', 'Real users.'],
    ['A mark must be 0 to 100. Which is boundary data?', ['50', '100', 'abc', '75'], 1, '100 is on the edge of the allowed range.', 'On the edge.'],
    ['Fixing errors found after the software is in use is:', ['Adaptive maintenance', 'Corrective maintenance', 'Preventive maintenance', 'Analysis'], 1, 'Corrective maintenance corrects faults.', 'Correct the faults.'],
    ['Which fact-finding method collects views from many people quickly?', ['Questionnaire', 'Interview', 'Observation', 'Dry run'], 0, 'A questionnaire can reach many people at once.', 'Many people.'],
    ['Which stage of the SDLC comes right after design?', ['Feasibility', 'Analysis', 'Documentation and testing', 'Maintenance'], 2, 'After the design the system is built, documented and tested.', 'Build then test.'],
  ]),
};

const projectMgmt: Lesson = {
  id: C112,
  title: 'Project Management: Gantt, PERT and Critical Path',
  minutes: 9,
  xp: 60,
  blocks: [
    { type: 'text', text: 'A **project** is a temporary effort with a goal, a start and an end. **Project management** plans, schedules and controls the work so it finishes on time and within budget.' },
    { type: 'formula', title: 'Terms', lines: ['WBS (work breakdown structure): the project split into smaller tasks', 'Milestone: an important point reached', 'Critical path: the longest chain of tasks; it sets the shortest project time', 'Slack or float: how long a task can be late without delaying the project', 'ES and EF: earliest start and finish; LS and LF: latest start and finish'] },
    { type: 'definition', term: 'Gantt and PERT', text: 'A **Gantt chart** shows tasks as bars along a timeline. A **PERT (network) chart** shows tasks as arrows or boxes with their order and durations, so the critical path can be found.' },
    { type: 'example', title: 'Finding the critical path', question: 'A (3 days) is first. B (2 days) and C (4 days) both follow A. D (1 day) follows B and C. Find the project time and the critical path.', steps: ['Path A, B, D = 3 + 2 + 1 = 6 days', 'Path A, C, D = 3 + 4 + 1 = 8 days', 'The longest path is A, C, D = 8 days', 'B can slip by 8 − 6 = 2 days (its slack)'], answer: '8 days; critical path A → C → D; B has 2 days of slack' },
    { type: 'formula', title: 'Why projects fail', lines: ['Unclear requirements, changing scope', 'Poor planning and unrealistic deadlines', 'Weak communication and team roles', 'Not enough money, time or skilled people'] },
    { type: 'takeaway', text: 'Delaying a task **on the critical path** delays the whole project. A task with slack can be delayed by up to its slack without any effect.' },
    { type: 'check', prompt: 'Which chart shows tasks as bars on a timeline?', options: ['PERT chart', 'Gantt chart', 'Flowchart', 'Pie chart'], correct: 1, right: 'Correct! The Gantt chart uses bars over time.', wrong: 'The PERT chart shows the network of tasks. Bars against a timeline are a Gantt chart.' },
  ],
  questions: questions(C112, [
    ['Tasks A (2) then B (3) then C (4) run one after another. How long is the project?', ['4 days', '5 days', '9 days', '24 days'], 2, '2 + 3 + 4 = 9 days.', 'Add them in order.'],
    ['The critical path is:', ['The shortest chain of tasks', 'The longest chain of tasks', 'The cheapest task', 'The first task'], 1, 'It is the longest chain and sets the project length.', 'Longest.'],
    ['A task with slack of 3 days is delayed by 2 days. The project end date:', ['Is delayed by 2 days', 'Is delayed by 3 days', 'Does not change', 'Is cancelled'], 2, 'The delay is within its slack, so nothing changes.', 'Within the slack.'],
    ['A WBS is used to:', ['Break the project into smaller tasks', 'Test the code', 'Draw a circuit', 'Store data'], 0, 'A work breakdown structure splits the work into tasks.', 'Breaking down.'],
    ['Paths: A–B–D = 7 days, A–C–D = 9 days. How long is the project?', ['7 days', '8 days', '9 days', '16 days'], 2, 'The longest path, 9 days, decides the length.', 'Take the longest.'],
    ['An important point such as “prototype approved” is a:', ['Milestone', 'Slack', 'Task', 'Float'], 0, 'Milestones mark key points in a project.', 'A marker.'],
  ]),
};

const computability: Lesson = {
  id: C113,
  title: 'Complexity and Computability',
  minutes: 7,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Some problems are solved faster than others, and some cannot be solved by any program. **Computer science** studies both questions.' },
    { type: 'formula', title: 'Problem-solving strategies', lines: ['Divide and conquer: split into smaller problems, solve, combine', 'Stepwise refinement: add detail step by step', 'Incremental: build a little at a time', 'Parallelism: do parts at the same time'] },
    { type: 'definition', term: 'Complexity', text: '**Time complexity** says how the running time grows with the size n of the input; **space complexity** says how the memory grows. We compare the **best case**, **average case** and **worst case**.' },
    { type: 'example', title: 'Best and worst case', question: 'A sequential search through 100 items looks for a value. What are the best and worst cases?', steps: ['Best case: the value is the first item, 1 comparison', 'Worst case: the value is last or missing, 100 comparisons'], answer: 'Best 1, worst 100 (O(n))' },
    { type: 'formula', title: 'Models of computation', lines: ['Finite state machine: a fixed number of states and transitions; used for vending machines and traffic lights', 'Pushdown automaton: a state machine with a stack', 'Turing machine: a tape, a head and rules; can do anything a computer can', 'Decision tables and state transition diagrams show conditions and actions'] },
    { type: 'definition', term: 'The halting problem', text: 'The **halting problem** asks whether a program will finish or run for ever. It has been proved that **no program** can answer this for every possible program. It is **not computable**.' },
    { type: 'takeaway', text: 'Exception handling lets an algorithm deal with problems such as a missing file or a divide-by-zero without crashing.' },
    { type: 'check', prompt: 'A vending machine moves between a fixed number of states when coins are inserted. It is best modelled by a:', options: ['Turing machine only', 'Finite state machine', 'Stack', 'Binary tree'], correct: 1, right: 'Correct! A finite state machine has a fixed set of states and transitions.', wrong: 'A fixed set of states and moves between them is a finite state machine.' },
  ],
  questions: questions(C113, [
    ['“Split the problem into smaller problems, solve them and combine the answers” describes:', ['Divide and conquer', 'Brute force', 'Recursion only', 'Parallelism'], 0, 'This is the divide-and-conquer strategy.', 'Divide.'],
    ['The halting problem is:', ['Easy to solve with a loop', 'Proved to be unsolvable for all programs', 'A hardware fault', 'A type of sort'], 1, 'No program can decide halting for every program.', 'Proved impossible.'],
    ['A binary search on 1000 sorted items has time complexity:', ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'], 1, 'Halving each time gives O(log n).', 'Halving.'],
    ['Which model of computation has a tape, a head and rules?', ['Finite state machine', 'Turing machine', 'Truth table', 'Stack'], 1, 'The Turing machine reads and writes on a tape.', 'Named after a person.'],
    ['What do we call the input that makes an algorithm take the longest?', ['Best case', 'Average case', 'Worst case', 'Base case'], 2, 'The worst case is the slowest input.', 'The slowest.'],
    ['Handling a missing file without crashing the program is:', ['Exception handling', 'Compilation', 'Paging', 'Spooling'], 0, 'Exception handling deals with unexpected events.', 'Handle the exception.'],
  ]),
};

/* ------------------------------------------------------------------ Units */

export const csUpperUnits: Unit[] = [
  { id: 'cs-al-8', title: 'Computer Organization and Architecture', short: 'Architecture', blurb: 'The CPU, binary arithmetic and logic gates', lessons: [cpu, binaryLogic] },
  { id: 'cs-al-9', title: 'Information Systems', short: 'Info systems', blurb: 'Types of IS, data flow diagrams and GIS', lessons: [infoSystems] },
  { id: 'cs-al-10', title: 'Database Systems', short: 'Databases', blurb: 'Relational design, normalisation and SQL', lessons: [relational, sql] },
  { id: 'cs-al-11', title: 'Software Development II', short: 'Dev II', blurb: 'Testing, project management and computability', lessons: [testing, projectMgmt, computability] },
];

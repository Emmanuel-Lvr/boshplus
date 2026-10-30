import { questions } from './author';
import type { Course, Lesson, Unit } from './types';

/**
 * GCE Ordinary Level Computer Science, Forms 3 to 5 (Ministry of Secondary Education teaching syllabus, December 2014; see
 * docs/gce-syllabuses/official/O0595-computer-science-digest.txt). Written from that syllabus: a subject teacher should review every
 * lesson and question before it reaches students.
 */

const O31 = 'cs-ol-3-1';
const O32 = 'cs-ol-3-2';
const O41 = 'cs-ol-4-1';
const O42 = 'cs-ol-4-2';
const O51 = 'cs-ol-5-1';
const O52 = 'cs-ol-5-2';
const O53 = 'cs-ol-5-3';

/* ------------------------------------------------------------------ Form 3 */

const networksInternet: Lesson = {
  id: O31,
  title: 'Networks, the Internet and the Operating System',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'A **computer network** connects computers so that they can share files, printers and an Internet connection. The **operating system (OS)** is the program that runs the computer and manages its devices, processes and resources.' },
    { type: 'formula', title: 'Network types and layouts', lines: ['LAN: one building; WAN: a wide area such as the Internet', 'Client-server: a server shares resources with clients', 'Peer-to-peer: every computer is equal', 'Topologies: star, bus, ring'] },
    { type: 'formula', title: 'Network equipment', lines: ['Network card: connects a computer', 'Cable, ports, optic fibre or Wi-Fi: carry the signal', 'Switch and hub: join computers in a LAN', 'Router: joins networks and the Internet', 'Modem: connects to the telephone line', 'IP address: the number that identifies a computer (static or dynamic)'] },
    { type: 'definition', term: 'The Internet and the Web', text: 'The **Internet** is the worldwide network of networks. The **World Wide Web** is the collection of web pages on it, opened with a **browser** using a **URL** such as www.example.com. An **ISP** gives you access.' },
    { type: 'formula', title: 'Using the Internet', lines: ['Search engine: finds pages (Google); use good keywords', 'Bookmark: saves a page for later', 'E-mail, chat, blogs, forums and social networks', 'E-commerce (online buying), e-learning (online study)'] },
    { type: 'formula', title: 'Staying safe', lines: ['Use strong passwords and keep them secret', 'Do not share personal details with strangers', 'Do not open unknown attachments; use antivirus', 'Respect copyright; do not copy and claim as your own'] },
    { type: 'takeaway', text: 'The OS manages **devices** (printer, keyboard), **processes** (running programs) and **resources** (memory, files). Windows, Linux and Android are operating systems.' },
    { type: 'check', prompt: 'Which device connects your network to the Internet?', options: ['Router', 'Keyboard', 'Printer', 'Speaker'], correct: 0, right: 'Correct! The router joins your network to the Internet.', wrong: 'Keyboards, printers and speakers are devices on a computer. The router links networks.' },
  ],
  questions: questions(O31, [
    ['A network in one school building is a:', ['LAN', 'WAN', 'Internet', 'Browser'], 0, 'Local area network.', 'Local.'],
    ['Which program do you use to open web pages?', ['Browser', 'Router', 'Switch', 'Modem'], 0, 'A browser such as Chrome shows web pages.', 'Chrome, Firefox.'],
    ['A company that gives you access to the Internet is an:', ['ISP', 'URL', 'IP', 'OS'], 0, 'Internet service provider.', 'Provider.'],
    ['Which of these is an operating system?', ['Windows', 'Google', 'Facebook', 'Router'], 0, 'Windows is an operating system.', 'It runs the computer.'],
    ['What is the safest thing to do with an attachment from an unknown sender?', ['Open it quickly', 'Delete it without opening', 'Forward it to friends', 'Save it on the desktop'], 1, 'Unknown attachments may carry viruses.', 'Be careful.'],
    ['A network where all computers are equal and share directly is:', ['Client-server', 'Peer-to-peer', 'Star only', 'Bus only'], 1, 'In peer-to-peer there is no central server.', 'Peers are equals.'],
  ]),
};

const packages: Lesson = {
  id: O32,
  title: 'Application Packages and Algorithms',
  minutes: 8,
  xp: 40,
  blocks: [
    { type: 'text', text: '**Application packages** help you do tasks: a **word processor** for documents, a **spreadsheet** for calculations, **presentation** software for slides and a **database** for records.' },
    { type: 'formula', title: 'Word processing', lines: ['Format text: font, size, bold, alignment', 'Insert tables, pictures, bullets and numbering', 'Mail merge: one letter sent to many people with different names', 'Table of contents and page numbers for long documents'] },
    { type: 'formula', title: 'Spreadsheets', lines: ['Cells have addresses such as B3 (column B, row 3)', 'A range such as B2:B6 is a block of cells', 'Formulas start with =, for example =B2+B3 or =SUM(B2:B6)', 'Charts show the data as a picture'] },
    { type: 'example', title: 'A spreadsheet formula', question: 'B2 = 4, B3 = 6, B4 = 10. What does =SUM(B2:B4) give and what does =B2*B3 give?', steps: ['SUM adds the range: 4 + 6 + 10 = 20', 'B2*B3 multiplies: 4 × 6 = 24'], answer: '20 and 24' },
    { type: 'formula', title: 'Presentations and databases', lines: ['Slides: add text, pictures, animation, sound and transitions', 'A database has tables, fields and records', 'Models: flat file or relational'] },
    { type: 'definition', term: 'Algorithm', text: 'An **algorithm** is a set of clear steps to solve a problem. It must be **finite** (it ends), **clear** and give the **right result**. A **dry run** is following the steps by hand to check them.' },
    { type: 'example', title: 'A simple algorithm', question: 'Write the steps to find the average of two numbers.', steps: ['1. Input the first number and the second number', '2. Add them', '3. Divide the sum by 2', '4. Output the answer'], answer: 'Input, add, divide by 2, output' },
    { type: 'takeaway', text: 'Always **test an algorithm** with example numbers before you write the program.' },
    { type: 'check', prompt: 'Which application would you use to send the same letter to 100 people with their own names?', options: ['Presentation', 'Mail merge in a word processor', 'Spreadsheet chart', 'Browser'], correct: 1, right: 'Correct! Mail merge fills in each name.', wrong: 'Mail merge in a word processor makes personalised copies of one letter.' },
  ],
  questions: questions(O32, [
    ['Which cell address is column C, row 5?', ['5C', 'C5', 'C-5', 'CC5'], 1, 'A cell address is the column letter then the row number.', 'Letter first.'],
    ['What does =SUM(A1:A3) do when A1 = 1, A2 = 2, A3 = 3?', ['Gives 6', 'Gives 123', 'Gives 3', 'Gives 1'], 0, '1 + 2 + 3 = 6.', 'Add them up.'],
    ['An algorithm must:', ['Never end', 'Be finite and clear', 'Be written in French', 'Use a database'], 1, 'A good algorithm is finite and clear.', 'It must end.'],
    ['Following an algorithm by hand to check it is called a:', ['Dry run', 'Mail merge', 'Download', 'Boot'], 0, 'A dry run tests the steps on paper.', 'No computer needed.'],
    ['Which software is used to make a slide show?', ['Presentation software', 'Spreadsheet', 'Database', 'Antivirus'], 0, 'Presentation software makes slides.', 'Slides.'],
    ['A table row in a database is called a:', ['Field', 'Record', 'Cell', 'Slide'], 1, 'A row is a record; a column is a field.', 'Row.'],
  ]),
};

/* ------------------------------------------------------------------ Form 4 */

const hardware: Lesson = {
  id: O41,
  title: 'Hardware, Software, Logic Gates and Maintenance',
  minutes: 8,
  xp: 40,
  blocks: [
    { type: 'text', text: 'A computer system has **hardware** (the parts you can touch) and **software** (the programs). Information moves through four stages: **input, processing, storage and output**.' },
    { type: 'formula', title: 'Inside the computer', lines: ['Processor (CPU): carries out instructions; follows the machine cycle fetch, decode, execute', 'Memory: RAM (temporary), ROM (permanent start-up instructions)', 'Motherboard: the main circuit board that joins everything', 'Buses: the paths that carry data between parts'] },
    { type: 'formula', title: 'Software types', lines: ['System software: the operating system and utilities', 'Application software: word processor, games, browsers', 'Firmware: software stored in a hardware chip', 'Obtain software by buying, downloading free versions or open source'] },
    { type: 'formula', title: 'Logic gates', lines: ['AND: output 1 only if both inputs are 1', 'OR: output 1 if at least one input is 1', 'NOT: reverses the input', 'NAND and NOR: opposites of AND and OR'] },
    { type: 'example', title: 'Truth table for AND', question: 'What is the output of an AND gate for inputs 1 and 0?', steps: ['AND needs both inputs to be 1', 'One input is 0, so the output is 0'], answer: '0' },
    { type: 'formula', title: 'Maintenance', lines: ['Preventive: clean, update the antivirus, back up files', 'Corrective (repair): fix a fault, uninstall a bad program', 'Scan the disk, defragment it, check for errors', 'Use a UPS and a surge suppressor to protect the equipment', 'A virus is a harmful program; an antivirus finds and removes it'] },
    { type: 'takeaway', text: 'Regular **backups** and an **updated antivirus** protect your work better than any repair afterwards.' },
    { type: 'check', prompt: 'Which memory keeps its contents when the computer is turned off?', options: ['RAM', 'ROM', 'Cache only', 'Screen'], correct: 1, right: 'Correct! ROM is permanent.', wrong: 'RAM is lost when the power is off. ROM keeps its contents.' },
  ],
  questions: questions(O41, [
    ['What is the output of an OR gate for inputs 0 and 1?', ['0', '1', '2', 'None'], 1, 'OR is 1 if at least one input is 1.', 'One is enough.'],
    ['What is the output of a NOT gate for input 1?', ['0', '1', '10', 'None'], 0, 'NOT reverses the input.', 'Reverse.'],
    ['Which of these protects a computer from power surges?', ['Surge suppressor', 'Mouse', 'Browser', 'Monitor'], 0, 'A surge suppressor absorbs voltage spikes.', 'It suppresses surges.'],
    ['Which is application software?', ['Windows', 'Word processor', 'BIOS firmware', 'Device driver'], 1, 'A word processor is an application.', 'It helps the user.'],
    ['The main circuit board that joins the parts of the computer is the:', ['Motherboard', 'Keyboard', 'Router', 'Printer'], 0, 'The motherboard connects the processor, memory and other parts.', 'Mother.'],
    ['Which is preventive maintenance?', ['Updating the antivirus', 'Replacing a broken screen', 'Reinstalling after a crash', 'Buying a new computer'], 0, 'Preventive tasks stop problems before they happen.', 'Prevent.'],
  ]),
};

const numbersTools: Lesson = {
  id: O42,
  title: 'Number Systems and Software Development Tools',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Computers store everything as **binary**: only **0** and **1**. Each digit is a **bit**. A group of 8 bits is a **byte**.' },
    { type: 'example', title: 'Binary to denary', question: 'Convert 1011 to a normal (denary) number.', steps: ['Place values from the right: 1, 2, 4, 8', 'Add the places that have a 1: 8 + 2 + 1'], answer: '11' },
    { type: 'example', title: 'Denary to binary', question: 'Convert 12 to binary.', steps: ['12 = 8 + 4', 'Put 1 under 8 and 4 and 0 under 2 and 1'], answer: '1100' },
    { type: 'example', title: 'Binary addition', question: 'Add 101 and 11.', steps: ['5 + 3 = 8', '8 in binary is 1000', 'Check column by column: 1 + 1 = 10, carry 1; continue with the carry'], answer: '1000' },
    { type: 'formula', title: 'Units and codes', lines: ['1 byte = 8 bits; 1 KB = 1 024 bytes; 1 MB = 1 024 KB; 1 GB = 1 024 MB', 'ASCII: a code that gives each character a number (A = 65)', 'Data types: integer, real, character, string, boolean, date'] },
    { type: 'formula', title: 'Programming languages and tools', lines: ['Low-level (machine, assembly) and high-level (Python, C, Java)', 'A translator turns your code into machine code', 'Control structures: sequence, selection (if), iteration (loops)', 'An editor to type, a compiler or interpreter to run, a debugger to find mistakes'] },
    { type: 'example', title: 'Selection', question: 'IF mark >= 50 THEN print “Pass” ELSE print “Fail”. What is printed for mark = 45?', steps: ['Is 45 >= 50? No', 'So the ELSE part runs'], answer: 'Fail' },
    { type: 'takeaway', text: 'The **three control structures** are enough to write any algorithm: do steps **in order**, **choose** with a condition, and **repeat** with a loop.' },
    { type: 'check', prompt: 'What is binary 110 in denary?', options: ['5', '6', '7', '8'], correct: 1, right: 'Correct! 4 + 2 = 6.', wrong: 'Add the place values of the 1s: 4 + 2 = 6.' },
  ],
  questions: questions(O42, [
    ['Convert binary 101 to denary.', ['3', '4', '5', '6'], 2, '4 + 1 = 5.', 'Place values 4, 2, 1.'],
    ['Convert 10 to binary.', ['1010', '1001', '1100', '0110'], 0, '10 = 8 + 2, so 1010.', '8 and 2.'],
    ['How many bits are in a byte?', ['4', '8', '16', '10'], 1, 'A byte is 8 bits.', 'Eight.'],
    ['How many kilobytes are in 1 megabyte?', ['100', '1 000', '1 024', '8'], 2, '1 MB = 1 024 KB.', 'Power of 2.'],
    ['Which control structure repeats steps?', ['Sequence', 'Selection', 'Iteration', 'Variable'], 2, 'Iteration means looping.', 'Loop.'],
    ['IF age >= 18 THEN “Adult” ELSE “Child”. What is printed for age = 18?', ['Adult', 'Child', 'Both', 'Nothing'], 0, '18 >= 18 is true, so “Adult”.', 'Is 18 at least 18?'],
  ]),
};

/* ------------------------------------------------------------------ Form 5 */

const infoSystems: Lesson = {
  id: O51,
  title: 'Information Systems and Data Management',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'An **information system (IS)** is made of people, data, hardware, software and procedures. It collects data, processes it and gives out the information an organisation needs, for example a school marks system or a shop till.' },
    { type: 'formula', title: 'Types of IS in an organisation', lines: ['TPS: records everyday transactions (sales, bank withdrawals)', 'MIS: gives managers reports', 'DSS: helps managers decide', 'Management levels: operational (daily), middle, top (long-term)'] },
    { type: 'formula', title: 'Developing a system (life cycle)', lines: ['1. Define the problem and do a feasibility study', '2. Study the existing system (manual or computer)', '3. Suggest options and choose one', '4. Design: inputs, processing, outputs, files, security', '5. Build and test', '6. Implement: parallel, pilot, plunge or phased', '7. Document and maintain'] },
    { type: 'formula', title: 'Methods of implementation', lines: ['Parallel: old and new systems run together for a time (safest)', 'Plunge (direct): the old system stops and the new starts at once (risky)', 'Pilot: the new system is tried in one branch first', 'Phased: the new system is introduced part by part'] },
    { type: 'definition', term: 'Data capture and validation', text: 'Data can be captured by forms, barcode readers or sensors. **Validation** checks that data is sensible (a range check: mark between 0 and 100); **verification** checks it was copied correctly.' },
    { type: 'formula', title: 'Databases', lines: ['A database stores organised data in tables', 'Field = column, record = row', 'Create a table, enter records, run simple queries', 'Data mining looks for patterns in a large database'] },
    { type: 'takeaway', text: 'Good **documentation** has two parts: **user documentation** to show people how to use the system and **technical documentation** to help the people who maintain it.' },
    { type: 'check', prompt: 'Which implementation method is the safest because the old system keeps running?', options: ['Plunge', 'Parallel', 'Pilot only', 'None'], correct: 1, right: 'Correct! If the new system fails, the old one is still there.', wrong: 'In plunge the old system stops. Parallel runs both together, so it is safest.' },
  ],
  questions: questions(O51, [
    ['A system that records each sale made in a shop is a:', ['TPS', 'DSS', 'GIS', 'BIOS'], 0, 'A transaction processing system records daily transactions.', 'Transactions.'],
    ['Checking that a mark is between 0 and 100 is:', ['Validation', 'Verification', 'Coding', 'Mining'], 0, 'A range check is validation.', 'Is it sensible?'],
    ['Trying the new system in one branch before using it everywhere is:', ['Plunge', 'Pilot', 'Parallel', 'Phased'], 1, 'A pilot is a trial in one place.', 'Pilot.'],
    ['What is the first step in developing a new system?', ['Testing', 'Define the problem and do a feasibility study', 'Training', 'Buying hardware'], 1, 'First you must know the problem.', 'Start with the problem.'],
    ['In a database table, a column is called a:', ['Record', 'Field', 'Cell range', 'Slide'], 1, 'A column is a field.', 'Field.'],
    ['Instructions to help people use a system are:', ['User documentation', 'Technical documentation', 'A virus', 'A topology'], 0, 'User documentation is for the users.', 'For users.'],
  ]),
};

const society: Lesson = {
  id: O52,
  title: 'Technology, Society and Project Management',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Computers have changed how we work, learn and live. We must understand both the **benefits** and the **limits and dangers** of technology.' },
    { type: 'formula', title: 'Effects of computers', lines: ['Benefits: fast communication, e-learning, e-banking, new jobs, global communication', 'Risks: job losses, health problems (eye strain, back pain, repetitive stress injury), cyber crime, loss of privacy', 'Social networks: connect people, but can spread false information and cause bullying'] },
    { type: 'formula', title: 'Computer crime and malware', lines: ['Hacking, fraud, identity theft and piracy', 'Malware: viruses, worms, Trojans, spyware', 'Protect: passwords, firewall, antivirus, updates, backups, careful clicking', 'Privacy: keep personal data safe; laws protect it'] },
    { type: 'definition', term: 'Ethics', text: '**Ethics** are the rules of right behaviour. Use computers responsibly: respect copyright, do not hack, do not bully online, and do not spread false information.' },
    { type: 'formula', title: 'Roles of people', lines: ['Programmers write programs', 'Systems analysts study problems and design systems', 'Network administrators run networks', 'Database administrators look after databases', 'Technicians repair equipment'] },
    { type: 'formula', title: 'Project management', lines: ['A project has a start, an end, a goal and a budget', 'Plan, monitor and control the work', 'Earliest start: the earliest a task can begin', 'Critical path: the longest chain of tasks; delay there delays the project', 'Tools: Gantt chart and network diagram'] },
    { type: 'takeaway', text: 'Using computers for long periods without breaks can cause **repetitive stress injury**, eye strain and back pain. Sit well, take breaks and look away from the screen.' },
    { type: 'check', prompt: 'A harmful program that spreads and copies itself is a:', options: ['Worm', 'Browser', 'Printer', 'Switch'], correct: 0, right: 'Correct! Worms spread themselves across networks.', wrong: 'A worm is malware that copies itself from computer to computer.' },
  ],
  questions: questions(O52, [
    ['Pain in the wrists from using a keyboard for a long time is called:', ['Repetitive stress injury', 'A virus', 'Hacking', 'Buffering'], 0, 'RSI comes from repeated movements.', 'Repeated.'],
    ['Which is an example of computer crime?', ['Using a spreadsheet', 'Hacking into a bank account', 'Sending an email', 'Printing a page'], 1, 'Hacking is unauthorised access.', 'Not allowed.'],
    ['Who studies a problem and designs a new computer system?', ['Systems analyst', 'Cashier', 'Technician only', 'Driver'], 0, 'A systems analyst designs systems.', 'Analyst.'],
    ['Which protects against malware?', ['An antivirus program', 'A bigger screen', 'More colours', 'A longer cable'], 0, 'Antivirus software finds and removes malware.', 'Anti.'],
    ['The longest chain of tasks in a project is the:', ['Critical path', 'Short cut', 'Float', 'Budget'], 0, 'The critical path decides the project length.', 'Critical.'],
    ['Respecting copyright means:', ['Copying music for friends', 'Not copying others’ work without permission', 'Selling free software', 'Hiding the author'], 1, 'Copyright protects the owner of the work.', 'Ask permission.'],
  ]),
};

const projects: Lesson = {
  id: O53,
  title: 'Programming, Multimedia and Minor Projects',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'In Form 5 you write algorithms, turn them into simple code, and carry out and report on **minor projects**.' },
    { type: 'formula', title: 'Algorithms', lines: ['Write in pseudocode or draw a flowchart', 'Use sequence, selection and iteration', 'A good algorithm is correct, finite, clear and efficient', 'Test and correct errors; check the complexity (how long it takes)'] },
    { type: 'example', title: 'A loop in pseudocode', question: 'total = 0; FOR i = 1 TO 4: total = total + i. What is total at the end?', steps: ['i = 1: total = 1', 'i = 2: total = 3', 'i = 3: total = 6', 'i = 4: total = 10'], answer: '10' },
    { type: 'formula', title: 'Code and style', lines: ['Compile or interpret and run the program', 'JavaScript can add behaviour to a web page', 'Good style: clear names, comments, spaces', 'Syntax errors: broken rules; logic errors: wrong results'] },
    { type: 'formula', title: 'Multimedia and publishing', lines: ['Presentation software: slides, transitions, animation, sound', 'Publish on the web: articles, blogs; upload and download files', 'Design newspapers and invitations with publishing software', 'Graphics: draw with Paint or Draw; export the drawing to other programs', 'Technical drawing with Autodesk'] },
    { type: 'formula', title: 'The minor project report', lines: ['Title and aim', 'The problem and how you investigated it', 'The solution and how you built it', 'Testing and the results', 'Conclusion: did it work? What would you improve?'] },
    { type: 'takeaway', text: 'Check your solution by **comparing the results with what you expected**. Keep the report clear: another student should be able to follow it.' },
    { type: 'check', prompt: 'Which part of a project report says whether the solution worked?', options: ['Conclusion', 'Title', 'Diagram only', 'Page numbers'], correct: 0, right: 'Correct! The conclusion judges the result and suggests improvements.', wrong: 'The title names the project. The conclusion says if it worked.' },
  ],
  questions: questions(O53, [
    ['total = 0; FOR i = 1 TO 3: total = total + 2. What is total?', ['2', '4', '6', '8'], 2, '2 + 2 + 2 = 6.', 'Three times 2.'],
    ['A program that runs but gives wrong answers has a:', ['Syntax error', 'Logic error', 'Power cut', 'Virus'], 1, 'Following the rules but giving wrong results is a logic error.', 'The logic is wrong.'],
    ['Which software is best for making a school invitation?', ['Publishing software', 'Antivirus', 'Router', 'BIOS'], 0, 'Publishing or word-processing software designs invitations.', 'Design.'],
    ['Why do we write comments in code?', ['To explain it to readers', 'To make it run faster', 'To hide errors', 'To save memory'], 0, 'Comments help people understand the code.', 'For humans.'],
    ['What do you compare to check a solution?', ['The results with what you expected', 'The colour of the screen', 'The price of the computer', 'The length of the cable'], 0, 'Correct results match the expected results.', 'Expected results.'],
    ['Which language can add behaviour to a web page?', ['JavaScript', 'ASCII', 'BIOS', 'WinZip'], 0, 'JavaScript runs in the browser.', 'Scripts.'],
  ]),
};

/* ------------------------------------------------------------------ Course */

const units: Unit[] = [
  { id: 'cs-ol-3', title: 'Form 3: Networks and Application Packages', short: 'Form 3', blurb: 'Networks, the Internet, application packages and algorithms', lessons: [networksInternet, packages] },
  { id: 'cs-ol-4', title: 'Form 4: Hardware and Number Systems', short: 'Form 4', blurb: 'Hardware, logic gates, maintenance, binary and programming tools', lessons: [hardware, numbersTools] },
  { id: 'cs-ol-5', title: 'Form 5: Systems, Society and Projects', short: 'Form 5', blurb: 'Information systems, technology and society, programming and projects', lessons: [infoSystems, society, projects] },
];

/** GCE Ordinary Level Computer Science: 7 modules from the Ministry of Secondary Education syllabus (Forms 3 to 5). */
export const csOL: Course = {
  id: 'cs-ol',
  academicPath: 'GCE_OL',
  subjectId: 'ol-cs',
  subject: 'Computer Science',
  level: 'GCE Ordinary Level',
  levelTag: 'GCE O-Level',
  icon: 'terminal',
  theme: { accent: '#0891B2', edge: '#0E7490', light: '#67E8F9', ink: '#0E7490' },
  units,
};

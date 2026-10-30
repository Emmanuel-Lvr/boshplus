import { questions } from './author';
import type { Course, Lesson, Unit } from './types';

/**
 * GCE Advanced Level Information and Communication Technology (modules 1 to 5 of the Ministry of Secondary Education syllabus,
 * August 2020; see docs/gce-syllabuses/official/A0796-ict-digest.txt). Written from that syllabus: a subject teacher should review
 * every lesson and question before it reaches students.
 */

const I11 = 'ict-al-1-1';
const I12 = 'ict-al-1-2';
const I21 = 'ict-al-2-1';
const I31 = 'ict-al-3-1';
const I32 = 'ict-al-3-2';
const I41 = 'ict-al-4-1';
const I42 = 'ict-al-4-2';
const I51 = 'ict-al-5-1';

/* ------------------------------------------------------------------ Module 1 */

const components: Lesson = {
  id: I11,
  title: 'Computing Trends and Computer Components',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'Computers have developed through **generations**, each built on a new technology that made them smaller, faster and cheaper.' },
    { type: 'formula', title: 'Generations of computers', lines: ['1st: vacuum tubes (huge, hot, slow)', '2nd: transistors (smaller, more reliable)', '3rd: integrated circuits (many transistors on one chip)', '4th: microprocessors (the personal computer)', '5th: artificial intelligence and parallel processing (today)'] },
    { type: 'definition', term: 'Stored program concept', text: 'Instructions and data are kept together in memory. The CPU fetches each instruction from memory and carries it out. This idea makes computers general purpose.' },
    { type: 'formula', title: 'Memory and storage', lines: ['RAM: working memory, loses its contents when switched off (volatile)', 'ROM: holds start-up instructions, keeps its contents', 'Cache: very fast memory close to the CPU', 'Backing storage: hard disk, SSD, flash drive, optical disc (CD, DVD)'] },
    { type: 'formula', title: 'Units of storage', lines: ['8 bits = 1 byte', '1 kilobyte (KB) = 1 024 bytes', '1 megabyte (MB) = 1 024 KB', '1 gigabyte (GB) = 1 024 MB', '1 terabyte (TB) = 1 024 GB'] },
    { type: 'example', title: 'Converting units', question: 'How many megabytes are there in 3 GB?', steps: ['1 GB = 1 024 MB', '3 × 1 024 = 3 072'], answer: '3 072 MB' },
    { type: 'definition', term: 'Processors', text: 'The speed of a processor is measured in **gigahertz (GHz)**. **RISC** processors use a few simple instructions; **CISC** processors use many complex ones.' },
    { type: 'takeaway', text: 'When choosing a computer, compare the **processor speed, the amount of RAM, the storage size and the price** against what the user will do with it.' },
    { type: 'check', prompt: 'Which generation of computer used transistors?', options: ['First', 'Second', 'Third', 'Fourth'], correct: 1, right: 'Correct! Transistors replaced vacuum tubes in the second generation.', wrong: 'Vacuum tubes were the first generation. Transistors came next, in the second.' },
  ],
  questions: questions(I11, [
    ['Which technology marks the first generation of computers?', ['Vacuum tubes', 'Transistors', 'Microprocessors', 'Artificial intelligence'], 0, 'The first computers used vacuum tubes.', 'The oldest.'],
    ['How many bytes are in 1 kilobyte?', ['100', '1 000', '1 024', '8'], 2, '1 KB = 1 024 bytes.', 'A power of 2.'],
    ['How many gigabytes are in 2 TB?', ['2 048', '1 024', '2 000', '20'], 0, '1 TB = 1 024 GB, so 2 TB = 2 048 GB.', 'Multiply by 1 024.'],
    ['Which memory loses its contents when the power is switched off?', ['ROM', 'RAM', 'Hard disk', 'SSD'], 1, 'RAM is volatile.', 'Working memory.'],
    ['Processor speed is measured in:', ['Gigabytes', 'Gigahertz', 'Pixels', 'Watts'], 1, 'GHz measures clock cycles per second.', 'Hertz.'],
    ['The idea that programs and data are kept together in memory is the:', ['Stored program concept', 'RISC rule', 'Cache concept', 'Boot sequence'], 0, 'This is the stored program concept.', 'Stored.'],
  ]),
};

const osFiles: Lesson = {
  id: I12,
  title: 'Operating Systems, Files and Troubleshooting',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'The **operating system (OS)** manages the hardware and gives the user a way to use the computer. Windows, Linux, macOS and Android are operating systems.' },
    { type: 'formula', title: 'Types and functions', lines: ['Types: single-user, multitasking, network OS, real-time OS', 'Functions: manage memory, processes, files and devices; provide security and a user interface', 'User interfaces: GUI (windows, icons, menus) and command line (typed commands)'] },
    { type: 'formula', title: 'Working with files', lines: ['A file has a name and an extension (.docx, .jpg, .mp3)', 'Folders keep files in an organised tree', 'File systems: FAT, NTFS', 'Compression makes files smaller: lossless (no data lost, ZIP) or lossy (some detail lost, JPEG, MP3)', 'WinZip and WinRAR are compression programs'] },
    { type: 'formula', title: 'Common file formats', lines: ['Text and documents: .txt, .docx, .pdf', 'Images: .jpg, .png (raster); .svg (vector)', 'Sound: .mp3, .wav; video: .mp4', 'Web: .html (hypermedia)'] },
    { type: 'formula', title: 'Troubleshooting', lines: ['Beeps at start-up and error codes point to hardware faults', 'Slow computer: defragment the disk, scan for malware, add RAM', 'Use a firewall and antivirus; update the software', 'System restore returns the computer to an earlier working state', 'BIOS setup changes the basic start-up settings'] },
    { type: 'definition', term: 'Ergonomics and accessibility', text: 'A safe workplace has a good chair, a screen at eye level and breaks. **Assistive technology** helps people with disabilities: speech recognition, screen readers and Braille displays.' },
    { type: 'takeaway', text: 'Use **lossless** compression when nothing may be lost (documents, programs) and **lossy** compression when a small loss of quality is acceptable (music, photos).' },
    { type: 'check', prompt: 'Which compression type loses some data for a much smaller file?', options: ['Lossless', 'Lossy', 'Zipping only', 'Defragmenting'], correct: 1, right: 'Correct! JPEG and MP3 use lossy compression.', wrong: 'Lossless keeps all the data. The type that discards some detail is lossy.' },
  ],
  questions: questions(I12, [
    ['Which interface uses typed commands?', ['GUI', 'Command line', 'Touch screen', 'Voice only'], 1, 'The command line interface is operated by typing commands.', 'Typing.'],
    ['Which file extension is a vector image?', ['.mp3', '.svg', '.docx', '.zip'], 1, 'SVG is a vector image format.', 'Scalable.'],
    ['A program that makes the files on a disk contiguous to speed it up is:', ['A firewall', 'A defragmenter', 'A compiler', 'A browser'], 1, 'Defragmenting gathers the pieces of each file together.', 'Fragments.'],
    ['Which of these helps a blind user?', ['Screen reader', 'Defragmenter', 'Firewall', 'Router'], 0, 'A screen reader speaks the text on the screen.', 'It reads aloud.'],
    ['Which is an operating system?', ['Linux', 'JPEG', 'HTML', 'WinZip'], 0, 'Linux is an operating system.', 'Windows, Linux...'],
    ['Returning a computer to an earlier working state is:', ['System restore', 'Formatting only', 'Compression', 'Spooling'], 0, 'System restore undoes recent changes.', 'Restore.'],
  ]),
};

/* ------------------------------------------------------------------ Module 2 */

const society: Lesson = {
  id: I21,
  title: 'Information Systems, Automation and the Impact of ICT',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'An **information system** is made of **people, hardware, software, data and procedures** working together. Every organisation, from a school to a bank, uses information systems.' },
    { type: 'formula', title: 'Types of information system', lines: ['TPS: processes daily transactions', 'MIS: gives managers reports', 'DSS: supports decisions', 'EIS: summaries for top executives', 'GIS: geographic data on maps; HIS: hospitals; LIS: libraries'] },
    { type: 'formula', title: 'Automation and control', lines: ['Monitoring system: only measures and reports (a thermometer display)', 'Control system: measures and then acts (an air conditioner switching on)', 'Industrial robots: welding, painting, assembling', 'Simulation: testing a model without real risk (flight simulators)'] },
    { type: 'formula', title: 'Emerging technologies', lines: ['Artificial intelligence (AI): machines that learn and make decisions', 'Augmented reality (AR): digital objects shown on the real world', 'Virtual reality (VR): a fully computer-made world', 'Robots and multimodal interfaces (voice, touch, gesture)'] },
    { type: 'formula', title: 'Effects of ICT on society', lines: ['Positive: faster communication, e-learning, e-health, new jobs, e-commerce', 'Negative: job losses, health problems, cyberbullying, addiction, privacy loss', 'Digital divide: the gap between people with ICT access and those without', 'Legislation and codes of ethics: copyright, data protection, rules of acceptable use'] },
    { type: 'definition', term: 'Computer crime', text: 'Crimes include **hacking**, **phishing**, **identity theft**, **piracy**, **malware** and **fraud**. Measures: strong passwords, firewalls, encryption, antivirus, backups and user training.' },
    { type: 'takeaway', text: 'To reduce the digital divide, communities can provide **computer labs, low-cost data, training and local-language content**.' },
    { type: 'check', prompt: 'An air conditioner that measures the temperature and switches itself on is a:', options: ['Monitoring system only', 'Control system', 'Simulation', 'Database'], correct: 1, right: 'Correct! A control system measures and then acts.', wrong: 'A monitoring system only reports. One that also acts is a control system.' },
  ],
  questions: questions(I21, [
    ['A fully computer-generated world that the user enters with a headset is:', ['Augmented reality', 'Virtual reality', 'A database', 'A network'], 1, 'VR replaces the real world with a virtual one.', 'Virtual.'],
    ['Digital objects shown on top of the real world on a phone camera are:', ['Virtual reality', 'Augmented reality', 'Simulation', 'Spooling'], 1, 'AR adds to the real view.', 'Augmented means added.'],
    ['The gap between people who have access to ICT and those who do not is the:', ['Digital divide', 'Data gap', 'Network gap', 'Bandwidth'], 0, 'This is called the digital divide.', 'Divide.'],
    ['A thermometer display that only shows the temperature is a:', ['Monitoring system', 'Control system', 'Robot', 'Spreadsheet'], 0, 'It measures but does not act.', 'It only monitors.'],
    ['Which is a negative effect of ICT?', ['Faster communication', 'E-learning', 'Loss of privacy', 'E-health'], 2, 'Privacy loss is a risk of ICT.', 'Which is harmful?'],
    ['Testing a design with a computer model instead of the real thing is:', ['Simulation', 'Phishing', 'Piracy', 'Defragmentation'], 0, 'Simulation is a safe way to test.', 'Flight simulator.'],
  ]),
};

/* ------------------------------------------------------------------ Module 3 */

const buildSystems: Lesson = {
  id: I31,
  title: 'Building Systems: SDLC, Databases and Testing',
  minutes: 9,
  xp: 60,
  blocks: [
    { type: 'text', text: 'Information systems are built in stages called the **system development life cycle (SDLC)**: feasibility, analysis, design, building, testing, implementation and maintenance. Different **models** organise those stages differently.' },
    { type: 'formula', title: 'SDLC models', lines: ['Waterfall: one stage at a time, in order', 'Prototyping: build a sample, get feedback, improve', 'Boehm’s spiral: repeated cycles with risk checks'] },
    { type: 'formula', title: 'Data and databases', lines: ['Levels: bit, character, field, record, file, database', 'Flat file: one table; relational database: linked tables (Access, Open Base, MySQL)', 'Primary key: unique; foreign key: links to another table', 'ER diagram: entities, attributes and relationships'] },
    { type: 'formula', title: 'Normalisation', lines: ['1NF: one value per cell, no repeating groups', '2NF: no partial dependency on the key', '3NF: no dependency between non-key fields', 'SQL: SELECT, INSERT, UPDATE, DELETE'] },
    { type: 'example', title: 'Why normalise?', question: 'A table stores a customer’s address in every order row. What problem does this cause?', steps: ['The same address is repeated many times, wasting space', 'If the customer moves, every row must be updated, and one may be missed', 'Fix: put customers in their own table and link with a key'], answer: 'Data redundancy and update problems' },
    { type: 'formula', title: 'Software testing', lines: ['Unit testing: each part alone', 'Integration testing: parts together', 'System testing: the whole system', 'Volume testing: large amounts of data', 'Acceptance testing: the user agrees it is right'] },
    { type: 'takeaway', text: 'Choose a model from the project: **waterfall** if the needs are clear, **prototyping or spiral** if they are not.' },
    { type: 'check', prompt: 'Which testing checks that the system works with very large amounts of data?', options: ['Unit testing', 'Volume testing', 'Acceptance testing', 'Integration testing'], correct: 1, right: 'Correct! Volume testing uses large amounts of data.', wrong: 'Unit tests small parts. Large amounts of data are tested by volume testing.' },
  ],
  questions: questions(I31, [
    ['Which SDLC model repeats cycles and checks the risks each time?', ['Waterfall', 'Spiral', 'Linear', 'Flat file'], 1, 'The spiral model repeats cycles with risk analysis.', 'Boehm.'],
    ['In a relational database, a field linking to another table’s primary key is the:', ['Foreign key', 'Flat key', 'Secondary index', 'Record'], 0, 'A foreign key refers to a primary key.', 'Foreign.'],
    ['Which SQL statement reads data from a table?', ['INSERT', 'SELECT', 'UPDATE', 'DELETE'], 1, 'SELECT retrieves data.', 'Select.'],
    ['Repeating the same address in many rows is called:', ['Normalisation', 'Redundancy', 'Validation', 'Encryption'], 1, 'Repeated data is redundancy.', 'Needless repeats.'],
    ['Testing the whole system together is:', ['Unit testing', 'System testing', 'Volume testing', 'Typing'], 1, 'System testing checks everything together.', 'The whole system.'],
    ['A table with a cell holding “Maths, Physics” is not in:', ['First normal form', 'A database', 'Excel', 'An ER diagram'], 0, '1NF needs one value per cell.', 'One value per cell.'],
  ]),
};

const digitalElectronics: Lesson = {
  id: I32,
  title: 'Binary, Logic Gates and Algorithms',
  minutes: 9,
  xp: 60,
  blocks: [
    { type: 'text', text: 'Digital circuits work with two states: **0** (off) and **1** (on). Numbers are written in **binary** (base 2), and **octal** and **hexadecimal** are shorthand for it.' },
    { type: 'example', title: 'Binary to denary and back', question: 'Convert 1101₂ to denary, and 19 to binary.', steps: ['1101 = 8 + 4 + 0 + 1 = 13', '19 = 16 + 2 + 1, so the binary is 10011'], answer: '13, and 10011' },
    { type: 'formula', title: 'Logic gates', lines: ['AND: 1 only if both inputs are 1', 'OR: 1 if either input is 1', 'NOT: reverses the input', 'NAND, NOR: the opposites of AND and OR', 'XOR: 1 if the inputs differ; XNOR: 1 if they are the same'] },
    { type: 'formula', title: 'Boolean algebra', lines: ['A + 0 = A,  A · 1 = A,  A + A = A,  A · A = A', 'A + NOT A = 1,  A · NOT A = 0', 'De Morgan: NOT(A · B) = NOT A + NOT B', 'Truth tables list every input and its output'] },
    { type: 'example', title: 'A burglar alarm', question: 'An alarm sounds when the system is ON and a door sensor or window sensor is triggered. Write the Boolean expression.', steps: ['Door or window: D OR W', 'The system must also be ON: S', 'Both must be true: S AND (D OR W)'], answer: 'Alarm = S AND (D OR W)' },
    { type: 'formula', title: 'Algorithms and programs', lines: ['Algorithm: finite steps; shown with a flowchart or pseudocode', 'Control structures: sequence, selection, iteration', 'High-level language: readable; low-level: close to the machine', 'Data types: Boolean, character, integer, real', 'Dry run with a trace table to test'] },
    { type: 'takeaway', text: 'A **UML diagram** and a **flowchart** help you design before you code. A program that is **efficient** and **reliable** does its job quickly and gives the right result every time.' },
    { type: 'check', prompt: 'What is the output of an XOR gate with inputs 1 and 1?', options: ['0', '1', 'Either', 'Undefined'], correct: 0, right: 'Correct! XOR is 1 only when the inputs are different.', wrong: 'The inputs are the same, so XOR gives 0.' },
  ],
  questions: questions(I32, [
    ['Convert binary 1010 to denary.', ['8', '10', '12', '5'], 1, '8 + 2 = 10.', 'Add the place values of the 1s.'],
    ['Convert 9 to binary.', ['1001', '1010', '0110', '1111'], 0, '9 = 8 + 1, so 1001.', '8 + 1.'],
    ['Which gate outputs 0 only when both inputs are 1?', ['AND', 'OR', 'NAND', 'NOR'], 2, 'NAND is the opposite of AND.', 'N for not.'],
    ['What is NOT(NOT A)?', ['A', 'NOT A', '0', '1'], 0, 'Two NOTs cancel out.', 'Double reversal.'],
    ['For inputs 0 and 1, an OR gate gives:', ['0', '1', 'Both', 'None'], 1, 'OR is 1 if either input is 1.', 'Either.'],
    ['A step-by-step list of instructions to solve a problem is a(n):', ['Algorithm', 'Protocol', 'Database', 'Gate'], 0, 'That is the definition of an algorithm.', 'Steps.'],
  ]),
};

/* ------------------------------------------------------------------ Module 4 */

const networkNet: Lesson = {
  id: I41,
  title: 'Networks, Data Transmission and the Internet',
  minutes: 9,
  xp: 60,
  blocks: [
    { type: 'text', text: 'A **network** shares resources between computers. By size: **LAN** (building), **MAN** (city), **WAN** (country or world). By role: **client-server** (a server serves clients) and **peer-to-peer** (all equal).' },
    { type: 'formula', title: 'Topologies and equipment', lines: ['Star, ring, bus and tree topologies', 'Hub, switch, bridge, router, gateway, repeater, modem, network card', 'VPN: a secure private tunnel over the Internet', 'Intranet: private network for one organisation; extranet: shared with partners'] },
    { type: 'formula', title: 'Transmission', lines: ['Simplex, half duplex, full duplex', 'Serial (one bit at a time) and parallel (many bits)', 'Synchronous and asynchronous', 'Analogue (a wave) and digital (0 and 1)', 'Wired media: twisted pair, coaxial, optical fibre', 'Wireless: radio waves, infra-red, Wi-Fi, WiMAX, satellite'] },
    { type: 'formula', title: 'Protocols and the OSI model', lines: ['HTTP: web pages; FTP: files; SMTP and POP: email', 'TCP/IP: how data is packaged and addressed on the Internet', 'The OSI reference model divides networking into seven layers', 'Error detection: parity, checksum, CRC'] },
    { type: 'formula', title: 'Internet services', lines: ['World Wide Web, email, TELNET, newsgroups', 'VoIP (internet calls), instant messaging, video conferencing', 'E-commerce, e-banking and electronic payment with debit or credit cards', 'E-government and e-learning (computer assisted learning)'] },
    { type: 'definition', term: 'ISP', text: 'An **Internet service provider (ISP)** sells access to the Internet. Choose one by speed, cost, coverage and reliability.' },
    { type: 'takeaway', text: 'An **optical fibre** carries light, so it is very fast and not affected by electrical noise, but it is costly to install. A **twisted pair** cable is cheap and common in LANs.' },
    { type: 'check', prompt: 'Which protocol is used to send email?', options: ['HTTP', 'FTP', 'SMTP', 'TCP only'], correct: 2, right: 'Correct! SMTP sends email (POP receives it).', wrong: 'HTTP is for web pages and FTP for files. Email is sent with SMTP.' },
  ],
  questions: questions(I41, [
    ['A private network for one organisation that uses Internet technology is an:', ['Intranet', 'Extranet', 'Mesh', 'Modem'], 0, 'An intranet is internal to the organisation.', 'Intra means inside.'],
    ['Which cable carries data as pulses of light?', ['Twisted pair', 'Coaxial', 'Optical fibre', 'Power cable'], 2, 'Optical fibre uses light.', 'Fibre.'],
    ['A VPN is used to:', ['Make a secure private connection over the Internet', 'Print documents', 'Store files', 'Compress video'], 0, 'A virtual private network protects the connection.', 'Private.'],
    ['Internet telephone calls use:', ['VoIP', 'POP', 'FTP', 'HTTP only'], 0, 'VoIP is voice over IP.', 'Voice.'],
    ['Which wireless medium is used by satellites and TV remote controls respectively?', ['Radio waves and infra-red', 'Cables and cables', 'Light and fibre', 'None'], 0, 'Satellites use radio waves, remotes use infra-red.', 'Two different waves.'],
    ['A company that sells you Internet access is an:', ['ISP', 'OSI', 'DSS', 'VPN'], 0, 'ISP is Internet service provider.', 'Provider.'],
  ]),
};

const webSecurity: Lesson = {
  id: I42,
  title: 'Information Security and Building Websites',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Data and networks must be protected. **Security** keeps data safe from loss, damage and unauthorised access, and **privacy** protects personal information.' },
    { type: 'formula', title: 'Security methods', lines: ['Passwords and user names; two-step checks', 'Firewall and antivirus; software updates', 'Encryption: scrambles data (also used by HTTPS padlock sites)', 'Backups, including cloud storage', 'Validation and verification of data entered', 'Physical protection: locks, UPS, fire safety'] },
    { type: 'definition', term: 'Validation and verification', text: '**Validation** checks that data is reasonable (an age between 0 and 120). **Verification** checks it was copied correctly (typing it twice).' },
    { type: 'formula', title: 'Web technologies', lines: ['HTML: the structure and content of a page', 'CSS: the colours, fonts and layout', 'JavaScript: behaviour in the browser (animation, checks)', 'PHP: runs on the server and talks to a database', 'CMS (Joomla, WordPress): build sites without writing all the code', 'Hosting: placing the site on a server so it is online'] },
    { type: 'example', title: 'A simple HTML page', question: 'Which HTML shows a main heading and a paragraph?', steps: ['<h1> marks a main heading', '<p> marks a paragraph', 'Each tag is closed with a slash: </h1>, </p>'], answer: '<h1>School</h1><p>Welcome.</p>' },
    { type: 'takeaway', text: 'A secure site uses **HTTPS**: the connection is encrypted so that passwords and payments cannot be read on the way.' },
    { type: 'check', prompt: 'Which technology controls the colours and layout of a web page?', options: ['HTML', 'CSS', 'PHP', 'SQL'], correct: 1, right: 'Correct! CSS styles the page.', wrong: 'HTML gives the structure. The style is set with CSS.' },
  ],
  questions: questions(I42, [
    ['Which HTML tag marks a paragraph?', ['<h1>', '<p>', '<a>', '<img>'], 1, '<p> is the paragraph tag.', 'P for paragraph.'],
    ['Checking that an entered age is between 0 and 120 is:', ['Validation', 'Verification', 'Encryption', 'Hosting'], 0, 'Range checks are validation.', 'Is it reasonable?'],
    ['Typing a password twice to check there is no typing mistake is:', ['Validation', 'Verification', 'Compression', 'A backup'], 1, 'Double entry is verification.', 'Check the copy.'],
    ['Which language runs on the server and connects a page to a database?', ['CSS', 'HTML', 'PHP', 'JPEG'], 2, 'PHP is a server-side language.', 'Server-side.'],
    ['What does HTTPS add to a website?', ['Encrypted connection', 'More colours', 'Faster typing', 'More files'], 0, 'HTTPS encrypts the data in transit.', 'The S is for secure.'],
    ['Placing a website on a server so that people can visit it is:', ['Hosting', 'Compiling', 'Spooling', 'Parsing'], 0, 'Web hosting makes a site available online.', 'Host.'],
  ]),
};

/* ------------------------------------------------------------------ Module 5 */

const practical: Lesson = {
  id: I51,
  title: 'Spreadsheets, Projects and Cloud Computing',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Module 5 puts the skills together to solve real problems: planning projects, using spreadsheets and databases, and using the cloud and programming.' },
    { type: 'formula', title: 'Project management', lines: ['A project has a goal, tasks, a time and a budget', 'WBS: break the project into tasks', 'Gantt and PERT charts schedule the tasks', 'Monitor progress and write a final report'] },
    { type: 'formula', title: 'Spreadsheet skills', lines: ['=SUM(B2:B10), =AVERAGE(), =MAX(), =MIN()', '=IF(B2>=10,"Pass","Fail")', '=COUNTIF(B2:B10,">=10")', 'Charts: pie for parts of a whole, bar for comparing, line for change over time', 'Absolute reference $B$1 stays fixed when copied'] },
    { type: 'formula', title: 'Cloud computing', lines: ['Cloud storage keeps files on remote servers, reachable from any device', 'SaaS: software as a service (an online word processor)', 'PaaS: platform as a service (tools to build apps)', 'IaaS: infrastructure as a service (rented servers)', 'Benefits: access anywhere, easy backup, pay for what you use', 'Risks: needs internet, privacy and security concerns'] },
    { type: 'definition', term: 'Green computing', text: '**Green computing** reduces the environmental harm of ICT: energy-saving settings, recycling e-waste, buying efficient equipment and using the cloud to share resources.' },
    { type: 'example', title: 'Choosing a chart', question: 'A teacher wants to show what share of the class got each grade. Which chart?', steps: ['The data shows parts of a whole', 'A pie chart is made for parts of a whole'], answer: 'A pie chart' },
    { type: 'takeaway', text: 'In **object-oriented programming** a program is built from classes and objects. Tools such as the .NET framework and the Java runtime provide IDEs to write, run and test them.' },
    { type: 'check', prompt: 'Which cloud model gives you ready-to-use software through a browser?', options: ['IaaS', 'PaaS', 'SaaS', 'LAN'], correct: 2, right: 'Correct! Software as a service.', wrong: 'IaaS rents servers and PaaS rents a build platform. Ready-made software is SaaS.' },
  ],
  questions: questions(I51, [
    ['Which chart is best for the share of each grade in a class?', ['Pie chart', 'Line chart', 'Scatter graph', 'Flowchart'], 0, 'A pie chart shows parts of a whole.', 'Slices.'],
    ['An online word processor in a browser is an example of:', ['IaaS', 'PaaS', 'SaaS', 'ROM'], 2, 'It is software offered as a service.', 'Software.'],
    ['What does =MAX(B2:B6) give?', ['The total', 'The average', 'The largest value', 'The count'], 2, 'MAX returns the greatest value in the range.', 'Maximum.'],
    ['Which is a risk of cloud storage?', ['Needs an internet connection', 'Cannot be backed up', 'Works only on one device', 'Uses no electricity'], 0, 'Without internet you cannot reach your files.', 'Think of the network.'],
    ['A chart that shows how something changes over time is a:', ['Pie chart', 'Line chart', 'Venn diagram', 'Flowchart'], 1, 'Line charts show trends over time.', 'Time on the x-axis.'],
    ['Breaking a project into smaller tasks is called a:', ['WBS', 'CSS', 'ISP', 'DSS'], 0, 'A work breakdown structure lists the tasks.', 'Breakdown.'],
  ]),
};

/* ------------------------------------------------------------------ Course */

const units: Unit[] = [
  { id: 'ict-al-1', title: 'Computing Systems and Components', short: 'Systems', blurb: 'Computer generations, memory, operating systems and files', lessons: [components, osFiles] },
  { id: 'ict-al-2', title: 'Impacting Society with Digital Technology', short: 'Society', blurb: 'Information systems, automation, AI and the effects of ICT', lessons: [society] },
  { id: 'ict-al-3', title: 'Building ICT Systems', short: 'Building', blurb: 'SDLC, databases, testing, binary and logic gates', lessons: [buildSystems, digitalElectronics] },
  { id: 'ict-al-4', title: 'Communication, Resource Sharing and Information Security', short: 'Networks', blurb: 'Networks, the Internet, security and websites', lessons: [networkNet, webSecurity] },
  { id: 'ict-al-5', title: 'Practical Problem Solving in the Digital World', short: 'Projects', blurb: 'Projects, spreadsheets, cloud computing and programming', lessons: [practical] },
];

/** GCE Advanced Level ICT: 5 modules from the Ministry of Secondary Education syllabus (2020). */
export const ictAL: Course = {
  id: 'ict-al',
  academicPath: 'GCE_AL',
  subjectId: 'al-ict',
  subject: 'Information and Communication Technology',
  level: 'GCE Advanced Level',
  levelTag: 'GCE A-Level',
  icon: 'computer',
  theme: { accent: '#7C3AED', edge: '#6D28D9', light: '#C4B5FD', ink: '#6D28D9' },
  units,
};

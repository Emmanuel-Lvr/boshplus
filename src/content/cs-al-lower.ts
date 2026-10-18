import { questions } from './author';
import type { Lesson, Unit } from './types';

/**
 * GCE Advanced Level Computer Science, Lower Sixth (modules 1 to 7 of the Ministry of Secondary Education syllabus, August 2020;
 * see docs/gce-syllabuses/official/A0795-computer-science-digest.txt). Written from that syllabus: a subject teacher should review
 * every lesson and question before it reaches students.
 */

const C11 = 'cs-al-1-1';
const C21 = 'cs-al-2-1';
const C22 = 'cs-al-2-2';
const C23 = 'cs-al-2-3';
const C31 = 'cs-al-3-1';
const C32 = 'cs-al-3-2';
const C41 = 'cs-al-4-1';
const C42 = 'cs-al-4-2';
const C51 = 'cs-al-5-1';
const C61 = 'cs-al-6-1';
const C71 = 'cs-al-7-1';

/* ------------------------------------------------------------------ Module 1 */

const systemsImpact: Lesson = {
  id: C11,
  title: 'Computer Systems and Their Impact',
  minutes: 6,
  xp: 40,
  blocks: [
    { type: 'text', text: 'A **computer system** takes in data, processes it, stores it and gives back information. Every system is built from the same four groups of devices, and every system has effects on the people and the environment around it.' },
    { type: 'formula', title: 'Groups of devices', lines: ['Input: keyboard, mouse, scanner, microphone, camera', 'Processing: CPU (processor), memory', 'Output: monitor, printer, speakers, projector', 'Storage: hard disk, flash drive, DVD, memory card'] },
    { type: 'definition', term: 'Types of computer', text: 'A **supercomputer** is the fastest, used for weather and science. A **mainframe** serves thousands of users at once (banks). A **minicomputer** serves a department. A **microcomputer** is a personal computer or phone for one person.' },
    { type: 'definition', term: 'Ergonomics', text: '**Ergonomics** is designing the workplace so that people stay healthy: a good chair, the screen at eye level, regular breaks. It prevents back pain, eye strain and repetitive strain injury (RSI).' },
    { type: 'definition', term: 'Green computing', text: '**Green computing** means using computers in a way that saves energy and reduces waste: sleep mode, recycling old equipment, and not printing what you do not need.' },
    { type: 'formula', title: 'Computer crime and the law', lines: ['Hacking: getting into a system without permission', 'Malware and phishing: harmful software and fake messages that steal data', 'Piracy: copying software illegally', 'Copyright law: protects the owner of software and creative work', 'Data protection laws: control how personal data is kept and used'] },
    { type: 'takeaway', text: 'Professional bodies such as **BCS, IEEE and ACM** publish codes of ethics: be honest, respect privacy, and never use computers to harm others.' },
    { type: 'check', prompt: 'Which of these is an output device?', options: ['Scanner', 'Projector', 'Microphone', 'Keyboard'], correct: 1, right: 'Correct! A projector shows information that the computer sends out.', wrong: 'Input devices send data in. A projector sends information out.' },
  ],
  questions: questions(C11, [
    ['A bank processes millions of transactions for thousands of users at the same time. Which computer is most suitable?', ['Microcomputer', 'Mainframe', 'Embedded system', 'Tablet'], 1, 'Mainframes are built to serve very many users and heavy workloads at once.', 'Think of large organisations.'],
    ['Setting the screen at eye level and taking regular breaks are examples of:', ['Green computing', 'Ergonomics', 'Piracy', 'Encryption'], 1, 'Ergonomics is about safe, healthy use of equipment.', 'It is about the person at the desk.'],
    ['Copying and selling software without the owner’s permission is called:', ['Hacking', 'Piracy', 'Phishing', 'Spooling'], 1, 'Illegal copying of software is piracy and breaks copyright law.', 'Think of copied DVDs.'],
    ['Which action is an example of green computing?', ['Leaving computers on all night', 'Printing every email', 'Recycling old computer parts', 'Buying a new computer every year'], 2, 'Recycling and saving energy reduce harm to the environment.', 'Which one reduces waste?'],
    ['A fake email that tricks a user into giving their password is called:', ['Phishing', 'Spooling', 'Paging', 'Booting'], 0, 'Phishing messages pretend to be genuine to steal data.', 'The word sounds like fishing.'],
    ['Which of these is a storage device?', ['Monitor', 'Flash drive', 'Speaker', 'Keyboard'], 1, 'A flash drive keeps data when the computer is off.', 'Storage keeps data.'],
  ]),
};

/* ------------------------------------------------------------------ Module 2 */

const softwareTypes: Lesson = {
  id: C21,
  title: 'Types of Software and Translators',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: '**Software** is the set of programs that tells the hardware what to do. It is split into **system software**, which runs the computer, and **application software**, which helps the user do a task.' },
    { type: 'formula', title: 'System software', lines: ['Operating system: manages the hardware and runs programs', 'Utility programs: tools such as antivirus, backup, disk defragmenter', 'Language translators: compiler, interpreter, assembler', 'Device drivers: let the OS talk to a device such as a printer'] },
    { type: 'formula', title: 'How software is acquired', lines: ['Freeware: free to use, source code not shared', 'Open source: free and the source code can be changed', 'Closed source (licensed): you pay and cannot change the code', 'Shareware: free trial, then you pay', 'Outsourcing: another company writes it for you'] },
    { type: 'definition', term: 'Translator', text: 'A processor only understands machine code. A **translator** converts a program into it. An **assembler** translates assembly language, a **compiler** translates the whole high-level program before it runs, and an **interpreter** translates and runs it one line at a time.' },
    { type: 'formula', title: 'Stages of compilation', lines: ['1. Lexical analysis: split the code into tokens (words, symbols)', '2. Syntax analysis: check the tokens follow the grammar of the language', '3. Code generation: produce the machine code'] },
    { type: 'example', title: 'Compiler or interpreter?', question: 'A teacher wants errors reported as soon as each line is run. Which translator suits best?', steps: ['A compiler reports errors for the whole program before it runs', 'An interpreter runs line by line and stops at the first error'], answer: 'An interpreter' },
    { type: 'takeaway', text: 'A compiled program runs faster and can be shared without its source code. An interpreted program is easier to test and change.' },
    { type: 'check', prompt: 'Which stage of compilation checks that the code follows the rules of the language?', options: ['Lexical analysis', 'Syntax analysis', 'Code generation', 'Linking'], correct: 1, right: 'Correct! Syntax analysis checks the grammar.', wrong: 'Lexical analysis makes tokens. The grammar check is syntax analysis.' },
  ],
  questions: questions(C21, [
    ['Which of these is application software?', ['Operating system', 'Device driver', 'Word processor', 'Compiler'], 2, 'A word processor helps a user write documents, which is a task.', 'It helps the user, not the computer.'],
    ['Software whose source code can be viewed and changed by anyone is:', ['Shareware', 'Freeware', 'Open source', 'Closed source'], 2, 'Open source means the code is open to read and modify.', 'Open source code.'],
    ['A translator that converts the whole program before it runs is a:', ['Compiler', 'Interpreter', 'Utility', 'Driver'], 0, 'A compiler translates everything first, then the program runs.', 'The other one works line by line.'],
    ['What does a device driver do?', ['Stores files', 'Lets the OS communicate with a hardware device', 'Translates code', 'Protects against viruses'], 1, 'Each device needs a driver so the operating system can control it.', 'Think of a printer.'],
    ['Which is the first stage of compilation?', ['Code generation', 'Syntax analysis', 'Lexical analysis', 'Execution'], 2, 'The code is first split into tokens in lexical analysis.', 'Words come before grammar.'],
    ['A program is free for 30 days and must then be paid for. This is:', ['Shareware', 'Open source', 'Freeware', 'Outsourcing'], 0, 'Shareware is a free trial that asks for payment later.', 'Trial then pay.'],
  ]),
};

const processes: Lesson = {
  id: C22,
  title: 'Processes and CPU Scheduling',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'The **operating system** manages the processor, memory, devices and files. A running program is a **process**. With only one CPU, the OS shares its time between processes so that they seem to run together (**multitasking**).' },
    { type: 'formula', title: 'Five states of a process', lines: ['New: being created', 'Ready: waiting for the CPU', 'Running: using the CPU', 'Waiting (blocked): waiting for input or output', 'Terminated: finished'] },
    { type: 'definition', term: 'Scheduling', text: 'The **scheduler** decides which ready process gets the CPU next. **FCFS** (first come first served) runs them in arrival order. **SJF** (shortest job first) runs the shortest burst first. **Round robin** gives each process a small time slice called the **quantum**.' },
    { type: 'formula', title: 'Formulae (all processes arrive at time 0)', lines: ['Waiting time = start time − arrival time', 'Turnaround time = finish time − arrival time', 'Average = total ÷ number of processes'] },
    { type: 'example', title: 'FCFS against SJF', question: 'P1 has a burst of 6, P2 has 3 and P3 has 3. All arrive at 0. Find the average waiting time for FCFS and SJF.', steps: ['FCFS order P1, P2, P3: waiting times 0, 6, 9, total 15', 'FCFS average = 15 ÷ 3 = 5', 'SJF order P2, P3, P1: waiting times 0, 3, 6, total 9', 'SJF average = 9 ÷ 3 = 3'], answer: 'FCFS 5, SJF 3' },
    { type: 'definition', term: 'Deadlock', text: 'A **deadlock** happens when processes wait for each other for ever. It needs four conditions together: mutual exclusion, hold and wait, no pre-emption and circular wait. A **race condition** happens when the result depends on which process runs first.' },
    { type: 'takeaway', text: 'SJF gives the lowest average waiting time, but long jobs may suffer **starvation**. Round robin is fair, so it suits multi-user systems.' },
    { type: 'check', prompt: 'A process that is waiting for the user to type something is in which state?', options: ['Running', 'Ready', 'Waiting (blocked)', 'Terminated'], correct: 2, right: 'Correct! It cannot continue until the input arrives.', wrong: 'It is not using or waiting for the CPU. It is waiting for input: blocked.' },
  ],
  questions: questions(C22, [
    ['Bursts P1 = 4, P2 = 2, P3 = 6, all arriving at 0. Using SJF, which process runs first?', ['P1', 'P2', 'P3', 'All together'], 1, 'The shortest burst, 2, belongs to P2.', 'Shortest job first.'],
    ['Bursts P1 = 6, P2 = 3, P3 = 3 run with FCFS. What is the average turnaround time?', ['5', '7', '9', '12'], 2, 'Finish times 6, 9, 12 give (6 + 9 + 12) ÷ 3 = 9.', 'Turnaround = finish time when all arrive at 0.'],
    ['Which of these is NOT a condition for deadlock?', ['Mutual exclusion', 'Circular wait', 'Hold and wait', 'Pre-emption allowed'], 3, 'Deadlock needs no pre-emption: resources cannot be taken away.', 'Pre-emption would break the deadlock.'],
    ['In round robin scheduling, the fixed slice of CPU time is called the:', ['Burst', 'Quantum', 'Context', 'Buffer'], 1, 'The quantum is how long each process may run before the next turn.', 'A small amount of time.'],
    ['What is saved and restored when the CPU switches from one process to another?', ['The monitor settings', 'The context of the process', 'The hard disk', 'The compiler'], 1, 'Context switching saves the registers and state of the process.', 'The state of the process.'],
    ['When a long job never gets the CPU because shorter jobs keep arriving, this is called:', ['Starvation', 'Spooling', 'Paging', 'Buffering'], 0, 'Starvation means a process waits indefinitely for a resource.', 'It is starved of the CPU.'],
  ]),
};

const memoryFiles: Lesson = {
  id: C23,
  title: 'Memory, Devices and Files',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'Besides processes, the OS manages the **memory**, the **devices** and the **files**. Each job has its own tool.' },
    { type: 'formula', title: 'Memory management', lines: ['Swapping: moving a process between RAM and disk', 'Paging: memory split into equal fixed-size pages', 'Segmentation: memory split into logical parts of different sizes', 'Virtual memory: part of the disk used as if it were extra RAM', 'Logical address: used by the program; physical address: real place in RAM'] },
    { type: 'definition', term: 'Interrupt', text: 'An **interrupt** is a signal that makes the CPU pause its work to deal with an urgent event, such as a key press, and then continue.' },
    { type: 'formula', title: 'Device management', lines: ['Buffering: a small store that smooths the speed difference between devices', 'Spooling: jobs wait on disk for a slow device such as a printer', 'Programmed I/O (polling): the CPU keeps checking the device', 'Interrupt-driven I/O: the device interrupts the CPU when ready', 'DMA: the device moves data to memory without using the CPU'] },
    { type: 'formula', title: 'Files', lines: ['Attributes: name, extension, size, date', 'Access: sequential (in order) or direct (jump to a record)', 'Directories: single level, two level, tree structure', 'File systems: FAT16, FAT32, NTFS (Windows), ext (Linux)'] },
    { type: 'takeaway', text: 'Paging uses **equal** blocks; segmentation uses blocks that match the **logical** parts of a program. Both let a computer run programs larger than its free RAM, together with virtual memory.' },
    { type: 'check', prompt: 'Which technique lets many print jobs wait on disk for a slow printer?', options: ['Paging', 'Spooling', 'Polling', 'Swapping'], correct: 1, right: 'Correct! Spooling queues jobs for slow devices.', wrong: 'The queue of jobs waiting for the printer is called spooling.' },
  ],
  questions: questions(C23, [
    ['Memory divided into equal fixed-size blocks is called:', ['Segmentation', 'Paging', 'Spooling', 'Buffering'], 1, 'Paging uses fixed-size pages.', 'Fixed size means paging.'],
    ['Which method moves data between a device and memory without using the CPU?', ['Polling', 'DMA', 'Interrupt', 'Swapping'], 1, 'Direct Memory Access transfers data by itself.', 'D for direct.'],
    ['Part of the hard disk used as extra RAM is:', ['Cache', 'Virtual memory', 'ROM', 'Register'], 1, 'Virtual memory extends RAM using disk space.', 'Not real RAM.'],
    ['In which method does the CPU keep checking whether a device is ready?', ['DMA', 'Interrupt-driven I/O', 'Polling', 'Spooling'], 2, 'Polling means repeatedly asking the device.', 'Like asking again and again.'],
    ['Which of these is a file system used by Windows?', ['NTFS', 'HTML', 'TCP', 'SQL'], 0, 'NTFS and FAT are Windows file systems.', 'Not a language or protocol.'],
    ['Reading a record by going straight to it, without reading the ones before, is:', ['Sequential access', 'Direct access', 'Buffering', 'Swapping'], 1, 'Direct access jumps to the record needed.', 'Direct means straight there.'],
  ]),
};

/* ------------------------------------------------------------------ Module 3 */

const networks: Lesson = {
  id: C31,
  title: 'Networks, Topologies and Devices',
  minutes: 7,
  xp: 40,
  blocks: [
    { type: 'text', text: 'A **network** links computers so that they can share data, files and devices such as printers. Networks are named by their size.' },
    { type: 'formula', title: 'Types of network', lines: ['LAN: local area network, one building or school', 'MAN: metropolitan area network, a town or city', 'WAN: wide area network, countries or the world (the Internet)'] },
    { type: 'formula', title: 'Topologies', lines: ['Star: every device connects to a central switch. One cable fails, only that device is lost', 'Bus: all devices share one cable. Cheap, but one break stops everything', 'Ring: each device connects to two neighbours in a loop', 'Mesh: devices connect to many others. Very reliable, but expensive', 'Tree: stars joined together in layers'] },
    { type: 'formula', title: 'Network devices', lines: ['Network card (NIC): connects a computer to the network', 'Hub: repeats data to every device', 'Switch: sends data only to the device that needs it', 'Router: joins networks and chooses the path for data', 'Modem: converts between digital and analogue signals', 'Bridge: joins two LANs; gateway: joins different types of network', 'Repeater: boosts a weakening signal'] },
    { type: 'definition', term: 'Client-server and peer-to-peer', text: 'In a **client-server** network a powerful server stores resources and clients ask for them. In a **peer-to-peer** network every computer is equal and shares directly.' },
    { type: 'takeaway', text: 'A **star** network is the most common in schools: it is easy to add devices and one fault does not stop the others. Its weak point is the central switch.' },
    { type: 'check', prompt: 'Which device joins different networks and chooses the best path for data?', options: ['Hub', 'Repeater', 'Router', 'Network card'], correct: 2, right: 'Correct! Routers connect networks and route packets.', wrong: 'A hub only repeats. The device that routes data between networks is the router.' },
  ],
  questions: questions(C31, [
    ['A school computer room network in one building is a:', ['WAN', 'LAN', 'MAN', 'Internet'], 1, 'A network in one building is a local area network.', 'Local.'],
    ['In which topology does the failure of one cable stop the whole network?', ['Star', 'Mesh', 'Bus', 'Tree'], 2, 'In a bus every device shares one backbone cable.', 'One shared cable.'],
    ['Which device sends data only to the computer that needs it?', ['Hub', 'Switch', 'Repeater', 'Modem'], 1, 'A switch learns who is connected and forwards data only there.', 'The smart one, not the hub.'],
    ['A network where one powerful computer stores files for the others is:', ['Peer-to-peer', 'Client-server', 'Mesh', 'Ring'], 1, 'The server serves, the clients request.', 'Server in the name.'],
    ['Which topology is the most reliable but the most expensive?', ['Bus', 'Ring', 'Mesh', 'Star'], 2, 'Mesh has many paths, so it needs many cables.', 'Many links.'],
    ['What does a modem do?', ['Joins two LANs', 'Converts between digital and analogue signals', 'Stores web pages', 'Prints files'], 1, 'Modem means modulator-demodulator.', 'It connects to the telephone line.'],
  ]),
};

const dataComm: Lesson = {
  id: C32,
  title: 'Data Communication, Protocols and Security',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Data travels between computers in different ways, follows agreed rules called **protocols**, and has to be protected from loss, errors and attackers.' },
    { type: 'formula', title: 'Modes and methods', lines: ['Simplex: one direction only (radio, TV)', 'Half duplex: both directions, but one at a time (walkie-talkie)', 'Full duplex: both directions at once (telephone)', 'Serial: one bit at a time; parallel: several bits at once', 'Synchronous: sent in timed blocks; asynchronous: one character at a time with start and stop bits'] },
    { type: 'definition', term: 'Parity bit', text: 'A **parity bit** is an extra bit added to detect errors. With **even parity** the total number of 1s, including the parity bit, must be even.' },
    { type: 'example', title: 'Even parity', question: 'Add an even parity bit to the data 1011001', steps: ['Count the 1s in 1011001: there are four', 'Four is already even, so the parity bit is 0'], answer: 'Parity bit 0, giving 01011001' },
    { type: 'formula', title: 'Protocols and models', lines: ['TCP/IP: the rules of the Internet', 'HTTP: web pages; FTP: file transfer; SMTP/POP: email', 'OSI model, 7 layers: Physical, Data link, Network, Transport, Session, Presentation, Application'] },
    { type: 'formula', title: 'Protecting data', lines: ['Malware: viruses, worms, Trojans, spyware (use antivirus, scan files)', 'Firewall: blocks unauthorised traffic', 'Encryption: scrambles data so only the key holder can read it', 'Backup: a copy kept safely in case of loss', 'Passwords and user names: control who gets in', 'Checksum and CRC: detect errors in transmitted data'] },
    { type: 'takeaway', text: 'A parity bit **detects** a single-bit error but cannot say which bit is wrong. A Hamming code can also **correct** it.' },
    { type: 'check', prompt: 'Which mode lets both sides send at the same time?', options: ['Simplex', 'Half duplex', 'Full duplex', 'Serial'], correct: 2, right: 'Correct! A telephone call is full duplex.', wrong: 'Simplex is one way, half duplex takes turns. Both at once is full duplex.' },
  ],
  questions: questions(C32, [
    ['Which transmission mode is used by radio broadcasting?', ['Simplex', 'Half duplex', 'Full duplex', 'Parallel'], 0, 'Radio sends one way only, to listeners.', 'One direction.'],
    ['What even parity bit should be added to 1101?', ['0', '1', '2', 'No bit is needed'], 1, 'There are three 1s. Adding a 1 makes four, which is even.', 'Make the number of 1s even.'],
    ['Which device or program blocks unauthorised traffic into a network?', ['Firewall', 'Modem', 'Compiler', 'Hub'], 0, 'A firewall filters what may enter or leave.', 'A wall against attackers.'],
    ['Which protocol is used to transfer web pages?', ['SMTP', 'FTP', 'HTTP', 'POP'], 2, 'HTTP is the HyperText Transfer Protocol.', 'The web address starts with it.'],
    ['How many layers does the OSI reference model have?', ['4', '5', '7', '9'], 2, 'The OSI model has seven layers.', 'Seven.'],
    ['Scrambling data so that only someone with the key can read it is:', ['Encryption', 'Compression', 'Spooling', 'Backup'], 0, 'Encryption protects data in storage or in transit.', 'Think of a secret code.'],
  ]),
};

/* ------------------------------------------------------------------ Module 4 */

const dataStructures: Lesson = {
  id: C41,
  title: 'Data Structures: Arrays, Stacks and Queues',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'A **data structure** organises data so that a program can store and use it efficiently. The simple types are character, integer, real and Boolean. Larger structures group them.' },
    { type: 'formula', title: 'Common structures', lines: ['Array: items of the same type, found by an index (1D, 2D)', 'Record: items of different types about one thing (name, age, mark)', 'String: an array of characters', 'Linked list: items joined by pointers', 'Stack, queue, binary tree, hash table'] },
    { type: 'definition', term: 'Stack', text: 'A **stack** is **LIFO**, last in first out. You **push** an item on the top and **pop** the top item off. It is used for undo and for function calls.' },
    { type: 'definition', term: 'Queue', text: 'A **queue** is **FIFO**, first in first out. Items join at the **rear** (enqueue) and leave from the **front** (dequeue), like people at a bank.' },
    { type: 'example', title: 'Following a stack', question: 'An empty stack: push 3, push 5, pop, push 7, pop. What is left?', steps: ['push 3 gives [3]; push 5 gives [3, 5]', 'pop removes 5 gives [3]', 'push 7 gives [3, 7]; pop removes 7 gives [3]'], answer: '[3]' },
    { type: 'definition', term: 'Binary search tree', text: 'In a **binary search tree** each node has at most two children. Smaller values go left, larger values go right. Reading it **in-order** (left, node, right) gives the values sorted.' },
    { type: 'takeaway', text: 'A 2D array with 3 rows and 4 columns holds 3 × 4 = **12** items. Arrays have a fixed size, but linked lists can grow because they use pointers.' },
    { type: 'check', prompt: 'A queue has A, B, C added in that order. Which is removed first?', options: ['A', 'B', 'C', 'Any'], correct: 0, right: 'Correct! First in, first out.', wrong: 'A queue is FIFO, so the first one added, A, leaves first.' },
  ],
  questions: questions(C41, [
    ['Which structure follows the rule “last in, first out”?', ['Queue', 'Stack', 'Array', 'Record'], 1, 'A stack removes the most recent item first.', 'LIFO.'],
    ['Items 1, 2, 3 are pushed onto a stack and then one pop is done. What is popped?', ['1', '2', '3', 'Nothing'], 2, 'The last item pushed, 3, is on top.', 'The top.'],
    ['How many items does a 2D array of 5 rows and 6 columns hold?', ['11', '25', '30', '36'], 2, '5 × 6 = 30 items.', 'Rows times columns.'],
    ['Which structure is best to store a student’s name, age and mark together?', ['Array', 'Record', 'Stack', 'Queue'], 1, 'A record groups items of different types.', 'Different types.'],
    ['The values 8, 3, 10, 1, 6 are inserted into a binary search tree. The in-order reading is:', ['8, 3, 10, 1, 6', '1, 3, 6, 8, 10', '10, 8, 6, 3, 1', '3, 1, 6, 8, 10'], 1, 'In-order traversal of a binary search tree gives sorted order.', 'Left, node, right gives sorted.'],
    ['What is the advantage of a linked list over an array?', ['It can grow and shrink easily', 'It is always faster to search', 'It needs no memory', 'It cannot be changed'], 0, 'Pointers let nodes be added or removed without moving the others.', 'Think of size.'],
  ]),
};

const algorithms: Lesson = {
  id: C42,
  title: 'Algorithms: Sorting, Searching and Efficiency',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'An **algorithm** is a finite, step-by-step set of instructions that solves a problem. A good algorithm is clear, correct, finite and efficient. It can be shown as a **flowchart** or in **pseudocode**, and built with three **control structures**: sequence, selection (if) and iteration (loops).' },
    { type: 'formula', title: 'Searching', lines: ['Sequential search: check every item in turn', 'Binary search: the list must be sorted; check the middle and discard half each time'] },
    { type: 'example', title: 'One pass of bubble sort', question: 'Sort 5, 1, 4, 2 into ascending order. What does the list look like after the first pass?', steps: ['Compare 5 and 1: swap → 1, 5, 4, 2', 'Compare 5 and 4: swap → 1, 4, 5, 2', 'Compare 5 and 2: swap → 1, 4, 2, 5'], answer: '1, 4, 2, 5 (the biggest value has bubbled to the end)' },
    { type: 'formula', title: 'Sorting methods', lines: ['Bubble sort: compares neighbours and swaps; simple but slow', 'Insertion sort: builds a sorted list by inserting each item in its place', 'Merge sort: divide and conquer; split, sort the halves, merge'] },
    { type: 'definition', term: 'Recursion', text: '**Recursion** is when a function calls itself. It needs a **base case** that stops it, for example factorial: n! = n × (n−1)! with 0! = 1, so 5! = 120. Each call uses the stack, so deep recursion uses a lot of memory.' },
    { type: 'formula', title: 'Big-O notation', lines: ['O(1): constant time', 'O(log n): binary search', 'O(n): sequential search', 'O(n²): bubble sort and insertion sort in the worst case'] },
    { type: 'takeaway', text: 'Binary search on 16 sorted items needs at most **5** comparisons (log₂16 = 4, plus one), but sequential search may need 16. Always **dry run** an algorithm with a trace table to test it.' },
    { type: 'check', prompt: 'What must be true of a list before a binary search?', options: ['It has an even length', 'It is sorted', 'It contains numbers only', 'It has no duplicates'], correct: 1, right: 'Correct! Halving the list only works on sorted data.', wrong: 'Binary search discards half by comparing with the middle, so the data must be sorted.' },
  ],
  questions: questions(C42, [
    ['After the first pass of bubble sort on 4, 3, 2, 1 (ascending), the list is:', ['3, 2, 1, 4', '1, 2, 3, 4', '4, 3, 2, 1', '3, 4, 2, 1'], 0, '4 is swapped to the end: 3, 2, 1, 4.', 'The largest bubbles to the end.'],
    ['Which sorting method uses “divide and conquer”?', ['Bubble sort', 'Merge sort', 'Sequential sort', 'Selection by hand'], 1, 'Merge sort splits the list, sorts the halves and merges them.', 'It merges.'],
    ['What is 4! (factorial)?', ['10', '16', '24', '12'], 2, '4 × 3 × 2 × 1 = 24.', 'Multiply down to 1.'],
    ['What stops a recursive function from calling itself for ever?', ['A loop', 'The base case', 'A pointer', 'A compiler'], 1, 'The base case returns without another call.', 'The simplest case.'],
    ['Which has the better efficiency for a large sorted list?', ['Sequential search, O(n)', 'Binary search, O(log n)', 'Both are the same', 'Neither works'], 1, 'O(log n) grows much more slowly than O(n).', 'Halving each time.'],
    ['A trace table is used to:', ['Draw a network', 'Dry run an algorithm and test it', 'Store a database', 'Compress files'], 1, 'A trace table records variable values as the algorithm runs.', 'It tracks values.'],
  ]),
};

/* ------------------------------------------------------------------ Module 5 */

const programming: Lesson = {
  id: C51,
  title: 'Programming Concepts and Paradigms',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'A **program** is an algorithm written in a programming language. **Low-level** languages (machine code, assembly) are close to the hardware and fast but hard to write. **High-level** languages (Pascal, C, Python, Java) are close to human language and portable.' },
    { type: 'formula', title: 'Programming paradigms', lines: ['Imperative: step-by-step commands (C, Pascal)', 'Declarative: say what is wanted, not how (SQL, Prolog)', 'Object-oriented: programs built from objects (Java, C#, Python)', 'Functional: programs built from functions', 'Event-driven: the program reacts to events such as clicks'] },
    { type: 'formula', title: 'Object-oriented ideas', lines: ['Class: the blueprint', 'Object: one thing made from the class', 'Encapsulation: data and methods kept together, details hidden', 'Inheritance: a new class gets features from another', 'Polymorphism: one name, different behaviour'] },
    { type: 'formula', title: 'Types of error', lines: ['Syntax error: breaks the rules of the language; found when translating', 'Logic error: the program runs but gives wrong results', 'Run-time error: stops the program while it runs (divide by zero)'] },
    { type: 'example', title: 'Tracing a loop', question: 'x = 1; while x < 20: x = x × 2. What is x when the loop ends?', steps: ['x goes 1, 2, 4, 8, 16', '16 < 20 so the loop runs again: x = 32', '32 is not less than 20, so it stops'], answer: '32' },
    { type: 'definition', term: 'Function and procedure', text: 'A **function** returns a value; a **procedure** does a job without returning a value. A **local** variable exists only inside its subroutine; a **global** variable can be used anywhere.' },
    { type: 'takeaway', text: 'Test with data and debug with **breakpoints** and **tracing**. A syntax error is caught by the translator, but a logic error needs testing to find.' },
    { type: 'check', prompt: 'A program runs without any message but calculates the wrong total. This is a:', options: ['Syntax error', 'Logic error', 'Run-time error', 'Translation error'], correct: 1, right: 'Correct! The rules were followed, but the logic is wrong.', wrong: 'No rule was broken and nothing crashed, so it is a logic error.' },
  ],
  questions: questions(C51, [
    ['Which feature of OOP hides the details of an object and keeps data with its methods?', ['Inheritance', 'Encapsulation', 'Recursion', 'Compilation'], 1, 'Encapsulation bundles and protects data.', 'It encloses data.'],
    ['A class “Car” gives rise to the object “myCar”. The class is the:', ['Blueprint', 'Variable', 'Error', 'Loop'], 0, 'A class is the blueprint from which objects are made.', 'Blueprint.'],
    ['Dividing by zero while the program is running is a:', ['Syntax error', 'Logic error', 'Run-time error', 'Compiler warning'], 2, 'It stops the program at run time.', 'It happens while running.'],
    ['Which language type is closest to the machine?', ['High-level', 'Assembly (low-level)', 'Declarative', 'Natural language'], 1, 'Assembly language is low-level.', 'Near the hardware.'],
    ['x = 3; repeat x = x + 2 until x > 10. What is x at the end?', ['9', '10', '11', '13'], 2, 'x goes 5, 7, 9, 11. At 11, x > 10, so it stops.', 'Stop when above 10.'],
    ['A subroutine that returns a value is called a:', ['Function', 'Procedure', 'Class', 'Pointer'], 0, 'A function returns a value to the caller.', 'It gives something back.'],
  ]),
};

/* ------------------------------------------------------------------ Module 6 */

const softDev1: Lesson = {
  id: C61,
  title: 'Software Development Models and Testing',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'Software development is the process of turning a need into a working program. It has phases: requirements, design, coding, testing and maintenance. A **model** sets the order of those phases.' },
    { type: 'formula', title: 'Development models', lines: ['Waterfall: each phase is finished before the next; simple but inflexible', 'Prototype: build a quick working sample, get feedback, improve', 'Spiral: repeated cycles with risk analysis; good for large risky projects', 'RAD: rapid application development; fast with user involvement'] },
    { type: 'formula', title: 'Requirements and design', lines: ['Elicit requirements: interviews, questionnaires, observation', 'User requirements: what the user wants', 'Technical requirements: the hardware and software needed', 'Design: data and data structures, architecture, interface, algorithms, test data'] },
    { type: 'definition', term: 'Verification and validation', text: '**Verification** asks “are we building the product right?” (checking against the design). **Validation** asks “are we building the right product?” (does it meet the user’s needs).' },
    { type: 'formula', title: 'Testing methods', lines: ['Unit testing: each small part on its own', 'Integration testing: parts working together', 'Smoke testing: a quick check that the main functions work', 'Regression testing: re-testing after a change to be sure nothing broke', 'Acceptance testing: the user confirms it meets the need'] },
    { type: 'takeaway', text: 'Choose **waterfall** when requirements are clear and fixed, and **prototype or spiral** when requirements are uncertain and change often.' },
    { type: 'check', prompt: 'Which testing is done after a change, to make sure old features still work?', options: ['Unit testing', 'Regression testing', 'Acceptance testing', 'Smoke testing'], correct: 1, right: 'Correct! Regression testing checks that nothing was broken.', wrong: 'Re-testing old features after a change is regression testing.' },
  ],
  questions: questions(C61, [
    ['Which model builds a quick working sample for users to try, then improves it?', ['Waterfall', 'Prototype', 'Spiral only', 'Regression'], 1, 'Prototyping uses early samples and feedback.', 'A sample first.'],
    ['In the waterfall model:', ['Phases repeat in cycles', 'Each phase is completed before the next begins', 'There is no testing', 'The user writes the code'], 1, 'Waterfall moves down the phases in order.', 'Like a waterfall.'],
    ['Checking that the finished software meets the user’s real needs is:', ['Verification', 'Validation', 'Compilation', 'Debugging'], 1, 'Validation checks the right product was built.', 'Right product.'],
    ['Testing each small module on its own is called:', ['Unit testing', 'Integration testing', 'Acceptance testing', 'Smoke testing'], 0, 'A unit is one small part.', 'One unit.'],
    ['Which is a way of gathering user requirements?', ['A questionnaire', 'A compiler', 'A firewall', 'A loop'], 0, 'Questionnaires and interviews collect requirements.', 'Ask the users.'],
    ['The user signs off the system as meeting their need in:', ['Unit testing', 'Regression testing', 'Acceptance testing', 'Smoke testing'], 2, 'Acceptance testing is the final agreement by the user.', 'The user accepts it.'],
  ]),
};

/* ------------------------------------------------------------------ Module 7 */

const project: Lesson = {
  id: C71,
  title: 'Spreadsheets, Databases and a Computing Project',
  minutes: 8,
  xp: 50,
  blocks: [
    { type: 'text', text: 'In the Computer Science project you build a small computing solution for a real need, such as a school report-card system or a shop’s stock list. It has four steps: start, plan, execute and close.' },
    { type: 'formula', title: 'Project steps', lines: ['Start: find a need, interview people, document the findings', 'Plan: use cases, break the job into parts, timelines, hardware, costs', 'Execute: set up the tools, code, test, debug', 'Close: demo to the client, write a report, get acceptance'] },
    { type: 'formula', title: 'Useful spreadsheet formulae', lines: ['=SUM(B2:B6) adds a range', '=AVERAGE(B2:B6)', '=IF(C2>=50,"Pass","Fail")', '=COUNTIF(C2:C20,">=50") counts matching cells', '=VLOOKUP(A2,Table,2,FALSE) looks a value up in a table', '$B$1 is an absolute reference: it does not change when copied'] },
    { type: 'example', title: 'Using IF', question: 'Cell C2 holds 62. What does =IF(C2>=50,"Pass","Fail") show?', steps: ['The test C2 >= 50 is 62 >= 50, which is true', 'IF shows the first value when the test is true'], answer: 'Pass' },
    { type: 'formula', title: 'Databases and the web', lines: ['RDBMS: tables, queries, forms, reports', 'SQL: SELECT name FROM students WHERE mark > 50;', 'HTML builds the page; PHP talks to the MySQL database', 'A login page stores a user name and a password in a table'] },
    { type: 'takeaway', text: 'Use **absolute references** ($) for a value that must stay fixed, such as a tax rate, when you copy a formula down a column.' },
    { type: 'check', prompt: 'Which function counts how many cells meet a condition?', options: ['SUM', 'COUNTIF', 'AVERAGE', 'VLOOKUP'], correct: 1, right: 'Correct! COUNTIF counts the cells that match.', wrong: 'SUM adds and AVERAGE averages. Counting with a condition is COUNTIF.' },
  ],
  questions: questions(C71, [
    ['Cells B2 to B5 hold 10, 20, 30, 40. What does =SUM(B2:B5) give?', ['60', '100', '40', '10'], 1, '10 + 20 + 30 + 40 = 100.', 'Add all four.'],
    ['Which reference stays fixed when a formula is copied down?', ['B1', '$B$1', 'B$', 'C1'], 1, 'The dollar signs make the reference absolute.', 'The dollars lock it.'],
    ['Which SQL statement gets the names of students with marks above 50?', ['SELECT name FROM students WHERE mark > 50;', 'DELETE name FROM students;', 'UPDATE students SET mark = 50;', 'CREATE name WHERE mark;'], 0, 'SELECT with WHERE retrieves matching rows.', 'Which one reads data?'],
    ['At which project step is a demo given to the client?', ['Start', 'Plan', 'Execute', 'Close'], 3, 'The demo and acceptance happen at the close.', 'The end.'],
    ['=IF(C2>=50,"Pass","Fail") with C2 = 40 shows:', ['Pass', 'Fail', '40', 'Error'], 1, '40 >= 50 is false, so the second value, Fail, is shown.', 'Is 40 at least 50?'],
    ['Which language usually connects a web page to a MySQL database?', ['PHP', 'WinZip', 'BIOS', 'NTFS'], 0, 'PHP is used on the server to talk to MySQL.', 'The server-side one.'],
  ]),
};

/* ------------------------------------------------------------------ Units */

export const csLowerUnits: Unit[] = [
  { id: 'cs-al-1', title: 'Computer Applications and Socio-economic Implications', short: 'Applications', blurb: 'Computer systems, ergonomics, crime and the law', lessons: [systemsImpact] },
  { id: 'cs-al-2', title: 'Software', short: 'Software', blurb: 'Software types, translators and the operating system', lessons: [softwareTypes, processes, memoryFiles] },
  { id: 'cs-al-3', title: 'Computer Networks, Data Communication and Security', short: 'Networks', blurb: 'Topologies, devices, protocols and security', lessons: [networks, dataComm] },
  { id: 'cs-al-4', title: 'Data Structures and Algorithms', short: 'Algorithms', blurb: 'Stacks, queues, trees, sorting, searching and Big-O', lessons: [dataStructures, algorithms] },
  { id: 'cs-al-5', title: 'Programming', short: 'Programming', blurb: 'Paradigms, OOP, errors and debugging', lessons: [programming] },
  { id: 'cs-al-6', title: 'Software Development I', short: 'Dev I', blurb: 'Development models, requirements and testing', lessons: [softDev1] },
  { id: 'cs-al-7', title: 'Computer Science Project', short: 'Project', blurb: 'Planning a project, spreadsheets and SQL', lessons: [project] },
];

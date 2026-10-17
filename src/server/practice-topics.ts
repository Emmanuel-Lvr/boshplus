import digests from '@/academic/syllabus/digests.json';
import outline from '@/academic/syllabus/gce-outline.json';
import { getSubject } from '@/academic/subjects';
import { getOfficialSpecialty, resolveSpecialtyId, specialtyTitle } from '@/academic/syllabus';
import type { AcademicProfile } from '@/academic/types';

export interface PracticeTopic {
  id: string;
  title: string;
  /** What the topic covers, given to the question writer as context. */
  hint?: string;
}

export interface TopicGroup {
  /** The subject id for GCE, the specialty id for HND / BTS. */
  id: string;
  name: string;
  topics: PracticeTopic[];
}

/**
 * Topic headings from the syllabuses we hold: the three the GCE Board publishes for free (camgceb.org), and the Lower and
 * Upper Sixth Biology syllabus (A0710; see docs/gce-syllabuses/official/A0710-biology-digest.txt). Other GCE subjects use the
 * unofficial outline gathered from public websites (see docs/gce-syllabuses). The Biology topics keep the syllabus's own
 * order and names, Lower Sixth first, then Upper Sixth; "Philosophy of Biology" (how to study biology) is left out because
 * it has nothing a multiple-choice question could test.
 */
const BOARD_TOPICS: Record<string, { title: string; hint: string }[]> = {
  O0550: [
    { title: 'Map Reading and Interpretation', hint: 'map skills: marginal information, conventional signs, grid references, directions and bearings, scale, relief, drainage, land use' },
    { title: 'Physical Geography', hint: 'the earth in the solar system, hydrology, meteorology and climatology, weather elements and climate' },
    { title: 'Human Geography', hint: 'population, settlement, economic activities, with examples from less and more industrialised countries' },
    { title: 'The Geography of Cameroon', hint: 'human and physical geography of Cameroon' },
  ],
  O0590: [
    { title: 'The Foundation of Logic', hint: 'what logic is, its uses and the three operations of the mind' },
    { title: 'Simple Apprehension: Words and Terms', hint: 'terms, their kinds, extension and comprehension' },
    { title: 'Definitions and Logical Division', hint: 'rules of definition and of division' },
    { title: 'Propositions', hint: 'kinds of proposition, quality and quantity, the square of opposition' },
    { title: 'Introduction to Symbolic Logic', hint: 'negation, conjunction, disjunction, material implication, bi-conditional, truth tables' },
    { title: 'Reasoning and Immediate Inference', hint: 'opposition, conversion, obversion' },
    { title: 'Mediate Inference (Syllogism)', hint: 'figures, moods and rules of the categorical syllogism' },
    { title: 'Other Types of Arguments', hint: 'hypothetical, disjunctive and other argument forms' },
    { title: 'Informal Fallacies', hint: 'fallacies of language, relevance and ambiguity' },
  ],
  A0710: [
    { title: 'Microscopy (Lower Sixth)', hint: 'types and uses of microscopes, light vs electron microscope, parts of the light microscope, wet mounts, magnification and measuring size' },
    { title: 'Organisms and the Variety of Life (Lower Sixth)', hint: 'taxonomy, classification, binomial nomenclature, five kingdoms; viruses, bacteria, protoctista, fungi, plants and animals: characteristics, life cycles, importance' },
    { title: 'Biomolecules (Lower Sixth)', hint: 'carbohydrates, lipids, proteins and nucleic acids: elements, structure, sources, functions, food tests, DNA vs RNA' },
    { title: 'Gene Control and Protein Synthesis (Lower Sixth)', hint: 'genetic code, introns and exons, Jacob-Monod hypothesis, DNA replication, transcription and translation' },
    { title: 'Enzymology (Lower Sixth)', hint: 'properties, classification and structure of enzymes, cofactors, mechanism of action, factors affecting activity, inhibitors, uses' },
    { title: 'Cytology (Lower Sixth)', hint: 'plant and animal cells, cell wall, membrane and transport (diffusion, osmosis, active transport), organelles, hypotonic, hypertonic and isotonic solutions' },
    { title: 'Plant Tissues (Lower Sixth)', hint: 'classification of plant tissues, xylem and phloem: location, function, maintenance' },
    { title: 'Animal Tissues (Lower Sixth)', hint: 'levels of organisation, classification, structure, function, location, body systems, related diseases' },
    { title: 'Environmental Biology (Lower Sixth)', hint: 'ecosystems, energy flow, carbon, nitrogen and water cycles, food chains and pyramids, succession, pollution, climate change, conservation, natural disasters' },
    { title: 'Biotechnology and Genetic Engineering (Lower Sixth)', hint: 'biotechnological processes, food technology, genetic engineering, insulin, DNA fingerprinting and PCR, monoclonal antibodies, genetic counselling' },
    { title: 'Agriculture: Plant Production (Lower Sixth)', hint: 'soil, fertilizers and amendments, plant nutrition, plant diseases, farming methods, sustainable farming, Cameroon crops' },
    { title: 'Coordination in Plants (Upper Sixth)', hint: 'plant hormones, tropism, nastism and taxism, photoperiodism, phytochrome, vernalisation, gibberellins and dormancy' },
    { title: 'Growth and Development in Plants and Insects (Upper Sixth)', hint: 'types of growth, growth curves, primary growth in flowering plants, growth in insects and its hormones, apical dominance' },
    { title: 'Nutrition in Plants (Upper Sixth)', hint: 'mineral nutrition and deficiency, transpiration, photosynthesis (pigments, spectra, light and dark reactions, C3, C4 and CAM), translocation' },
    { title: 'Gaseous Exchange and Cellular Respiration (Upper Sixth)', hint: 'gaseous exchange in plants, respiratory surfaces and pigments, aerobic and anaerobic respiration, glycolysis, TCA cycle, electron transport' },
    { title: 'Reproduction in Plants (Upper Sixth)', hint: 'vegetative propagation, flower structure, pollination, fertilization, fruits and seed dispersal, seed germination' },
    { title: 'Classical Genetics (Upper Sixth)', hint: 'Mendel and Morgan, monohybrid and dihybrid crosses, gene interaction, multiple alleles, linkage, interpreting genetic results' },
    { title: 'Evolution (Upper Sixth)', hint: 'Malthus, Wallace and Darwin, Darwinism and neo-Darwinism, sources of variation, mechanisms of evolution and speciation' },
    { title: 'Nutrition in Animals and Humans (Upper Sixth)', hint: 'classes of food, balanced diet, the digestive system and its diseases, absorption' },
    { title: 'Transport in Animals and Humans (Upper Sixth)', hint: 'blood vessels, the heart, blood groups and diseases, lymphatic system, immune system, first aid for bleeding' },
    { title: 'Gaseous Exchange and Respiratory Diseases (Upper Sixth)', hint: 'the human respiratory system, ventilation and its control, respiratory diseases, effects of smoking' },
    { title: 'Homeostasis (Upper Sixth)', hint: 'control of body temperature, blood sugar, water and salt, pH, ventilation and heart rate, diabetes' },
    { title: 'Excretion and Osmoregulation (Upper Sixth)', hint: 'the excretory system, kidney structure and urine formation, water balance, liver, diseases' },
    { title: 'Reproduction in Humans (Upper Sixth)', hint: 'reproductive systems, puberty, gamete formation, fertilization to birth, pregnancy, birth control, STIs and HIV/AIDS' },
    { title: 'Growth and Development in Humans (Upper Sixth)', hint: 'factors affecting growth in humans, disorders, harmful and helpful practices' },
    { title: 'Genetics in Humans (Upper Sixth)', hint: 'mutation, variation, population genetics, genetic diseases and counselling, pedigrees' },
    { title: 'Coordination in Animals (Upper Sixth)', hint: 'eye, ear, nose and skin, neurons and impulse transmission, brain and spinal cord, reflexes, endocrine glands and hormones' },
    { title: 'Support and Movement (Upper Sixth)', hint: 'types of skeleton, the human skeleton, long bone, joints, muscles, disorders, first aid for fractures' },
    { title: 'First Aid (Upper Sixth)', hint: 'rules and first aid box, first aid for sports injuries, road accidents, animal bites, asthma' },
    { title: 'Agriculture: Animal Production (Upper Sixth)', hint: 'rearing techniques, animal nutrition and rations, animal diseases, sustainable rearing of snail, bee, fish, birds and livestock' },
  ],
  A0730: [
    { title: 'Reading Comprehension', hint: 'understanding and answering questions on passages' },
    { title: 'Grammar', hint: 'tenses, modals, reported speech, sentence structure, punctuation, word order' },
    { title: 'Vocabulary', hint: 'word choice, affixes, idioms, figures of speech, synonyms and antonyms' },
    { title: 'Speech Work', hint: 'sounds, stress and intonation of English' },
    { title: 'Composition', hint: 'narrative, descriptive, expository and argumentative writing, letters' },
    { title: 'Summary Writing', hint: 'selecting and condensing the main points of a passage' },
    { title: 'Text Reconstruction and Editing', hint: 'rewriting and correcting texts' },
    { title: 'Prescribed Texts', hint: 'themes, characters and style in the set texts' },
    { title: 'Creative Writing', hint: 'writing stories, poems and other creative pieces' },
  ],
  A0795: [
    { title: 'Computer Applications and Socio-economic Implications (Lower Sixth)', hint: 'computer system and devices, communication tools, general purpose applications, ergonomics, green computing, computer crime, copyright, data protection, BCS, IEEE and ACM codes' },
    { title: 'Software and Operating Systems (Lower Sixth)', hint: 'system and application software, licences, compilation stages, types of OS, process states, scheduling (FCFS, SJF, round robin), deadlock, memory (paging, segmentation, virtual memory), I/O, file systems' },
    { title: 'Computer Networks, Data Communication and Security (Lower Sixth)', hint: 'LAN, MAN, WAN, topologies, network devices, transmission media, simplex and duplex, malware, firewall, encryption, parity and checksums, OSI and TCP/IP, internet services' },
    { title: 'Data Structures and Algorithms (Lower Sixth)', hint: 'data types, arrays, records, linked lists, stacks, queues, binary trees, flowcharts and pseudocode, design strategies, sorting and searching, recursion, Big-Oh' },
    { title: 'Programming (Lower Sixth)', hint: 'language classification, paradigms, OOP concepts, syntax and semantics, variables, loops, functions and procedures, errors and debugging, sorting and searching code' },
    { title: 'Software Development I (Lower Sixth)', hint: 'development models (waterfall, RAD, spiral, prototype), requirements, design, verification and validation, testing types, project management activities' },
    { title: 'Computer Science Project (Lower Sixth)', hint: 'starting an IT business, job planning, spreadsheet functions and formulae, RDBMS and SQL basics, HTML with PHP and MySQL, object-oriented programs' },
    { title: 'Computer Organization and Architecture (Upper Sixth)', hint: 'computer types, RISC and CISC, Von Neumann and Flynn, CPU and memory hierarchy, fetch-decode-execute, interrupts, assembly language and addressing modes' },
    { title: 'Binary Arithmetic, Logic Gates and Digital Circuits (Upper Sixth)', hint: 'number bases, one\'s and two\'s complement, BCD, logic gates, truth tables, Boolean algebra, De Morgan, Karnaugh maps, adders and flip-flops' },
    { title: 'Information Systems (Upper Sixth)', hint: 'components of an IS, TPS, MIS, DSS, EIS, GIS, information flow, management levels, data flow diagrams, development phases' },
    { title: 'Database Systems (Upper Sixth)', hint: 'database types, keys and relationships, joins, referential integrity, ER diagrams, normalisation to BCNF, dependencies, SQL, PHP and MySQL' },
    { title: 'Software Development II (Upper Sixth)', hint: 'problem-solving strategies, algorithm complexity, finite state machines and Turing machines, SDLC, data collection, testing and test data, debugging, maintenance, Gantt and PERT, critical path' },
  ],
  A0796: [
    { title: 'Computing Systems and Components (Lower Sixth)', hint: 'generations of computers, memory and storage, RISC and CISC, interrupts, operating systems and commands, file formats and compression, troubleshooting, ergonomics' },
    { title: 'Impacting Society with Digital Technology (Lower Sixth)', hint: 'information systems (TPS, MIS, DSS, EIS, GIS), monitoring and control, automation, AI, AR and VR, effects of ICT, legislation, digital divide, computer crime' },
    { title: 'Building ICT Systems (Lower Sixth)', hint: 'SDLC models, relational databases, E-R diagrams, normalisation, SQL, testing, binary arithmetic, logic gates and Boolean algebra, UML, algorithms, programming paradigms' },
    { title: 'Communication, Resource Sharing and Information Security (Upper Sixth)', hint: 'network types and topologies, devices, transmission modes and media, protocols and OSI, internet services, e-commerce, security, HTML, CSS, JavaScript, PHP' },
    { title: 'Practical Problem Solving in the Digital World (Upper Sixth)', hint: 'project management, spreadsheet formulae and charts, RDBMS, cloud computing (SaaS, PaaS, IaaS), green computing, object-oriented programming, mini projects' },
  ],
  O0595: [
    { title: 'Operating System and Networks (Form 3)', hint: 'network types and topologies, client-server and peer to peer, IP addressing, network equipment, the Internet, ISPs, search engines, social networks, the role of the operating system' },
    { title: 'Application Packages and Algorithm Concepts (Form 3)', hint: 'word processing and mail merge, spreadsheets, presentations, databases, algorithm characteristics, dry run' },
    { title: 'Hardware Systems and System Maintenance (Form 4)', hint: 'input and output devices, memory, processor, machine cycle, motherboard, system and application software, logic gates, viruses and antivirus, maintenance' },
    { title: 'Number Systems and Software Development Tools (Form 4)', hint: 'data and information, number bases and conversion, binary arithmetic, ASCII, units of measurement, file formats, data types, programming languages and paradigms, control structures' },
    { title: 'Information Systems and Data Resource Management (Form 5)', hint: 'types of information system, system development life cycle, feasibility study, data capture and validation, implementation methods, documentation, databases' },
    { title: 'Technology and Society, People and Computer Systems (Form 5)', hint: 'effects of computers on health, work and society, computer crime and malware, privacy, ethics, social networks, project management' },
    { title: 'Software Development and Projects (Form 5)', hint: 'algorithms and pseudocode, complexity, simple code, JavaScript, multimedia, web publishing, graphics, minor projects and reports' },
  ],
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** "Algebra & Functions (~25%): quadratics, ..." or "Pure Mathematics: Calculus (~25%): ..." -> title and hint. */
function splitDomain(line: string): { title: string; hint?: string } {
  const weighted = line.match(/^(.*?)\s*\(~?\d+%\)\s*:\s*(.*)$/);
  if (weighted) return { title: clean(weighted[1]), hint: clean(weighted[2]) || undefined };
  const colon = line.indexOf(':');
  return colon === -1 ? { title: clean(line) } : { title: clean(line.slice(0, colon)), hint: clean(line.slice(colon + 1)) || undefined };
}

/** Course units of a HND / BTS specialty, from the ministry programme: "- IGL111 Title: topics ...". */
function unitsOf(specialtyId: string): PracticeTopic[] {
  const text = (digests as Record<string, string>)[specialtyId] ?? '';
  const out: PracticeTopic[] = [];
  const seen = new Set<string>();
  for (const line of text.split('\n')) {
    const m = line.match(/^- ([A-Z]{2,7}\d{3}[A-Z]?) (.+?)(?::\s*(.*))?$/);
    if (!m || seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ id: m[1], title: clean(m[2]), hint: m[3] ? clean(m[3]).slice(0, 360) : undefined });
  }
  return out;
}

/** The topics a student can practise: grouped by subject for GCE, and by their specialty for HND / BTS. */
export function topicsFor(profile: AcademicProfile): TopicGroup[] {
  if (profile.path === 'HND' || profile.path === 'BTS') {
    const id = resolveSpecialtyId(profile.path, profile.specialization);
    const specialty = getOfficialSpecialty(id);
    if (!id || !specialty) return [];
    return [{ id, name: specialtyTitle(specialty), topics: unitsOf(id) }];
  }

  const level = profile.path === 'GCE_OL' ? 'O' : 'A';
  const groups: TopicGroup[] = [];
  for (const subjectId of profile.subjects) {
    const subject = getSubject(subjectId);
    if (!subject) continue;
    const code = subject.code;
    const board = code ? BOARD_TOPICS[`${level}${code.padStart(4, '0')}`] : undefined;
    const entry = code ? (outline as Record<string, { domains?: string[]; topics?: string[] }>)[`${level}${code}`] : undefined;
    let topics: PracticeTopic[] = [];
    if (board) topics = board.map((t, i) => ({ id: `${subjectId}:${i}`, ...t }));
    else if (entry?.domains) topics = entry.domains.map((d, i) => ({ id: `${subjectId}:${i}`, ...splitDomain(d) }));
    else if (entry?.topics) topics = entry.topics.map((d, i) => ({ id: `${subjectId}:${i}`, ...splitDomain(d) }));
    groups.push({ id: subjectId, name: subject.name, topics });
  }
  return groups;
}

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
 * Topic headings from the syllabuses we hold: the three the GCE Board publishes for free (camgceb.org), the Board's 2011 O Level
 * syllabuses supplied to the project (Mathematics, Additional Mathematics, English Language, French, Food and Nutrition,
 * Commerce) and A Level syllabuses (Philosophy, French, Further Mathematics, Food Science and Nutrition), the Ministry's O Level
 * Chemistry and Computer Science syllabuses, A Level Economics syllabus and draft A Level Geology syllabus, the Board's O and A Level
 * Physics and O Level Citizenship syllabuses (copies found online), and the Lower and Upper Sixth Biology syllabus (A0710). The digests are in docs/gce-syllabuses/official/. Other GCE subjects use the
 * unofficial outline gathered from public websites (see docs/gce-syllabuses). Topics keep each syllabus's own order and
 * names; Biology's "Philosophy of Biology" (how to study biology) is left out because it has nothing a multiple-choice
 * question could test, and so are English's spoken and school-based projects and Food and Nutrition's practical.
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
  O0570: [
    { title: 'Numbers', hint: 'number sets, HCF and LCM, number bases, fractions and decimals, approximation, standard form, measures and money, percentages, interest, profit and loss, ratio, rates and scales' },
    { title: 'Sets and Logic', hint: 'set notation, Venn diagrams, subsets and power sets, truth tables, conditional, converse, contrapositive, De Morgan\'s laws' },
    { title: 'Functions', hint: 'relations, arrow diagrams and Cartesian products, functions, domain and range, composite and inverse functions' },
    { title: 'Euclidean Geometry', hint: 'angles, triangles, quadrilaterals and polygons, solids and nets, similarity and congruency, symmetry, circle theorems, constructions, loci' },
    { title: 'Mensuration', hint: 'perimeter and area of plane figures, arcs, sectors and segments, surface area and volume of solids' },
    { title: 'Coordinate Geometry and Graphs', hint: 'midpoint, length and gradient, y = mx + c, parallel and perpendicular lines, drawing and reading graphs, graphical solution of equations, travel graphs' },
    { title: 'Algebra and Networks', hint: 'expansion and factorization, change of subject, linear, simultaneous and quadratic equations, factor and remainder theorems, inequalities, indices, sequences and progressions, variation, networks' },
    { title: 'Trigonometry', hint: 'Pythagoras\' theorem, sine, cosine and tangent, special angles, elevation and depression, bearings, 3-D problems' },
    { title: 'Vectors', hint: 'column vectors, magnitude and direction, addition and scalar multiples, parallel vectors, position vectors, vector geometry' },
    { title: 'Matrices and Transformations', hint: 'matrix operations, determinant and inverse of a 2 by 2 matrix, solving simultaneous equations, translation, reflection, rotation, enlargement, shear and stretch' },
    { title: 'Statistics and Probability', hint: 'data display, mean, median and mode, grouped data, quartiles and cumulative frequency, probability of single and combined events, tree diagrams' },
  ],
  O0575: [
    { title: 'Circular Measure and Trigonometry', hint: 'radians, arc length and sector area, ratios of any angle, graphs of sin and cos, identities, sine and cosine rules, trigonometric equations' },
    { title: 'Permutations, Combinations and the Binomial Theorem', hint: 'arrangements and selections, Pascal\'s triangle, (a + b)ⁿ expansion and the general term' },
    { title: 'Sequences', hint: 'arithmetic and geometric sequences, Σ notation, sums, means, sum to infinity' },
    { title: 'Coordinate Geometry and Vectors', hint: 'distance, midpoint, equation of a line, parallel and perpendicular lines, angle between lines, distance from a point to a line; vectors, unit vectors i and j, position vectors' },
    { title: 'Linear Programming', hint: 'inequalities in two variables, feasible region, objective function, maximum and minimum' },
    { title: 'Matrices, Transformations and Groups', hint: '2 by 2 transformation matrices, combined transformations, invariant points and lines, binary operations, groups and subgroups' },
    { title: 'Polynomials, Indices, Logarithms and Surds', hint: 'remainder and factor theorems, cubic equations, laws of logarithms, change of base, surds, absolute value inequalities' },
    { title: 'Quadratic Functions', hint: 'graphs of quadratics, completing the square, sum and product of roots' },
    { title: 'Differentiation and Integration', hint: 'first principles, product, quotient and chain rules, tangents and normals, stationary points, integration of powers of x, definite integrals, area under a curve' },
    { title: 'Mechanics', hint: 'kinematics with calculus, relative velocity, Newton\'s laws, connected particles, momentum and impulse, forces, moments, friction, equilibrium, work, energy and power' },
    { title: 'Statistics and Probability', hint: 'grouped data, ogives, mean, median, mode, index numbers, quartiles, variance and standard deviation, probability rules, conditional probability, binomial distribution' },
  ],
  O0530: [
    { title: 'Listening Comprehension', hint: 'main points, detail, implied meaning, speaker\'s mood and attitude, register, discourse markers and signal words' },
    { title: 'Reading Comprehension', hint: 'main idea, writer\'s purpose and attitude, inference, words in context, figures of speech, fact versus opinion, cohesion' },
    { title: 'Grammar', hint: 'nouns and quantifiers, tenses, modals, voice, reported speech, gerunds and infinitives, pronouns, prepositions, articles, agreement, clauses, comparatives, word order, punctuation' },
    { title: 'Vocabulary', hint: 'word choice, malapropism, affixes, word formation, synonyms, antonyms, homonyms, words often confused, idioms, spelling' },
    { title: 'Directed Writing', hint: 'formal and informal letters, articles, reports, speeches, debates, talks and minutes: format, purpose, audience, word limits' },
    { title: 'Composition', hint: 'narrative, descriptive, expository, argumentative and letter writing: organisation, expression and accuracy' },
  ],
  O0545: [
    { title: 'Grammaire', hint: 'articles, noms, pronoms (COD, COI), adjectifs, adverbes, conjonctions, prépositions, impératif, phrase simple et complexe' },
    { title: 'Orthographe et conjugaison', hint: 'accords, accents, ponctuation, conjugaison et emploi des temps' },
    { title: 'Vocabulaire et expressions', hint: 'champs lexicaux, synonymes et antonymes, expressions avec aller, avoir, être, faire, temps qu\'il fait, proverbes' },
    { title: 'Compréhension et traduction', hint: 'reading passages about everyday life and translating short English sentences into French' },
    { title: 'Rédaction', hint: 'introduction, paragraphs, connecteurs logiques, concordance des temps, letters and picture descriptions, conclusion' },
  ],
  O0540: [
    { title: 'Food, Nutrition and Health', hint: 'health and well-being, malnutrition, balanced diet, functions of food, dietary guidelines, careers' },
    { title: 'Nutrients', hint: 'carbohydrates, fats and oils, proteins, vitamins, minerals, water: sources, functions, energy value, deficiency diseases such as kwashiorkor, marasmus, rickets, night blindness' },
    { title: 'Study of Foods', hint: 'composition and nutritive value of foods, production and processing of cereals, meat, fish, eggs, milk, fruits and vegetables, additives, labelling' },
    { title: 'Food Choices and Meal Planning', hint: 'meals for babies, adolescents, pregnant women, the elderly, vegetarians and invalids, special occasions, packed meals, portions, budgeting, fibre' },
    { title: 'Digestion and Absorption', hint: 'the digestive system, enzymes and their actions, absorption' },
    { title: 'Hygiene, Food Safety and Spoilage', hint: 'personal and kitchen hygiene, safe storage, natural decay, bacteria, moulds and yeasts, food poisoning, conditions for bacterial growth' },
    { title: 'Food Preservation', hint: 'aims and principles, heat, drying, removing air, cold, chemicals, left-over cookery' },
    { title: 'The Kitchen and its Equipment', hint: 'kitchen planning, labour-saving equipment, refrigerator, freezer, pressure cooker, microwave, vacuum flask, kitchen safety and first aid' },
    { title: 'Food Preparation and Food Science', hint: 'cooking methods, effects of cooking, browning, caramelisation, gelatinisation, coagulation, heat transfer, raising agents' },
    { title: 'Entertaining', hint: 'host and hostess, table manners and setting, formal and informal service, waiting at table, invitations' },
  ],
  O0520: [
    { title: 'Commerce and Production', hint: 'role and classification of commerce, production, factors of production, division of labour and specialisation' },
    { title: 'The Enterprise', hint: 'types of enterprise, departments, the operating cycle, economic and social roles, support for SMEs' },
    { title: 'Business Ownership', hint: 'sole trader, partnership, limited companies, public corporations, co-operatives, capital and sources of finance, privatisation, multinationals' },
    { title: 'Buying and Selling', hint: 'sales contract, credit sales and hire purchase, enquiry, quotation, order, invoice, credit and debit notes, delivery terms, documents of payment' },
    { title: 'Intermediaries of Trade', hint: 'wholesalers, retailers, forms of retail organisation, distribution channels, agents, warehousing' },
    { title: 'Post and Telecommunications', hint: 'post office services, telephone, fax, mobile phone companies, recent developments' },
    { title: 'Transport', hint: 'road, rail, inland waterways, pipeline, sea and air transport, choice of transport, bill of lading, charter party, containerisation, ports' },
    { title: 'Banking', hint: 'central bank (BEAC), commercial, merchant and development banks, accounts, cheques, loans and overdrafts, clearing, microfinance, money transfer' },
    { title: 'Business Performance', hint: 'turnover and rate of turnover, gross and net profit, balance sheet, capital, return on capital' },
    { title: 'Marketing Communication', hint: 'advertising, sales promotion, public relations, personal selling' },
    { title: 'Consumer Protection', hint: 'price and quality control, protection by law, government and agencies' },
    { title: 'Insurance', hint: 'insurance contracts, insurable risks, premium, principles of insurance, life assurance, reinsurance, types of policy' },
    { title: 'International Trade', hint: 'reasons and benefits, imports and exports, terms of trade, balance of payments, documents, Incoterms, payment methods, trade associations, chambers of commerce' },
  ],
  O0515: [
    { title: 'Atoms, the Periodic Table and Bonding (Form 3)', hint: 'subatomic particles, isotopes and relative atomic mass, electronic configuration, groups and periods, ionic, covalent and metallic bonding, giant and molecular structures' },
    { title: 'Acids, Alkalis and Indicators (Form 3)', hint: 'indicators, pH, strong and weak acids, neutralisation, reactions of acids, acidic, basic and amphoteric oxides' },
    { title: 'Non-metals (Form 3)', hint: 'halogens, oxygen, sulphur, nitrogen and ammonia, nitric acid, phosphorus, carbon and its oxides, hydrogen: preparation, properties, tests, uses' },
    { title: 'Moles, Formulae and Equations (Form 4)', hint: 'the mole and Avogadro constant, empirical and molecular formulae, balancing equations, limiting reagents, percentage yield, gas volumes' },
    { title: 'Electrochemistry and Redox (Form 4)', hint: 'electrolysis of molten and aqueous electrolytes, preferential discharge, Faraday\'s laws, electrochemical series, oxidising and reducing agents' },
    { title: 'Solutions and Titration (Form 4)', hint: 'standard solutions, concentration in mol dm⁻³, acid-base titration calculations' },
    { title: 'Metals and Salts (Form 4)', hint: 'alkali and alkaline earth metals, hard water, iron and copper, identification of cations and anions, preparing salts, solubility curves, action of heat on salts' },
    { title: 'Organic Chemistry (Form 4)', hint: 'homologous series, crude oil and cracking, alkanes, alkenes, alcohols, carboxylic acids, esters, polymerisation' },
    { title: 'Gases and Energetics (Form 5)', hint: 'kinetic theory, gas laws, exothermic and endothermic reactions, heats of combustion and neutralisation, Hess\'s law' },
    { title: 'Rates of Reaction and Equilibrium (Form 5)', hint: 'surface area, concentration, temperature and catalysts, reversible reactions, Haber and Contact processes' },
    { title: 'Chemistry in Society (Form 5)', hint: 'extraction of aluminium, iron, copper and titanium, industrial chemicals, soap, fertilisers, polymers, environmental effects' },
  ],
  O0580: [
    { title: 'Forces', hint: 'vectors and scalars, types of force, weight and mass, free-body diagrams, Newton\'s laws, moments, couples and equilibrium' },
    { title: 'Motion', hint: 'speed, velocity, acceleration, equations of motion, distance-time and velocity-time graphs, measuring g, momentum and its conservation' },
    { title: 'Energy, Work, Machines and Power', hint: 'forms and sources of energy, conservation of energy, work, levers, pulleys, inclined planes, mechanical advantage, velocity ratio, efficiency, power' },
    { title: 'Properties of Matter', hint: 'density, pressure in solids, liquids and gases, atmospheric pressure, p = hρg, Hooke\'s law' },
    { title: 'Temperature and Heat', hint: 'thermometers and fixed points, Celsius and Kelvin, specific heat capacity, latent heat, conduction, convection, radiation, thermal expansion' },
    { title: 'Electricity', hint: 'static charge, current, e.m.f. and p.d., Ohm\'s law, resistors in series and parallel, power and energy, cost in kWh, fuses, earthing, house wiring' },
    { title: 'Electromagnetism', hint: 'magnets and fields, magnetic effect of a current, force on a conductor, electromagnetic induction, the transformer, a.c. and d.c.' },
    { title: 'Modern Physics', hint: 'semiconductors and diodes, the atom and nucleus, alpha, beta and gamma radiation, half-life, uses and dangers of radioisotopes, fission and fusion' },
    { title: 'Waves, Sound and Light', hint: 'v = fλ, reflection, refraction, diffraction, interference, sound and its speed, pitch and loudness, refractive index, total internal reflection, lenses, electromagnetic spectrum' },
  ],
  A0790: [
    { title: 'Logic', hint: 'immediate inference, the categorical syllogism, figures and moods, Venn diagram tests, enthymeme, sorites, hypothetical and disjunctive syllogisms, dilemma, fallacies, symbolic logic and formal proofs, induction' },
    { title: 'Ancient Western Philosophy', hint: 'the Milesians, later Ionians, Eleatics, Sophists, Socrates, Plato, Aristotle' },
    { title: 'Modern Western Philosophy', hint: 'Aquinas, Locke, Descartes, Kant, Marx, Peirce, Kierkegaard, Sartre' },
    { title: 'African Philosophy', hint: 'African oral philosophy, force-being, causation, witchcraft, traditional religion, Pan-Africanism, Negritude, Consciencism, colonialism, African personality, Ujamaa, democracy and tribalism' },
    { title: 'Textual Studies', hint: 'Descartes\' Discourse on Method and the analysis of unseen philosophical passages' },
    { title: 'Philosophical Problems', hint: 'theories of knowledge, scientific and philosophical method, aesthetics, culture, human nature, ethics and ethical issues, political philosophy, philosophy of religion, the problem of evil' },
  ],
  A0745: [
    { title: 'Grammaire et conjugaison', hint: 'articles, pronoms, adjectifs, adverbes, temps, voix et modes, accords, propositions relatives et circonstancielles' },
    { title: 'Vocabulaire et expressions', hint: 'champs lexicaux, synonymes, antonymes, expressions idiomatiques' },
    { title: 'Compréhension', hint: 'techniques of description, argument and narration in a passage' },
    { title: 'Dissertation', hint: 'types of subject, plan, introduction, developing and defending ideas, connectors, conclusion' },
    { title: 'Traduction', hint: 'translating meaning, tenses, structures, idioms and faux amis between English and French' },
    { title: 'Littérature', hint: 'poetry appreciation, characterisation, literary techniques, setting, themes, plot and dénouement' },
  ],
  A0775: [
    { title: 'Proof and Continuity', hint: 'propositions and quantifiers, proof by deduction, induction and contradiction, continuity, the intermediate value theorem' },
    { title: 'Hyperbolic Functions', hint: 'definitions, identities, derivatives and integrals, inverse hyperbolic functions and their logarithmic forms' },
    { title: 'Sequences and Series', hint: 'convergence, monotone and bounded sequences, method of differences, comparison and ratio tests, Maclaurin and Taylor series' },
    { title: 'Further Complex Numbers', hint: 'de Moivre\'s theorem, e^(iθ), modulus inequalities, loci in the Argand diagram, transformations w = f(z)' },
    { title: 'Further Calculus', hint: 'partial fractions, substitutions, reduction formulae, curve sketching with asymptotes, arc length, surfaces of revolution, mean values, Pappus' },
    { title: 'Differential Equations', hint: 'separable, integrating factor, homogeneous, second order with constant coefficients, modelling, numerical step-by-step methods' },
    { title: 'Polar Coordinates and Conics', hint: 'polar curves and tangents, parabola, ellipse, hyperbola, rectangular hyperbola, parametric forms' },
    { title: 'Vectors and Linear Algebra', hint: 'vector and triple scalar products, planes, skew lines, linear transformations, 3 by 3 determinants and inverses, image and kernel' },
    { title: 'Groups and Number Theory', hint: 'group axioms, Cayley tables, cyclic groups, Lagrange\'s theorem, isomorphism, Euclidean algorithm, Diophantine equations, congruences, Fermat\'s little theorem' },
    { title: 'Further Mechanics', hint: 'simple and damped harmonic motion, moments of inertia, rotational dynamics, forces in three dimensions, radial and transverse components, oblique impact' },
    { title: 'Probability Distributions', hint: 'expectation and variance, binomial, geometric and Poisson, continuous random variables, uniform, exponential and normal distributions, approximations' },
  ],
  A0740: [
    { title: 'Application of Nutritional Science', hint: 'cookery and nutrition terms, food groups and functions of nutrients, food tests, the food composition table' },
    { title: 'Digestion and Food Security', hint: 'digestion and absorption, food security levels, problems and government policies' },
    { title: 'Consumer Education and Food Quality', hint: 'adulteration, misbranding, food standards, labelling and advertising, food laws, sensory evaluation, entrepreneurship' },
    { title: 'Food, Health and Disease', hint: 'diabetes, peptic ulcer, anaemia, obesity, goitre, gout, hypertension: causes, vulnerable groups, dietary management; food allergy' },
    { title: 'Enzymes, Beverages and Emulsions', hint: 'enzymes and their uses, alcoholic and non-alcoholic beverages, fermentation, emulsions and emulsifiers, margarine and butter' },
    { title: 'Oils, Fats and Cereals', hint: 'fatty acids, triglycerides, cholesterol, lecithin, making local oils, wheat and maize processing, milling, local flours, bread making' },
    { title: 'Food Contaminants, Additives and Preservatives', hint: 'agricultural chemicals, antibiotics, lead, radioactive fallout, classes of additives, food legislation, acids as preservatives' },
    { title: 'Community Health and Nutrition', hint: 'community food production, food habits, taboos and fads, protein-energy malnutrition, micronutrient deficiencies, water and sanitation' },
  ],
  A0780: [
    { title: 'Physical Quantities and Measurement', hint: 'SI units, homogeneity of equations, vectors, null methods, precision and accuracy, the cathode ray oscilloscope' },
    { title: 'Mechanics', hint: 'equations of motion, circular motion, moments and equilibrium, Newton\'s laws, momentum and collisions, work, energy and power' },
    { title: 'Oscillations and Waves', hint: 'simple harmonic motion, damping and resonance, progressive waves, Doppler effect, stationary waves' },
    { title: 'Thermal Physics and Materials', hint: 'thermometers, first and second laws, specific and latent heat, thermal conduction, kinetic theory, pV = nRT, stress, strain, Young modulus' },
    { title: 'Atomic and Nuclear Physics', hint: 'I = nAve, semiconductors, diodes and transistors, logic gates, alpha scattering, radioactive decay law, half-life, binding energy' },
    { title: 'Fields', hint: 'gravitation and orbits, electric fields and potential, capacitors and the time constant, magnetic flux density, forces on currents and moving charges' },
    { title: 'Current Electricity', hint: 'resistivity, internal resistance, Kirchhoff\'s laws, potential dividers, Wheatstone bridge, potentiometer' },
    { title: 'Wave Phenomena and Optics', hint: 'superposition, interference, Young\'s double slit, diffraction grating, polarisation, electromagnetic spectrum, refraction and lenses' },
    { title: 'Electromagnetic Induction and A.C.', hint: 'Faraday\'s and Lenz\'s laws, transformers, r.m.s. values, rectification, reactance, impedance, resonance' },
    { title: 'Quantum Physics', hint: 'photoelectric effect, photons, de Broglie wavelength, energy levels, line spectra, uncertainty principle' },
    { title: 'Options: Energy, Communication, Electronics, Medical Physics', hint: 'energy resources and environment, radio and mobile phones, op-amps and transistor circuits, the eye, ear, ultrasound, X-rays and scanners' },
  ],
  A0755: [
    { title: 'Introduction to Geology and the Earth (Lower Sixth)', hint: 'branches of geology, the rock cycle, the solar system, origin and nature of the Earth' },
    { title: 'Surface Processes (Lower Sixth)', hint: 'weathering, rivers, waves, glaciers, wind and mass wasting' },
    { title: 'Sedimentary Geology (Lower Sixth)', hint: 'sedimentary processes, textures, structures, classification, facies and environments' },
    { title: 'Fossils and Stratigraphy (Lower Sixth)', hint: 'fossilisation, uses of fossils, dating, the geologic time scale, unconformities, correlation' },
    { title: 'Minerals and Crystals (Lower Sixth)', hint: 'physical properties of minerals, rock-forming minerals, crystal symmetry and systems, silicate classification' },
    { title: 'Tectonics and Structural Geology (Lower Sixth)', hint: 'Earth\'s interior, isostasy, mountain building, continental drift, sea-floor spreading, plate tectonics, folds, faults and joints' },
    { title: 'Igneous and Metamorphic Geology (Lower Sixth)', hint: 'magma and crystallisation, volcanoes, igneous textures and classification, types, grades and facies of metamorphism' },
    { title: 'Environmental Geology (Upper Sixth)', hint: 'geologic hazards and mitigation, pollution, climate change and the greenhouse effect' },
    { title: 'Resources and Map Work (Upper Sixth)', hint: 'soil, ore deposits, mining and prospecting, building materials, groundwater and aquifers, geological maps, cross-sections, the three-point problem' },
    { title: 'Geology of Cameroon (Upper Sixth)', hint: 'the Cameroon Volcanic Line, sedimentary basins, lakes, structures, mineral resources and hazards of Cameroon' },
  ],
  O0562: [
    { title: 'The Citizen in the Home and at School', hint: 'citizenship, rights and duties, the family, children\'s rights, the Highway Code, school organisation and social ills at school' },
    { title: 'The Village, the Town and the Environment', hint: 'village organisation and values, rural exodus, councils and citizen participation, environmental degradation and protection' },
    { title: 'Administration and Social Ills in Cameroon', hint: 'sub-division, division and region, tribalism, corruption, drug abuse, examination fraud and measures against them' },
    { title: 'Political Organisation of Cameroon', hint: 'state and nation, national symbols, the constitution since 1961, the three arms of state, democracy, elections and electoral malpractice' },
    { title: 'Economic Life in Cameroon', hint: 'production, exchange, money, banking, labour and social security, growth and development, government revenue, tax evasion' },
    { title: 'Human Rights, Peace and Conflict', hint: 'human rights and their protection, international humanitarian law, peace structures, governance, causes and resolution of conflicts' },
    { title: 'Gender, Minorities and Topical Issues', hint: 'gender inequality and stereotypes, minority rights, terrorism, refugees, child labour and trafficking, globalisation' },
  ],
  A0725: [
    { title: 'Resource Allocation', hint: 'scarcity, choice, opportunity cost, production possibility curve, economic systems, factors of production, returns and economies of scale, business units' },
    { title: 'Demand, Supply and Elasticity', hint: 'utility and indifference curves, demand and supply and their shifts, equilibrium, consumer and producer surplus, elasticities, taxes and subsidies, cobweb, buffer stocks' },
    { title: 'Costs and Market Structures', hint: 'short- and long-run costs, revenue, profit maximisation, perfect competition, monopoly, price discrimination, monopolistic competition, oligopoly' },
    { title: 'Rewards to Factors of Production', hint: 'wages and trade unions, monopsony, interest, rent and economic rent, transfer earnings, profit' },
    { title: 'National Income', hint: 'measuring national income, circular flow, consumption and saving, investment, equilibrium income, inflationary and deflationary gaps, multiplier, accelerator' },
    { title: 'Money and Banking', hint: 'functions of money, demand and supply of money, quantity theory, commercial banks and credit creation, central bank and monetary policy, microfinance' },
    { title: 'Public Finance', hint: 'taxation and its incidence, direct and indirect taxes, the budget, fiscal policy, national debt' },
    { title: 'International Economics', hint: 'comparative advantage, protection, terms of trade, balance of payments, IMF, World Bank, WTO, CEMAC, exchange rates, devaluation' },
    { title: 'Growth, Development and Policy', hint: 'economic growth and development, HDI, trade cycle, unemployment, inflation and the Phillips curve, privatisation, population' },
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
/** The syllabus topics of one GCE subject, in syllabus order (the Board's list first, else the outline), for the lesson planner. */
export function syllabusTopicsOf(subjectId: string, path: 'GCE_OL' | 'GCE_AL'): PracticeTopic[] {
  return topicsFor({ path, subjects: [subjectId] })[0]?.topics ?? [];
}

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

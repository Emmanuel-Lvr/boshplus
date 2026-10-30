/**
 * Videos that go with lessons: lesson id -> YouTube videos. Add one line per video, with the 11-character id from the link
 * (youtube.com/watch?v=THIS_PART). A lesson with no entry simply has no video card. Only use videos you are allowed to link to.
 */
export interface LessonVideo {
  /** The 11-character YouTube id. */
  id: string;
  title: string;
}

export const LESSON_VIDEOS: Record<string, LessonVideo[]> = {
  'maths-al-1-1': [{ id: '4eml8adM-1w', title: 'Surds and indices for A level maths' }],
  'maths-al-1-2': [{ id: 'ZR3V-L1b1pU', title: 'Completing the square' }],
  'maths-al-1-3': [{ id: '9-6wFXQr5d8', title: 'Factor and remainder theorem' }],
  'maths-al-2-1': [{ id: 'QxiiHcfGX4Q', title: 'Finding arc length and sector area' }],
  'maths-al-2-2': [{ id: 'NiRxGpOdCno', title: 'Trigonometric identities and equations' }],
  'maths-al-2-3': [{ id: 'IjMX8iFYJ3A', title: 'Simple trigonometric equations' }],
  'maths-al-3-1': [{ id: 'cWAkNh7qDnk', title: 'Differentiation from first principles' }],
  'maths-al-3-2': [{ id: 'psWWC7S0IHc', title: 'Tangents and normals using differentiation' }],
  'maths-al-3-3': [{ id: '5Gzv6-9W_Vc', title: 'Stationary points made easy' }],
  'maths-al-4-1': [{ id: 'u7RSYzZEn5w', title: 'Integration of powers of x' }],
  'maths-al-4-2': [{ id: 'cmMQ8bHb65U', title: 'Finding the area under a curve with integration' }],
  'cs-al-1-1': [{ id: '7NLQ3uC8_sw', title: 'Creating a safe workspace (ergonomics)' }],
  'cs-al-2-1': [{ id: '94pujKr1LMw', title: 'Translators: compiler, interpreter and assembler' }],
  'cs-al-2-2': [{ id: 'i7cCsTVmAw0', title: 'Scheduling algorithms: FCFS and SJF' }],
  'cs-al-2-3': [{ id: '2eQrSW1o-Ck', title: 'Paging vs segmentation' }],
  'cs-al-3-1': [{ id: '9CV1pAi4QrI', title: 'Network topologies: star, bus, ring, mesh' }],
  'cs-al-3-2': [{ id: 'Bwih7_AT1oI', title: 'Parity bits and error detection' }],
  'cs-al-4-1': [{ id: 'T9dzdrIhooA', title: 'Stacks and queues' }],
  'cs-al-4-2': [
    { id: 'P209IcqTFAU', title: 'Bubble sort' },
    { id: 'hDn8iOc30Tk', title: 'Binary search (Computerphile)' },
  ],
  'cs-al-5-1': [{ id: 'QzX7REqciPY', title: 'Encapsulation, polymorphism and inheritance' }],
  'cs-al-6-1': [{ id: '0gkzi1fBKJE', title: 'Waterfall, prototype, incremental and spiral models' }],
  'cs-al-7-1': [{ id: 'dC10iSvK0-8', title: 'Excel: IF, SUMIF, COUNTIF and VLOOKUP' }],
  'cs-al-8-1': [{ id: 'jFDMZpkUWCw', title: 'The fetch-decode-execute cycle in detail' }],
  'cs-al-8-2': [{ id: 'd5y7h-g9ib4', title: 'Binary numbers, two’s complement and Boolean logic' }],
  'cs-al-9-1': [{ id: 'nQ4Q3iN7TMM', title: 'Types of information systems: TPS, MIS, DSS' }],
  'cs-al-10-1': [{ id: 'RDTeFvA5ZdQ', title: 'Database normalisation: 1NF, 2NF, 3NF, BCNF' }],
  'cs-al-10-2': [{ id: 'h0nxCDiD-zg', title: 'SQL tutorial for beginners' }],
  'cs-al-11-1': [{ id: 'suuHfykDdTc', title: 'White-box and black-box testing' }],
  'cs-al-11-2': [
    { id: 'hs0MzToi58o', title: 'PERT charts and the critical path, part 1' },
    { id: '636kGAH0aos', title: 'Forward and backward pass, part 2' },
  ],
  'cs-al-11-3': [{ id: 'macM_MtS_w4', title: 'Turing and the halting problem (Computerphile)' }],
  'ict-al-1-1': [{ id: '18qyNx1b-NU', title: 'Every computer generation explained' }],
  'ict-al-1-2': [{ id: 'ROBOo5JRHp8', title: 'Lossy and lossless compression' }],
  'ict-al-2-1': [{ id: 'h3rKvsFTfPA', title: 'Augmented and virtual reality explained' }],
  'ict-al-3-1': [{ id: 'd7S8m_4-Iks', title: 'The software development life cycle and its models' }],
  'ict-al-3-2': [{ id: 'IGIRIfrZfzw', title: 'Binary, logic gates and truth tables' }],
  'ict-al-4-1': [{ id: 'lnhiQx3MZ4M', title: 'Network topologies in five minutes' }],
  'ict-al-4-2': [{ id: 'kLO4X_3VYdg', title: 'Introduction to HTML and CSS' }],
  'ict-al-5-1': [{ id: '9qvxPRL2eYU', title: 'Cloud computing: IaaS, PaaS and SaaS' }],
  'cs-ol-3-1': [{ id: 'Fo-FZrmfEDA', title: 'Network topologies: star, bus, mesh, token ring' }],
  'cs-ol-3-2': [{ id: 'ZLIDKBjnGwg', title: 'Mail merge in Microsoft Word' }],
  'cs-ol-5-2': [{ id: '7WzzOeQSSTc', title: 'Malware and how to prevent it' }],
  'cs-ol-5-3': [{ id: '2mnjhmPtEig', title: 'Flowcharts: sequence, selection and iteration' }],
};

/** A YouTube id is exactly 11 letters, digits, dashes or underscores: anything else is never put in an address. */
export const isYouTubeId = (id: string): boolean => /^[A-Za-z0-9_-]{11}$/.test(id);

export const videosFor = (lessonId: string): LessonVideo[] => (LESSON_VIDEOS[lessonId] ?? []).filter((v) => isYouTubeId(v.id));

/** The address the player page claims to be served from: YouTube checks it and refuses players that have none (or that say they are youtube.com). */
export const APP_ORIGIN = 'https://boshplus.app';

export const embedUrl = (id: string): string => `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0&modestbranding=1&origin=${encodeURIComponent(APP_ORIGIN)}`;
export const watchUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}`;
export const thumbnailUrl = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** A tiny page holding only the player, so YouTube sees an address it accepts. */
export const playerPage = (id: string): string =>
  `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${embedUrl(id)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;

/** Only the page that holds the player and the player itself may load in the card: a link inside it never takes the student elsewhere. */
export const allowsLoad = (request: { url: string }): boolean =>
  request.url === 'about:blank' || request.url === `${APP_ORIGIN}/` || request.url === APP_ORIGIN || request.url.startsWith('https://www.youtube-nocookie.com/embed/') || request.url.startsWith('https://www.youtube.com/embed/');

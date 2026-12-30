/** Images exported from the Stitch design. Keep every `require` static so Metro can bundle them. */
export const images = {
  /** The BoshPlus brand mark (owl with cap and book). Used beside the wordmark in headers. */
  logo: require('../assets/images/logo.webp'),
  /** Main mascot, full pose; `mascotAvatar` is the head-and-cap crop for headers and avatars (24–56 pt). */
  mascot: require('../assets/images/mascot/mascot.webp'),
  mascotAvatar: require('../assets/images/mascot/mascot-avatar.webp'),
  /** Crowned pose: Premium hero and the Paywall. */
  premium: require('../assets/images/mascot/mascot-premium.webp'),
  /** Professor Ollie: full-body pose, and a head-and-cap crop that stays legible at avatar sizes. */
  tutor: require('../assets/images/mascot/mascot-tutor.webp'),
  tutorAvatar: require('../assets/images/mascot/mascot-tutor-avatar.webp'),
  /** Celebration pose: Welcome hero. */
  celebrate: require('../assets/images/mascot/mascot-celebrate.webp'),
  /** Thinking / confused pose: empty states and "nothing found" moments. */
  thinking: require('../assets/images/mascot/mascot-thinking.webp'),
  /** Reading pose: lessons and the Learn tab. */
  reading: require('../assets/images/mascot/mascot-reading.webp'),
  /** Holding a flame: streak moments. */
  streak: require('../assets/images/mascot/mascot-streak.webp'),
  /** Sleepy pose: no streak / haven't studied today. */
  sleepy: require('../assets/images/mascot/mascot-sleepy.webp'),
  /** Exam-day pose: exam countdown and timed papers. */
  exam: require('../assets/images/mascot/mascot-exam.webp'),
  /** Holding a trophy: great scores and completed paths. */
  trophy: require('../assets/images/mascot/mascot-trophy.webp'),
  /** Thumbs up and a wink, holding a finished checklist: "all clear" moments, such as no mistakes left to fix. */
  done: require('../assets/images/mascot/mascot-done.webp'),
  /** Beside an open treasure chest: the Study Lab's quest chest when it is ready. */
  chest: require('../assets/images/mascot/mascot-chest.webp'),
  /** Holding a padlock: something that is locked, such as a Premium-only page. */
  locked: require('../assets/images/mascot/mascot-locked.webp'),
  /** Peering through a magnifying glass: "nothing found" and "nothing here yet" messages. */
  search: require('../assets/images/mascot/mascot-search.webp'),
  /** Holding a cloud with a crossed-out wifi sign: no connection. */
  offline: require('../assets/images/mascot/mascot-offline.webp'),
  /** Waving hello, with little "ping" marks: the onboarding welcome. */
  wave: require('../assets/images/mascot/mascot-wave.webp'),
  /** Holding a letter: the "check your email" screens. */
  mail: require('../assets/images/mascot/mascot-mail.webp'),
  /** Headphones and a microphone, pointing up: the tutor's welcome, where voice questions are asked and answers read aloud. */
  voice: require('../assets/images/mascot/mascot-voice.webp'),
  /** Scanning a page with a phone: the Scanner. */
  scan: require('../assets/images/mascot/mascot-scan.webp'),
  /** Fists crackling with blue lightning on broken rock: the Daily Boss Quiz and the boss stage on the Learn path. */
  boss: require('../assets/images/mascot/mascot-boss.webp'),
  /** Typing on a laptop in a graduation cap: BoshPlus Codes. */
  coding: require('../assets/images/mascot/mascot-coding.webp'),
  /** Ollie studying with two owl friends around a table with a laptop and books: Study Room. A group shot, about as wide as it is tall. */
  friends: require('../assets/images/mascot/mascot-friends.webp'),
  /** Pointing with a lightbulb: hints and tips. */
  hint: require('../assets/images/mascot/mascot-hint.webp'),
  /** Gentle wince: wrong answers and low scores. */
  oops: require('../assets/images/mascot/mascot-oops.webp'),
  /** "Level 19 unlocked" art for the level-up card (the level number is baked into the image). */
  levelBadge: require('../assets/images/mascot/level-badge.webp'),
  /** Gown, headset and books: Ollie ready with an answer (the still of the "answering" animation's look). */
  books: require('../assets/images/mascot/mascot-books.webp'),
  /** Pencil and clipboard: a new exam paper being written. */
  writing: require('../assets/images/mascot/mascot-writing.webp'),
  /** Pencil up, fist raised: a low exam score, on to the next try. */
  keepGoing: require('../assets/images/mascot/mascot-keep-going.webp'),
  /** Holding out a finished paper: before handing an exam in. */
  handIn: require('../assets/images/mascot/mascot-hand-in.webp'),
  /** A crumpled page and a shrug: a paper that is gone or could not be made. */
  paperProblem: require('../assets/images/mascot/mascot-paper-problem.webp'),
  /** Looking into an empty folder: no papers downloaded yet. */
  emptyFolder: require('../assets/images/mascot/mascot-empty-folder.webp'),
  /** The Practical Lab poses: Ollie in a lab coat and goggles. */
  lab: require('../assets/images/mascot/mascot-lab.webp'),
  labCheer: require('../assets/images/mascot/mascot-lab-cheer.webp'),
  labOops: require('../assets/images/mascot/mascot-lab-oops.webp'),
  labExaminer: require('../assets/images/mascot/mascot-lab-examiner.webp'),
  labMarking: require('../assets/images/mascot/mascot-lab-marking.webp'),
} as const;

/**
 * Ollie's animated moments, transparent and looping. The tutor's three (wave, listening, answering) are the product
 * owner's GIFs exactly as made (418 × 418, square with their own margins); explaining and reading are smoothed animated
 * WebP cropped to the owl. Play them through `AnimatedOllie` (src/components/ollie/AnimatedOllie.tsx), which shows the
 * first frame still when the phone asks for less motion.
 */
export const ollieAnimations = {
  /** Gown, books and pointer, explaining: the floating Ollie when he has a tip. */
  explaining: require('../assets/images/mascot/animated/ollie-explaining.webp'),
  /** Headset, reading a marked paper: reading a scan or a paper. */
  reading: require('../assets/images/mascot/animated/ollie-reading.webp'),
  /** Headset, books, gesturing: an answer on its way. */
  answering: require('../assets/images/mascot/animated/ollie-answering.webp'),
  /** Headset glowing, sound waves: listening to a spoken question. */
  listening: require('../assets/images/mascot/animated/ollie-listening.webp'),
  /** Waving hello: the tutor's welcome. */
  wave: require('../assets/images/mascot/animated/ollie-wave.webp'),
  /** Holding a padlock: Premium content, paywalls. */
  locked: require('../assets/images/mascot/animated/ollie-locked.webp'),
  /** Looking at his phone, no signal: no connection. */
  offline: require('../assets/images/mascot/animated/ollie-offline.webp'),
  /** Hand on chin: thinking, empty and waiting states. */
  thinking: require('../assets/images/mascot/animated/ollie-thinking.webp'),
  /** Holding up a trophy: a great result. */
  trophy: require('../assets/images/mascot/animated/ollie-trophy.webp'),
  /** Wearing a crown: Premium. */
  premium: require('../assets/images/mascot/animated/ollie-premium.webp'),
  /** A lightbulb moment: a hint or tip. */
  hint: require('../assets/images/mascot/animated/ollie-hint.webp'),
  /** Thumbs up with a star: all done. */
  done: require('../assets/images/mascot/animated/ollie-done.webp'),
  /** Walking along with his books: waiting for questions in the reader. */
  books: require('../assets/images/mascot/animated/ollie-books.webp'),
  /** Flying in with books and landing. Not on a screen yet. */
  arrive: require('../assets/images/mascot/animated/ollie-arrive.webp'),
  /** Peeking in from the edge, waving, ducking out. Not on a screen yet. */
  peek: require('../assets/images/mascot/animated/ollie-peek.webp'),
} as const;

/**
 * The still pictures that have a moving version: a screen that shows one of these stills through `MascotImage` plays the
 * animation instead (and keeps the still when the phone asks for less motion).
 */
export const movingTwin = new Map<unknown, number>([
  [images.locked, ollieAnimations.locked],
  [images.offline, ollieAnimations.offline],
  [images.thinking, ollieAnimations.thinking],
  [images.trophy, ollieAnimations.trophy],
  [images.premium, ollieAnimations.premium],
  [images.hint, ollieAnimations.hint],
  [images.done, ollieAnimations.done],
  [images.books, ollieAnimations.books],
  [images.reading, ollieAnimations.reading],
  [images.wave, ollieAnimations.wave],
]);

/**
 * The home-screen widget's scenes (Ollie in a full picture, generated by the product owner from docs/widget-image-prompts.md):
 * one per moment of the day, a square one for the small widget and a wide one for the medium. JPEG, shrunk for the widget's
 * small memory budget.
 */
export const widgetScenes = {
  'small-done': require('../assets/images/widgets/small-done.jpg'),
  'medium-done': require('../assets/images/widgets/medium-done.jpg'),
  'small-ready': require('../assets/images/widgets/small-ready.jpg'),
  'medium-ready': require('../assets/images/widgets/medium-ready.jpg'),
  'small-miss': require('../assets/images/widgets/small-miss.jpg'),
  'medium-miss': require('../assets/images/widgets/medium-miss.jpg'),
  'small-new': require('../assets/images/widgets/small-new.jpg'),
  'medium-new': require('../assets/images/widgets/medium-new.jpg'),
  'small-back': require('../assets/images/widgets/small-back.jpg'),
  'medium-back': require('../assets/images/widgets/medium-back.jpg'),
  'small-milestone': require('../assets/images/widgets/small-milestone.jpg'),
  'medium-milestone': require('../assets/images/widgets/medium-milestone.jpg'),
} as const;

/**
 * The exam boards' logos, as supplied by the product owner (white background, trimmed, 192 px): the Cameroon GCE Board for the GCE,
 * the Ministry of Higher Education (MINESUP) for the HND and BTS.
 */
export const boardLogos = {
  cgceb: require('../assets/images/boards/cgceb.webp'),
  minesup: require('../assets/images/boards/minesup.webp'),
} as const;

/** The logo of each language BoshPlus Codes runs, as supplied by the product owner (trimmed PNGs, 256 px). */
export const languageLogos = {
  python: require('../assets/images/languages/python.png'),
  javascript: require('../assets/images/languages/javascript.png'),
  web: require('../assets/images/languages/web.png'),
  c: require('../assets/images/languages/c.png'),
  cpp: require('../assets/images/languages/cpp.png'),
  sql: require('../assets/images/languages/sql.png'),
} as const;

/**
 * Ollie's streak milestone poses, in the order they take turns (see `milestonePose` in src/data/streak-milestones.ts).
 * Generated by the product owner from docs/streak-milestone-image-prompts.md; trimmed, transparent, 720 px.
 */
export const streakPoses = [
  { source: require('../assets/images/mascot/streak/streak-01.webp'), label: 'Ollie cheering with his wings up' },
  { source: require('../assets/images/mascot/streak/streak-02.webp'), label: 'Ollie winking with a thumbs up' },
  { source: require('../assets/images/mascot/streak/streak-03.webp'), label: 'Ollie holding a streak flame' },
  { source: require('../assets/images/mascot/streak/streak-04.webp'), label: 'Ollie jumping for joy' },
  { source: require('../assets/images/mascot/streak/streak-05.webp'), label: 'Ollie with a party horn and a sparkler' },
  { source: require('../assets/images/mascot/streak/streak-06.webp'), label: 'Ollie standing proud, wings crossed' },
  { source: require('../assets/images/mascot/streak/streak-07.webp'), label: 'Ollie lifting a gold trophy' },
  { source: require('../assets/images/mascot/streak/streak-08.webp'), label: 'Ollie hugging a red heart' },
  { source: require('../assets/images/mascot/streak/streak-09.webp'), label: 'Ollie flexing his wings' },
  { source: require('../assets/images/mascot/streak/streak-10.webp'), label: 'Ollie showing off a gold medal' },
  { source: require('../assets/images/mascot/streak/streak-11.webp'), label: 'Ollie riding a rocket' },
  { source: require('../assets/images/mascot/streak/streak-12.webp'), label: 'Ollie wearing a crown and cape' },
] as const;

/**
 * The six-slide onboarding (canvas "BoshPlus onboarding — 6 slides"): one Ollie pose per slide and four 3D stickers. Ollie
 * pictures are trimmed to the owl, so their width follows from the height through `ratio` (width ÷ height).
 */
export const onboardingArt = {
  welcome: { source: require('../assets/images/onboarding/onboarding-welcome.webp'), ratio: 0.979 },
  path: { source: require('../assets/images/onboarding/onboarding-path.webp'), ratio: 0.771 },
  ask: { source: require('../assets/images/onboarding/onboarding-ask.webp'), ratio: 0.859 },
  exam: { source: require('../assets/images/onboarding/onboarding-exam.webp'), ratio: 0.898 },
  lab: { source: require('../assets/images/onboarding/onboarding-lab.webp'), ratio: 0.833 },
  streak: { source: require('../assets/images/onboarding/onboarding-streak.webp'), ratio: 1.183 },
  map: require('../assets/images/onboarding/sticker-map.webp'),
  paper: require('../assets/images/onboarding/sticker-paper.webp'),
  flask: require('../assets/images/onboarding/sticker-flask.webp'),
  party: require('../assets/images/onboarding/sticker-party.webp'),
  timer: require('../assets/images/ui/ui-timer.webp'),
} as const;

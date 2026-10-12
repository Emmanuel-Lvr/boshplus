/** Images exported from the Stitch design. Keep every `require` static so Metro can bundle them. */
export const images = {
  /** The BoshPlus brand mark (owl with cap and book). Used beside the wordmark in headers. */
  logo: require('../assets/images/logo.png'),
  /** Main mascot, full pose; `mascotAvatar` is the head-and-cap crop for headers and avatars (24–56 pt). */
  mascot: require('../assets/images/mascot/mascot.png'),
  mascotAvatar: require('../assets/images/mascot/mascot-avatar.webp'),
  /** Crowned pose: Premium hero and the Paywall. */
  premium: require('../assets/images/mascot/mascot-premium.webp'),
  /** Professor Ollie: full-body pose, and a head-and-cap crop that stays legible at avatar sizes. */
  tutor: require('../assets/images/mascot/mascot-tutor.webp'),
  tutorAvatar: require('../assets/images/mascot/mascot-tutor-avatar.webp'),
  /** Celebration pose: Welcome hero. */
  celebrate: require('../assets/images/mascot/mascot-celebrate.png'),
  /** Thinking / confused pose: empty states and "nothing found" moments. */
  thinking: require('../assets/images/mascot/mascot-thinking.webp'),
  /** Reading pose: lessons and the Learn tab. */
  reading: require('../assets/images/mascot/mascot-reading.png'),
  /** Holding a flame: streak moments. */
  streak: require('../assets/images/mascot/mascot-streak.png'),
  /** Sleepy pose: no streak / haven't studied today. */
  sleepy: require('../assets/images/mascot/mascot-sleepy.png'),
  /** Exam-day pose: exam countdown and timed papers. */
  exam: require('../assets/images/mascot/mascot-exam.webp'),
  /** Holding a trophy: great scores and completed paths. */
  trophy: require('../assets/images/mascot/mascot-trophy.png'),
  /** Thumbs up and a wink, holding a finished checklist: "all clear" moments, such as no mistakes left to fix. */
  done: require('../assets/images/mascot/mascot-done.webp'),
  /** Beside an open treasure chest: the Study Lab's quest chest when it is ready. */
  chest: require('../assets/images/mascot/mascot-chest.webp'),
  /** Holding a padlock: something that is locked, such as a Premium-only page. */
  locked: require('../assets/images/mascot/mascot-locked.webp'),
  /** Holding a cloud with a crossed-out wifi sign: no connection. */
  offline: require('../assets/images/mascot/mascot-offline.webp'),
  /** Waving hello, with little "ping" marks: the onboarding welcome. */
  wave: require('../assets/images/mascot/mascot-wave.webp'),
  /** Headphones and a microphone, pointing up: the tutor's welcome, where voice questions are asked and answers read aloud. */
  voice: require('../assets/images/mascot/mascot-voice.webp'),
  /** Scanning a page with a phone: the Scanner. */
  scan: require('../assets/images/mascot/mascot-scan.webp'),
  /** Fists crackling with blue lightning on broken rock: the Daily Boss Quiz and the boss stage on the Learn path. */
  boss: require('../assets/images/mascot/mascot-boss.webp'),
  /** Typing on a laptop in a graduation cap: BoshPlus Codes. */
  coding: require('../assets/images/mascot/mascot-coding.webp'),
  /** Ollie studying with three owl friends around a laptop and books: Study Room. A wide group shot (about 1.6 : 1), not a head-and-shoulders pose. */
  friends: require('../assets/images/mascot/mascot-friends.webp'),
  /** Pointing with a lightbulb: hints and tips. */
  hint: require('../assets/images/mascot/mascot-hint.webp'),
  /** Gentle wince: wrong answers and low scores. */
  oops: require('../assets/images/mascot/mascot-oops.webp'),
  /** "Level 19 unlocked" art for the level-up card (the level number is baked into the image). */
  levelBadge: require('../assets/images/mascot/level-badge.webp'),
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

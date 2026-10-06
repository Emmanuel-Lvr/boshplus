/** Images exported from the Stitch design. Keep every `require` static so Metro can bundle them. */
export const images = {
  /** The BoshPlus brand mark (owl with cap and book). Used beside the wordmark in headers. */
  logo: require('../assets/images/logo.png'),
  /** Main mascot, full pose; `mascotAvatar` is the head-and-cap crop for headers and avatars (24–56 pt). */
  mascot: require('../assets/images/mascot/mascot.png'),
  mascotAvatar: require('../assets/images/mascot/mascot-avatar.png'),
  /** Crowned pose: Premium hero and the Paywall. */
  premium: require('../assets/images/mascot/mascot-premium.png'),
  /** Professor Ollie: full-body pose, and a head-and-cap crop that stays legible at avatar sizes. */
  tutor: require('../assets/images/mascot/mascot-tutor.png'),
  tutorAvatar: require('../assets/images/mascot/mascot-tutor-avatar.png'),
  /** Celebration pose: Welcome hero. */
  celebrate: require('../assets/images/mascot/mascot-celebrate.png'),
  /** Thinking / confused pose: empty states and "nothing found" moments. */
  thinking: require('../assets/images/mascot/mascot-thinking.png'),
  /** Reading pose: lessons and the Learn tab. */
  reading: require('../assets/images/mascot/mascot-reading.png'),
  /** Holding a flame: streak moments. */
  streak: require('../assets/images/mascot/mascot-streak.png'),
  /** Sleepy pose: no streak / haven't studied today. */
  sleepy: require('../assets/images/mascot/mascot-sleepy.png'),
  /** Exam-day pose: exam countdown and timed papers. */
  exam: require('../assets/images/mascot/mascot-exam.png'),
  /** Holding a trophy: great scores and completed paths. */
  trophy: require('../assets/images/mascot/mascot-trophy.png'),
  /** Pointing with a lightbulb: hints and tips. */
  hint: require('../assets/images/mascot/mascot-hint.png'),
  /** Gentle wince: wrong answers and low scores. */
  oops: require('../assets/images/mascot/mascot-oops.png'),
  /** "Level 19 unlocked" art for the level-up card (the level number is baked into the image). */
  levelBadge: require('../assets/images/mascot/level-badge.png'),
  forumDiagram: require('../assets/images/stitch/forum-diagram.jpg'),
  scannerBg: require('../assets/images/stitch/scanner-bg.jpg'),
  progressStudent: require('../assets/images/stitch/progress-student.jpg'),
  avatars: [
    require('../assets/images/stitch/avatar-1.jpg'),
    require('../assets/images/stitch/avatar-2.jpg'),
    require('../assets/images/stitch/avatar-3.jpg'),
    require('../assets/images/stitch/avatar-4.jpg'),
    require('../assets/images/stitch/avatar-5.jpg'),
    require('../assets/images/stitch/avatar-6.jpg'),
    require('../assets/images/stitch/avatar-7.jpg'),
    require('../assets/images/stitch/avatar-8.jpg'),
  ],
} as const;

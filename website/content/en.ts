/**
 * Every word, price, link, store URL and image path on the BoshPlus website lives here.
 *
 * Rules (from the brief): no invented statistics, ratings, user counts, testimonials, partner logos or
 * prices. Anything not real yet is a clearly marked placeholder in [square brackets] or flagged `sample`.
 */

import type { SubjectKey } from '@/tokens';

import type { Lang } from '@/lib/i18n';

export type Img = { src: string; width: number; height: number; alt: string };

const img = (src: string, width: number, height: number, alt = ''): Img => ({ src, width, height, alt });

export const images = {
  logo: img('/logo.png', 512, 505, 'BoshPlus'),
  mascot: {
    wave: img('/mascot/mascot-wave.webp', 616, 768, 'Ollie the owl, the BoshPlus mascot, waving hello'),
    celebrate: img('/mascot/mascot-celebrate.webp', 725, 768, 'Ollie celebrating'),
    thinking: img('/mascot/mascot-thinking.webp', 521, 768, 'Ollie thinking'),
    reading: img('/mascot/mascot-reading.webp', 561, 768, 'Ollie reading a book'),
    coding: img('/mascot/mascot-coding.webp', 583, 768, 'Ollie coding on a laptop'),
    trophy: img('/mascot/mascot-trophy.webp', 551, 768, 'Ollie holding a trophy'),
    streak: img('/mascot/mascot-streak.webp', 516, 768, 'Ollie holding a streak flame'),
    premium: img('/mascot/mascot-premium.webp', 505, 768, 'Ollie with a Premium crown'),
    friends: img('/mascot/mascot-friends.webp', 1080, 1056, 'Ollie studying with two owl friends at a table with books and a laptop'),
    exam: img('/mascot/mascot-exam.webp', 686, 768, 'Ollie ready for an exam'),
    oops: img('/mascot/mascot-oops.webp', 599, 768, 'Ollie looking confused'),
    tutor: img('/mascot/mascot-tutor.webp', 610, 768, 'Ollie as a tutor, pointing at a board'),
    tutorAvatar: img('/mascot/mascot-tutor-avatar.webp', 320, 320, ''),
    avatar: img('/mascot/mascot-avatar.webp', 320, 320, ''),
    hint: img('/mascot/mascot-hint.webp', 500, 768, ''),
    done: img('/mascot/mascot-done.webp', 582, 768, ''),
    scientist: img('/mascot/mascot-scientist.webp', 922, 1024, 'Ollie in a lab coat holding a glowing flask, with atom tiles floating beside him'),
    measure: img('/mascot/mascot-measure.webp', 793, 1024, 'Ollie holding a ruler and a stopwatch, with a measuring tape at his feet'),
    formulas: img('/mascot/mascot-formulas.webp', 1013, 1024, 'Ollie pointing at a chalkboard with a right-angled triangle and a wave drawn on it'),
    parents: img('/mascot/mascot-parents.webp', 1011, 1024, 'Ollie holding a shield with a tick, next to a kind grown-up owl in a cardigan'),
    flashcards: img('/mascot/mascot-flashcards.webp', 620, 1024, 'Ollie flipping a flashcard, with a stack of coloured cards and a lightbulb above his head'),
    phone: img('/mascot/mascot-phone.webp', 772, 1024, 'Ollie proudly holding up a phone showing the BoshPlus app'),
    studyRoom: img('/mascot/mascot-study-room.webp', 1536, 1024, 'Ollie and two owl friends studying together at a desk with a timer'),
    readiness: img('/mascot/mascot-readiness.webp', 665, 900, 'Ollie holding a ticked clipboard and a gold stopwatch'),
    resultReady: img('/mascot/result-ready.webp', 863, 900, 'Ollie jumping for joy with a gold medal'),
    resultOnway: img('/mascot/result-onway.webp', 624, 900, 'Ollie climbing a staircase of books, giving a thumbs-up'),
    resultBuild: img('/mascot/result-build.webp', 723, 900, 'Ollie rolling up his sleeve beside a tall stack of books, a lightbulb above his head'),
    teacher: img('/mascot/mascot-teacher.webp', 1400, 732, 'Ollie teaching three owl students at a chalkboard'),
    mail: img('/mascot/mascot-mail.webp', 591, 768, 'Ollie holding an envelope and waving'),
    help: img('/mascot/mascot-help.webp', 632, 900, 'Ollie at a help desk with his headphones and a lifebuoy'),
    team: img('/mascot/mascot-team.webp', 1400, 740, 'Ollie with four owl friends, smiling together'),
    olevel: img('/mascot/mascot-olevel.webp', 566, 768, 'Ollie with a school backpack and exercise books, giving a thumbs-up'),
    alevel: img('/mascot/mascot-alevel.webp', 436, 768, 'Ollie sitting on a stack of textbooks, reading, with an atom and a DNA helix above the book'),
    hnd: img('/mascot/mascot-hnd.webp', 711, 768, 'Ollie holding a diploma beside a laptop on a desk, a briefcase at his feet'),
    bts: img('/mascot/mascot-bts.webp', 646, 768, 'Ollie in a safety helmet holding a clipboard with a chart and a spanner'),
    privacy: img('/mascot/mascot-privacy.webp', 517, 768, 'Ollie hugging a blue shield with a gold padlock'),
    terms: img('/mascot/mascot-terms.webp', 643, 768, 'Ollie reading a long scroll with a quill in his wing'),
    blog: img('/mascot/mascot-blog.webp', 688, 768, 'Ollie typing on a laptop at a café table, with a cup of cocoa'),
  },
  avatars: [
    img('/avatars/avatar-mathematician.jpg', 200, 200),
    img('/avatars/avatar-scientist.jpg', 200, 200),
    img('/avatars/avatar-coder.jpg', 200, 200),
  ],
  ranks: [
    { name: 'Rookie', ...img('/ranks/rank-1-rookie.webp', 384, 384) },
    { name: 'Learner', ...img('/ranks/rank-2-learner.webp', 384, 384) },
    { name: 'Scholar', ...img('/ranks/rank-3-scholar.webp', 384, 384) },
    { name: 'Knight', ...img('/ranks/rank-4-knight.webp', 384, 384) },
    { name: 'Champion', ...img('/ranks/rank-5-champion.webp', 384, 384) },
    { name: 'Master', ...img('/ranks/rank-6-master.webp', 384, 384) },
    { name: 'Legend', ...img('/ranks/rank-7-legend.webp', 384, 384) },
  ],
};

const subjectImg = (file: string) => img(`/subjects/${file}`, 320, 320);

/* ------------------------------------------------------------------ site */

export const site = {
  name: 'BoshPlus',
  tagline: 'Playful, syllabus-first revision for O Level, A Level, HND and BTS students.',
  description:
    'A gamified study app for O Level, A Level, HND and BTS: short lessons, AI-written quizzes and papers, flashcards, an AI tutor, streaks and XP.',
  /** Public URL, used for canonical links, the sitemap and Open Graph. Set NEXT_PUBLIC_SITE_URL in production. */
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  locale: 'en_GB',
  contact: {
    hello: '[hello@your-domain]',
    support: '[support@your-domain]',
    privacy: '[privacy@your-domain]',
  },
  /** Null until the app is published. While both are null the site shows "Coming soon" and the waitlist. */
  stores: {
    appStore: null as string | null,
    googlePlay: null as string | null,
  },
  social: [
    { label: 'Instagram', href: '[instagram-url]' },
    { label: 'TikTok', href: '[tiktok-url]' },
    { label: 'YouTube', href: '[youtube-url]' },
    // Opens a WhatsApp chat with BoshPlus (+237 690 29 22 14).
    { label: 'WhatsApp', href: 'https://wa.me/237690292214' },
  ],
  legalUpdated: '12 October 2026',
  copyrightYear: 2026,
};


/* ------------------------------------------------------------------ nav */

export const nav = {
  links: [
    { id: 'top', label: 'Home', href: '/#top' },
    { id: 'features', label: 'Features', href: '/#features' },
    { id: 'tutor', label: 'AI Tutor', href: '/#tutor' },
    { id: 'app', label: 'The App', href: '/#app' },
    { id: 'pricing', label: 'Pricing', href: '/#pricing' },
    { id: 'faq', label: 'FAQ', href: '/#faq' },
    { id: 'tools', label: 'Free tools', href: '/tools' },
  ],
  support: { label: 'Support', href: '/support' },
  download: { label: 'Download', href: '/download' },
  /** Shown in the nav instead of Download until the app is in the stores. */
  waitlist: { label: 'Get notified', href: '/#waitlist' },
  skip: 'Skip to content',
};

/* ------------------------------------------------------------------ hero */

export const hero = {
  tag: 'AI-powered study app',
  headline: ['Study smarter.', 'Pass your', 'exams.'],
  avatarsLabel: 'Avatars students can pick in the app',
  ctaLabel: 'Get the app',
  sub: 'Bite-size O Level and A Level lessons, AI-written quizzes and flashcards that come back at the right time. Ollie keeps your streak going.',
  chips: ['Free to start', 'O Level · A Level · HND · BTS', 'English & French'],
  badges: { ai: 'AI Powered', streak: '12-day streak', xp: '+10 XP' },
  scrollCue: 'Scroll down',
  formNote: 'One email when the app opens. No spam.',
  exploreLabel: 'See what is inside',
  phone: {
    label:
      "The BoshPlus home screen: your level, the days to your exam, the next step with Ollie, and today's quests",
    greeting: 'Good evening,',
    name: 'Amara',
    level: { title: 'Level 3', toGo: '35 XP to go', progress: 0.6 },
    exam: { days: '228 days', to: 'to GCE A/L' },
    next: {
      tag: 'Up next · Physics',
      title: 'Waves and sound',
      minutes: '15 min',
      today: '11 / 25 min today',
      message: "Nice start! 1 quest left on today's board.",
      progress: 0.44,
      cta: 'Start',
    },
    quests: {
      title: "Today's Quests",
      sub: '1 of 3 done · resets in 5 h',
      xp: '+80 XP',
      items: [
        { art: 'quest-done', label: 'Finish a lesson', detail: 'Lesson complete!', chip: 'Done', done: true, progress: 0 },
        { art: 'quest-questions', label: 'Answer 20 questions', detail: 'Mixed practice from your subjects', chip: 'Start', done: false, progress: 0 },
        { art: 'quest-study-time', label: 'Study 25 minutes', detail: '', chip: '11 / 25', done: false, progress: 0.44 },
      ],
    },
    week: { title: 'This Week', sub: '11m of your 2h 30m goal', days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], today: 5, progress: 0.07 },
    tabs: ['Home', 'Learn', 'Practice', 'Papers', 'Profile'],
  },
};

/* ------------------------------------------------------------------ subjects */

export type Subject = { name: string; level: string; color: SubjectKey; image: Img; soon?: boolean };

export const subjects: { label: string; items: Subject[] } = {
  label: 'Subjects we cover',
  items: [
    { name: 'Maths', level: 'O · A Level', color: 'maths', image: subjectImg('subject-mathematics.webp') },
    { name: 'Physics', level: 'O Level', color: 'physics', image: subjectImg('subject-physics.webp') },
    { name: 'Chemistry', level: 'O Level', color: 'chemistry', image: subjectImg('subject-chemistry.webp') },
    { name: 'Biology', level: 'A Level', color: 'biology', image: subjectImg('subject-biology.webp') },
    { name: 'Computer Science', level: 'O · A Level', color: 'computing', image: subjectImg('subject-computing.webp') },
    { name: 'ICT', level: 'A Level', color: 'computing', image: subjectImg('subject-ict.webp') },
    { name: 'English', level: 'Soon', color: 'english', image: subjectImg('subject-english.webp'), soon: true },
    { name: 'Economics', level: 'Soon', color: 'economics', image: subjectImg('subject-economics.webp'), soon: true },
  ],
};

/* ------------------------------------------------------------------ features */

export type Tone = 'primary' | 'ai' | 'mint' | 'streak' | 'xp' | 'rose' | 'hero' | 'teal';

export const features = {
  pill: 'Features',
  intro: 'Built for the way you actually revise: a few minutes a day, every day, with something to show for it.',
  headline: ['Everything you need to revise, in one ', 'playful', ' app.'],
  big: [
    {
      n: '01',
      tone: 'primary' as Tone,
      icon: 'menu_book',
      title: 'Lessons for O Level and A Level',
      body: 'Short, clear lessons that follow your syllabus, unit by unit, as a quest path.',
      chips: ['Maths', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'ICT'],
      href: '/#app',
    },
    {
      n: '02',
      tone: 'ai' as Tone,
      icon: 'auto_awesome',
      title: 'AI-written quizzes and practice papers',
      body: "Every question is written from your lessons and syllabus, with a hint when you're stuck and a full practice paper when you're ready.",
      href: '/#tutor',
    },
    {
      n: '03',
      tone: 'mint' as Tone,
      icon: 'style',
      title: 'Flashcards that come back at the right time',
      body: "Finish a lesson and its key ideas become flashcards. Spaced repetition brings each one back just before you'd forget it.",
      href: '/#app',
    },
  ],
  moreTitle: "And there's more",
  more: [
    { tone: 'streak' as Tone, icon: 'local_fire_department', title: 'Streaks, XP, badges and a weekly league', body: 'Keep your flame alive, level up, and climb an opt-in weekly XP league with students on your course.', art: 'streak' },
    { tone: 'rose' as Tone, icon: 'forum', title: 'Student forum', body: 'Ask, answer and help each other, with moderation built in.', art: 'friends' },
    { tone: 'primary' as Tone, icon: 'timer', title: 'Study rooms', body: 'Join friends with a room code and focus together on one shared timer. Or go solo.', art: 'studyRoom', wide: true },
    { tone: 'teal' as Tone, icon: 'calculate', title: 'Study tools', body: 'Calculator, periodic table, unit converter, formula sheets and a graph plotter.' },
    { tone: 'hero' as Tone, icon: 'code', title: 'Code playground and challenges', body: 'Write and run real JavaScript, Python and web code on your phone, then try checked coding challenges for XP.', art: 'coding', wide: true, chips: ['JS', 'Python', 'HTML/CSS'] },
    { tone: 'ai' as Tone, icon: 'workspace_premium', title: 'Real HND past papers', body: 'Scans of the national HND papers, 2020 to 2025 so far. Browse the reviewed questions, or download a paper and read it offline.', art: 'exam' },
    { tone: 'xp' as Tone, icon: 'widgets', title: 'Home-screen widget', body: 'Ollie and your streak, right on your iPhone home screen.' },
    { tone: 'rose' as Tone, icon: 'notifications_active', title: 'Notifications', body: 'A friendly nudge before your streak ends, plus replies from the forum in one inbox.' },
    { tone: 'primary' as Tone, icon: 'cloud_sync', title: 'Cloud sync across devices', body: 'Sign in and your progress, streak and flashcards follow you to any phone.', wide: true, sync: true },
  ],
};

/* ------------------------------------------------------------------ AI tutor */

export const tutor = {
  pill: 'AI tutor',
  headline: 'Stuck? Ask Ollie.',
  body: 'Ollie is the AI tutor inside BoshPlus. Ask a question in your own words, snap a photo of a problem, or talk out loud. Ollie answers step by step, using your syllabus.',
  modes: [
    { icon: 'chat', label: 'Type a question' },
    { icon: 'document_scanner', label: 'Scan a problem' },
    { icon: 'mic', label: 'Ask by voice' },
    { icon: 'volume_up', label: 'Hear it read aloud' },
  ],
  demo: {
    label: 'Demo: a short chat with Ollie and a practice question',
    name: 'Ollie',
    subtitle: 'AI tutor · Physics, O Level',
    tag: 'Demo',
    question: 'How do I find the speed of a wave?',
    answerLead: 'Multiply the frequency by the wavelength:',
    formula: 'v = f × λ = 50 × 2 = 100 m/s',
    answerTail: 'Want to try one?',
    quiz: {
      kicker: 'Try it · tap an answer',
      xp: '+10 XP',
      prompt: 'A wave has frequency 20 Hz and wavelength 3 m. What is its speed?',
      options: ['6.7 m/s', '60 m/s', '23 m/s', '0.15 m/s'],
      correct: 1,
      idle: 'Tap an answer to see how Ollie reacts.',
      right: 'Correct! 20 × 3 = 60 m/s. +10 XP',
      wrong: 'Not quite. Multiply, don’t divide: v = f × λ.',
      retry: 'Try again',
    },
    typing: 'Ollie is writing your next question…',
  },
  stepsTitle: 'How it works',
  steps: [
    { title: 'Pick your path', body: 'Choose O Level, A Level, HND or BTS and your subjects or programme. Ollie learns your syllabus.' },
    { title: 'Learn and practise', body: 'Read a short lesson, then answer questions written from it, with hints when you need them.' },
    { title: 'Fix your mistakes', body: 'Wrong answers come back in revision until you get them right. Ask Ollie why at any step.' },
  ],
  disclaimer:
    'AI can make mistakes. BoshPlus asks before it sends your questions to the AI, and you can check every answer against your lesson.',
};

/* ------------------------------------------------------------------ app showcase */

export type Screen = {
  id: string;
  label: string;
  icon: string;
  title: string;
  tone: Tone;
  kicker: string;
  heroTitle: string;
  heroSub: string;
  progress: number;
  rows: { icon: string; label: string; meta: string }[];
  headline: string;
  blurb: string;
};

export const showcase = {
  pill: 'Inside the app',
  headline: 'Take a look around.',
  hint: 'Scroll to flip through the app',
  /** A 30-second loop recorded from the app, with a voice-over (website/demo-src has the recordings, the narration and the scripts that build it). */
  video: {
    label: 'Demo of the BoshPlus app: a lesson, an AI-written quiz answered correctly for +10 XP, progress on the quest path, and Professor Ollie explaining wave speed',
    caption: 'Recorded in the app',
    src: '/video/demo-en.mp4' as string | null,
    poster: '/video/demo-en.jpg',
    play: 'Play the demo',
    pause: 'Pause the demo',
    soundOn: 'Turn on the voice-over',
    soundOff: 'Mute the voice-over',
    fullscreen: 'Watch the demo full screen',
  },
  screens: [
    {
      id: 'learn', label: 'Learn', icon: 'school', title: 'Learn', tone: 'primary', kicker: 'Unit 3 · Waves', heroTitle: 'Your quest path', heroSub: '4 of 6 lessons done', progress: 0.66,
      rows: [
        { icon: 'check_circle', label: 'What is a wave?', meta: 'Perfect' },
        { icon: 'check_circle', label: 'Wave speed', meta: 'Mastered' },
        { icon: 'play_circle', label: 'Sound waves', meta: 'Current' },
        { icon: 'lock', label: 'Unit test', meta: 'Boss stage' },
      ],
      headline: 'Lessons laid out as a quest path.',
      blurb: 'Each unit is a trail of short lessons ending in a boss stage. Finish a lesson to unlock the next one and earn XP.',
    },
    {
      id: 'quiz', label: 'Quiz', icon: 'quiz', title: 'Daily practice', tone: 'ai', kicker: 'Question 7 of 10', heroTitle: 'Combo × 3', heroSub: 'Keep it going for bonus XP', progress: 0.7,
      rows: [
        { icon: 'lightbulb', label: 'Hint: think about frequency', meta: 'Hint' },
        { icon: 'check_circle', label: 'v = f × λ', meta: 'Correct' },
        { icon: 'volume_up', label: 'Read the question aloud', meta: 'Voice' },
        { icon: 'description', label: 'Practice paper', meta: 'Full paper' },
      ],
      headline: 'Questions written from your lessons.',
      blurb: 'Daily rounds of 10, topic practice and full practice papers, all written by AI from your syllabus. Hints and read-aloud are built in.',
    },
    {
      id: 'revise', label: 'Revise', icon: 'style', title: 'Revise', tone: 'mint', kicker: 'Spaced repetition', heroTitle: '12 cards due today', heroSub: 'About 4 minutes', progress: 0.25,
      rows: [
        { icon: 'style', label: 'What is mitosis?', meta: 'Due' },
        { icon: 'style', label: 'Define wavelength', meta: 'Due' },
        { icon: 'replay', label: 'Fix your 3 mistakes', meta: 'Mistakes' },
        { icon: 'event', label: 'Next review', meta: 'Tomorrow' },
      ],
      headline: 'Remember it on exam day.',
      blurb: 'Finished lessons turn into flashcards. BoshPlus brings each card back just before you would forget it.',
    },
    {
      id: 'community', label: 'Community', icon: 'forum', title: 'Community', tone: 'rose', kicker: 'Physics · O Level', heroTitle: 'Student forum', heroSub: 'Moderated by the BoshPlus team', progress: 1,
      rows: [
        { icon: 'help', label: 'Wavelength from a graph?', meta: '4 replies' },
        { icon: 'help', label: 'Tips for paper 2?', meta: '7 replies' },
        { icon: 'timer', label: 'Study room · code K7M2QD', meta: 'Join' },
        { icon: 'leaderboard', label: 'Weekly league', meta: 'Opt-in' },
      ],
      headline: 'Learn together, safely.',
      blurb: 'Ask and answer in a moderated forum, focus with friends in study rooms, and climb the weekly league if you want to.',
    },
    {
      id: 'tools', label: 'Tools', icon: 'calculate', title: 'Study tools', tone: 'teal', kicker: 'Study Lab', heroTitle: 'Daily trial', heroSub: 'Use a tool to complete today’s quest', progress: 0.4,
      rows: [
        { icon: 'calculate', label: 'Scientific calculator', meta: '' },
        { icon: 'science', label: 'Periodic table', meta: '' },
        { icon: 'straighten', label: 'Unit converter', meta: '' },
        { icon: 'show_chart', label: 'Graph plotter', meta: '' },
      ],
      headline: 'All your study tools in one place.',
      blurb: 'Calculator, periodic table, unit converter, formula sheets, graphing and chemistry helpers, with quests and badges on top.',
    },
    {
      id: 'code', label: 'Code', icon: 'code', title: 'BoshPlus Codes', tone: 'hero', kicker: 'Challenge', heroTitle: 'Reverse a string', heroSub: 'Python · checked when you run it', progress: 0.55,
      rows: [
        { icon: 'javascript', label: 'JavaScript playground', meta: 'Run' },
        { icon: 'terminal', label: 'Python playground', meta: 'Run' },
        { icon: 'html', label: 'Web: HTML + CSS', meta: 'Preview' },
        { icon: 'emoji_events', label: 'Coding challenges', meta: '+10 XP' },
      ],
      headline: 'Write real code on your phone.',
      blurb: 'Run JavaScript, Python and web code right in the app, then take on coding challenges that check your answer.',
    },
  ] satisfies Screen[],
};

/* ------------------------------------------------------------------ gamification */

export const gamification = {
  pill: 'The fun part',
  headline: 'Revision that feels like a game.',
  streak: { days: 12, label: 'day streak', week: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], doneDays: 5, note: 'Every 5 days, Ollie throws you a party. Miss a day? A streak freeze can save it.' },
  xp: { total: 1240, level: 7, progress: 0.72, toNext: '160 XP to level 8', rules: [{ label: 'Correct answer', value: '+10' }, { label: 'Lesson finished', value: '+XP' }, { label: 'Coding challenge', value: '+10' }] },
  ranks: { title: 'Climb the ranks', unlocked: 3, note: 'Earn badges for streaks, perfect quizzes and code challenges.' },
  league: {
    title: 'Weekly league',
    sample: 'Sample',
    rows: [
      { name: 'Brenda', xp: '1,240 XP', avatar: 1 },
      { name: 'Junior', xp: '1,105 XP', avatar: 2 },
      { name: 'You', xp: '980 XP', avatar: 0, me: true },
      { name: 'Nadia', xp: '860 XP', avatar: -1 },
    ],
    note: 'Opt-in. Ranks students on your course by XP earned this week.',
  },
};

/* ------------------------------------------------------------------ why */

export const why = {
  pill: 'Why BoshPlus',
  headline: 'Made for students like you.',
  items: [
    { tone: 'primary' as Tone, icon: 'target', title: 'Follows your syllabus', body: 'Lessons and questions match what your exam actually covers. No guesswork.' },
    { tone: 'streak' as Tone, icon: 'schedule', title: 'A few minutes a day', body: 'Short sessions with a daily goal you set. Track your study time on a calendar.' },
    { tone: 'ai' as Tone, icon: 'psychology', title: "Help the moment you're stuck", body: 'Hints in every quiz and Ollie the AI tutor, ready day and night.' },
    { tone: 'mint' as Tone, icon: 'translate', title: 'English and French', body: 'Use the app in the language you study in.' },
  ],
  parents: {
    title: 'For parents',
    points: [
      { icon: 'verified_user', label: 'The AI asks before it is used' },
      { icon: 'shield', label: 'Moderated forum, preset cheers only in study rooms' },
      { icon: 'delete', label: 'Delete the account and its data from the app' },
    ],
    link: { label: 'Privacy FAQ', href: '/#faq' },
  },
};

/* ------------------------------------------------------------------ stats (real numbers) */

/**
 * The numbers themselves are not typed here: lessons, units and courses are counted from the app's course files
 * (generated/app-content.json, rebuilt by `node scripts/website/export-app-data.mjs` at the repo root), and
 * students / questions answered come live from the app's database (lib/server/stats.ts).
 */
export const stats = {
  title: 'BoshPlus so far',
  realLabel: 'Real numbers',
  liveLabel: 'Real numbers · updated hourly',
  /** The live numbers stay hidden until they reach these, so the card never brags about "3 students". */
  showLiveAt: { students: 100, answered: 1000 },
  labels: {
    lessons: (subjects: number) => `lessons across ${subjects} subjects`,
    units: 'units, each a path of short lessons',
    courses: (levels: readonly string[]) => `courses for ${levels.length > 1 ? `${levels.slice(0, -1).join(', ')} and ${levels.at(-1)}` : levels[0]}`,
    answered: 'questions answered',
    students: 'students learning',
  },
  liveNote: 'Students and answers count accounts that back up their progress.',
};

/* ------------------------------------------------------------------ pricing */

export const pricing = {
  pill: 'Pricing',
  headline: 'Free to learn. Premium for extras.',
  sub: 'Everything you need to study is free. Premium adds more practice papers and printable PDFs.',
  billingLive: false,
  free: {
    name: 'Free',
    price: '$0',
    note: 'Forever. No card needed.',
    features: [
      'All lessons for your path',
      'AI-written daily and topic quizzes',
      'Flashcards with spaced repetition',
      'Ollie, the AI tutor',
      'Forum, study rooms and weekly league',
      'Study tools and code playground',
      'First practice paper of each subject',
      'Real HND past papers to download and read offline',
    ],
    cta: { label: 'Start free', href: '/#download' },
  },
  premium: {
    name: 'Premium',
    // Shown instead of the price until payments exist (billingLive). Set price and note when they do.
    soonPrice: 'Coming soon',
    price: '[PRICE]',
    note: '[per month]',
    features: ['Everything in Free', 'More AI practice papers in every subject', 'Download your practice papers as PDF, with the marking scheme'],
    soon: "Payments coming soon. Join the waitlist and we'll tell you when Premium opens.",
    cta: { label: "Tell me when it's ready", href: '/#waitlist' },
  },
};

/* ------------------------------------------------------------------ support / donations */

export const support = {
  pill: 'Support us',
  headline: 'Help every student learn for free.',
  body: 'BoshPlus is an independent project. Your gift pays for the servers and the AI that write and check questions, for new lessons and subjects, and for keeping the free plan free.',
  currency: 'usd',
  currencySymbol: '$',
  amounts: [2, 5, 10, 25],
  defaultAmount: 5,
  /** Whole currency units. The API enforces the same limits. */
  min: 1,
  max: 500,
  /** Donations go live only when the checkout keys exist AND this is set (NEXT_PUBLIC_DONATIONS_LIVE=true). */
  live: process.env.NEXT_PUBLIC_DONATIONS_LIVE === 'true',
  /**
   * Mobile money (MTN MoMo, Orange Money) through pawaPay, in francs CFA. Shown when NEXT_PUBLIC_MOMO_DONATIONS_LIVE=true;
   * the server also needs PAWAPAY_API_TOKEN. The amounts are suggestions you can change.
   */
  momo: {
    live: process.env.NEXT_PUBLIC_MOMO_DONATIONS_LIVE === 'true',
    currency: 'XAF',
    amounts: [500, 1000, 2000, 5000],
    defaultAmount: 1000,
    min: 100,
    max: 500000,
    methodLegend: 'How do you want to give?',
    method: { momo: 'Mobile Money', card: 'Card' },
    network: 'Network',
    mtn: 'MTN MoMo',
    orange: 'Orange Money',
    phone: 'Mobile money number',
    phoneHint: '6 77 12 34 56',
    customLabel: 'Your amount (FCFA, 100 to 500 000)',
    cta: 'Give {amount} FCFA',
    sending: 'Sending the request…',
    approveTitle: 'Approve on your phone',
    approveBody: 'A prompt from {network} is on its way. Enter your PIN to approve the gift. This card updates by itself.',
    waiting: 'Waiting for {network}…',
    stillWaiting: 'Still waiting? Open your mobile money menu to see pending approvals, or start again.',
    doneTitle: 'Thank you!',
    doneBody: 'Your gift arrived. It keeps BoshPlus free for students.',
    failTitle: 'The gift did not go through',
    failBody: 'Nothing more is needed from you. You can try again.',
    retry: 'Try again',
    badPhone: 'Enter a Cameroon mobile number, like 6 77 12 34 56.',
    amountRange: 'Choose an amount from 100 to 500 000 FCFA.',
    note: 'Paid through pawaPay. BoshPlus never sees your PIN.',
  },
  card: {
    title: 'Support BoshPlus',
    secure: 'Secure checkout',
    frequency: { once: 'One-time', monthly: 'Monthly' },
    amountLegend: 'Choose an amount',
    custom: 'Custom',
    customLabel: 'Your amount (USD, $1–$500)',
    wall: 'Add my first name to the supporters wall',
    wallNote: '(optional; ask us to remove it any time)',
    wallName: 'First name for the wall',
    cta: 'Support BoshPlus',
    ctaMonthly: 'a month',
    hosted: "You'll finish on our payment provider's secure page. We never see or store your card details.",
    soon: 'Donations opening soon',
    soonNote: "Leave your email and we'll tell you once donations open.",
    soonButton: 'Notify me',
    trust: ['Voluntary', 'Unlocks no features', 'Cancel monthly any time'],
  },
  otherWaysTitle: 'Other ways to give',
  otherWays: [
    { icon: 'smartphone', tone: 'xp' as Tone, title: 'Mobile money', rows: [['Provider', '[MTN MoMo / Orange Money]'], ['Number', '[+000 000 000 000]'], ['Name', '[Account name]']] },
    { icon: 'account_balance', tone: 'primary' as Tone, title: 'Bank transfer', rows: [['Bank', '[Bank name]'], ['Account', '[Account number / IBAN]'], ['Reference', 'BOSHPLUS']] },
    { icon: 'local_cafe', tone: 'streak' as Tone, title: 'Buy us a coffee', body: 'A quick one-off tip. Opens in a new tab.', href: '[coffee-link]' },
  ],
  whereTitle: 'Where your money goes',
  whereHeadline: 'Every gift keeps BoshPlus running.',
  where: [
    { n: '01', tone: 'primary' as Tone, icon: 'dns', title: 'Servers and AI', body: 'Hosting, cloud sync, and the AI that writes, checks and explains questions.' },
    { n: '02', tone: 'ai' as Tone, icon: 'menu_book', title: 'New lessons', body: 'More subjects and levels, starting with the ones students ask for most.' },
    { n: '03', tone: 'mint' as Tone, icon: 'lock_open', title: 'Free access', body: 'Keeping the free plan free, for every student who needs it.' },
  ],
  /** Real, consenting supporters only. The wall stays hidden while this is empty. */
  wall: [] as string[],
  wallTitle: 'Supporters wall',
  freeHelpTitle: "Can't give right now? You can still help.",
  freeHelp: [
    { icon: 'share', label: 'Tell a classmate about BoshPlus.' },
    { icon: 'rate_review', label: "Spot a mistake, or have an idea? Tell us on the app's Feedback screen." },
    { icon: 'forum', label: "Answer a classmate's question in the forum." },
  ],
  goodToKnowTitle: 'Good to know',
  goodToKnow: [
    { icon: 'volunteer_activism', strong: 'Voluntary.', text: 'Donations are a gift and unlock no features in the app.' },
    { icon: 'receipt_long', strong: 'Not tax-deductible.', text: 'BoshPlus is not a registered charity. [Update if this changes.]' },
    { icon: 'credit_card_off', strong: 'We never see your card.', text: "Payment happens on our payment provider's hosted page, which also emails your receipt." },
    { icon: 'event_repeat', strong: 'Monthly gifts', text: 'can be cancelled any time from the link in your receipt.' },
    { icon: 'undo', strong: 'Refunds.', text: 'Made a mistake? Write to us within [14] days:' },
  ],
  thanks: {
    pill: 'Thank you',
    headline: 'You just helped a student learn.',
    body: 'Thank you for supporting BoshPlus. If your payment went through, our payment provider will email your receipt shortly. A monthly gift can be cancelled from that email at any time.',
    home: 'Back to home',
    share: 'Share BoshPlus',
    retry: "Payment didn't go through? You can",
    retryLink: 'try again',
    questions: 'Questions or a refund:',
  },
};

/* ------------------------------------------------------------------ testimonials (sample) */

export const testimonials = {
  /** The section stays hidden until the cards below are real, consented quotes: replace them, then set this to true. */
  real: false,
  pill: 'Students say',
  headline: 'What students think.',
  sampleLabel: 'Sample cards · replace with real, consented quotes',
  items: [
    { quote: "[A student's quote about how BoshPlus helped them revise goes here.]", name: '[First name]', role: '[O Level · School]', avatar: 1, tone: 'primary' as Tone },
    { quote: "[A student's quote about the AI tutor or practice papers goes here.]", name: '[First name]', role: '[A Level · School]', avatar: 2, tone: 'ai' as Tone },
    { quote: "[A parent's or teacher's quote goes here.]", name: '[First name]', role: '[Parent · Town]', avatar: 0, tone: 'streak' as Tone },
  ],
};

/* ------------------------------------------------------------------ blog (MDX in content/blog) */

export const blog = {
  pill: 'Blog',
  headline: 'Latest from BoshPlus',
  placeholderLabel: '',
  /** The home row's button and the posts' back link: the blog page (/blog). */
  all: 'All posts',
  intro: 'Study tips, exam guides and coding for O Level, A Level, HND and BTS students.',
  keepReading: 'Keep reading',
  meta: { title: 'Blog', description: 'Study tips, exam guides and coding for O Level, A Level, HND and BTS students, from the BoshPlus team.' },
  /** Each slug has a matching content/blog/<slug>.mdx file. */
  posts: [
    { slug: 'revise-in-15-minutes', tag: 'Study tips', title: 'How to revise in 15 minutes a day', excerpt: 'Short daily sessions beat long weekend ones. Here is how to make fifteen minutes really count.', date: '16 November 2026', minutes: '3', image: 'reading', tone: 'primary' as Tone },
    { slug: 'o-level-physics-paper-2', tag: 'Exam guide', title: 'O Level Physics: what to expect in paper 2', excerpt: 'How paper 2 is built, where the examiners say marks were lost in 2023, and how to score more.', date: '16 November 2026', minutes: '3', image: 'physics', tone: 'ai' as Tone },
    { slug: 'a-level-biology-topics', tag: 'Exam guide', title: 'A Level Biology: where candidates lose marks', excerpt: 'What the 2024 examiners’ report says about weak areas, and how to turn it into a revision plan.', date: '16 November 2026', minutes: '3', image: 'biology', tone: 'mint' as Tone },
    { slug: 'why-flashcards-work', tag: 'Study tips', title: 'Why flashcards work, and how to use them', excerpt: 'Retrieval practice and spaced repetition, explained simply, with tips for making good cards.', date: '16 November 2026', minutes: '3', image: 'flashcards', tone: 'streak' as Tone },
    { slug: 'first-python-program', tag: 'Coding', title: 'Your first Python program on your phone', excerpt: 'Write and run real Python in BoshPlus Codes, step by step: print, variables, input and loops.', date: '16 November 2026', minutes: '3', image: 'coding', tone: 'teal' as Tone },
  ],
};

export type BlogPost = (typeof blog.posts)[number];

/* ------------------------------------------------------------------ FAQ */

export const faq = {
  pill: 'FAQ',
  headline: "Questions? We've got answers.",
  more: "Can't find yours?",
  moreLink: 'Email us',
  items: [
    { id: 'price', q: 'How much does BoshPlus cost?', a: 'BoshPlus is free to use: lessons, quizzes, flashcards, the AI tutor, the forum and the study tools. Premium adds more practice papers and PDF downloads of them. Payments are not open yet; join the waitlist to hear when they are.' },
    { id: 'subjects', q: 'Which subjects and levels are covered?', a: 'O Level Maths, Physics, Chemistry and Computer Science; A Level Maths, Biology, Computer Science and ICT; and an HND question bank. BTS students pick their programme and get Ollie and AI-written practice papers; BTS has no lessons yet. More subjects are on the way.' },
    { id: 'offline', q: 'Can I use it offline?', a: 'Lessons and your flashcards work without internet. AI quizzes, the AI tutor, the forum, study rooms and cloud sync need a connection. [Confirm before launch.]' },
    { id: 'devices', q: 'Which phones does it work on?', a: 'iPhone and Android phones. The home-screen widget is on iPhone for now. Sign in and your progress syncs across devices.' },
    { id: 'privacy', q: 'Is my data safe? What about children?', a: 'We only collect what the app needs to work, and we never sell your data or show ads. BoshPlus asks before it sends anything to the AI, the forum is moderated, and you can delete your account and its data from inside the app. BoshPlus is for students aged 13 and over; if you are under 18, check with a parent or teacher first. Read the Privacy Policy for details.' },
    { id: 'contact', q: 'How do I contact you?', a: `Email ${site.contact.hello}. For donations and refunds, write to ${site.contact.support}.` },
  ],
};

/* ------------------------------------------------------------------ CTA + forms */

export const cta = {
  headline: 'Ready to level up your grades?',
  body: "BoshPlus is almost in the stores. Leave your email and we'll tell you the day it's out.",
  qrLabel: 'QR code placeholder: will link to the store page',
  qrCaption: 'Scan to open the store page [QR at launch]',
  support: 'Support us',
};

export const forms = {
  emailLabel: 'Email address',
  emailPlaceholder: 'you@example.com',
  honeypotLabel: 'Leave this empty',
  invalidEmail: 'Please enter a valid email, like you@example.com.',
  rateLimited: 'Too many tries. Please wait a minute and try again.',
  failed: 'Something went wrong on our side. Please try again.',
  waitlist: { button: 'Join the waitlist', sending: 'Joining…', successTitle: "You're on the list!", success: 'Ollie will email you on launch day. Nothing else.' },
  /** After joining the waitlist: send BoshPlus to friends (WhatsApp first: that's where students share). */
  invite: {
    title: 'Invite your friends',
    body: 'Revising is easier together. Send BoshPlus to your class group.',
    whatsapp: 'Share on WhatsApp',
    copy: 'Copy link',
    more: 'More apps',
    message: 'I just joined the BoshPlus waitlist: free O Level and A Level revision with short lessons, quizzes and an AI tutor, in English and French. Join me!',
  },
  donations: { success: "We'll email you once donations open." },
  newsletter: { title: 'Study tips in your inbox', body: "One short email when there's something worth reading. Unsubscribe any time.", button: 'Subscribe', sending: 'Sending…', success: "Subscribed! Check your inbox." },
  contact: {
    title: 'Questions about supporting us?',
    body: 'Send us a message and we’ll reply by email.',
    name: 'Your name',
    message: 'Your message',
    button: 'Send message',
    sending: 'Sending…',
    successTitle: 'Message sent!',
    success: 'Thanks for writing. We’ll reply by email.',
    tooShort: 'Please write a little more (at least 10 characters).',
  },
};

/* ------------------------------------------------------------------ footer */

export const footer = {
  follow: 'Follow us',
  columns: [
    { title: 'Product', links: [{ label: 'Features', href: '/#features' }, { label: 'AI Tutor', href: '/ai-study-tutor' }, { label: 'The App', href: '/#app' }, { label: 'Pricing', href: '/#pricing' }, { label: 'Free study tools', href: '/tools' }, { label: 'Download', href: '/download' }] },
    { title: 'Exams', links: [{ label: 'O Level', href: '/exams/o-level' }, { label: 'A Level', href: '/exams/a-level' }, { label: 'HND', href: '/exams/hnd' }, { label: 'BTS', href: '/exams/bts' }] },
    { title: 'Company', links: [{ label: 'About', href: '/about' }, { label: 'For schools', href: '/schools' }, { label: 'Blog', href: '/blog' }, { label: 'Contact', href: '/contact' }] },
    { title: 'Help', links: [{ label: 'Help centre', href: '/help' }, { label: 'FAQ', href: '/#faq' }] },
  ],
  /** Shown in the bottom row, beside the copyright. */
  legal: [{ label: 'Privacy', href: '/privacy' }, { label: 'Terms', href: '/terms' }],
  madeWith: 'Made with Ollie for students everywhere.',
  tagline: 'Lessons, quizzes and an AI tutor for O Level, A Level, HND and BTS. In English and French.',
  newsKicker: 'From Ollie, once in a while',
  whatsapp: 'Chat on WhatsApp',
  whatsappShort: 'WhatsApp',
  backToTop: 'Back to top',
};

/* ------------------------------------------------------------------ 404 */

export const notFound = {
  pill: 'Page not found',
  headline: 'Hoo-oops! This page flew away.',
  body: 'Ollie looked everywhere, even under the graduation cap. The link may be old, or there may be a typo in the address.',
  home: 'Back to home',
  tryTitle: 'Or try one of these',
  links: [
    { icon: 'widgets', label: 'Features', href: '/#features' },
    { icon: 'auto_awesome', label: 'AI Tutor', href: '/#tutor' },
    { icon: 'sell', label: 'Pricing', href: '/#pricing' },
    { icon: 'help', label: 'FAQ', href: '/#faq' },
    { icon: 'favorite', label: 'Support us', href: '/support' },
  ],
};

/* ------------------------------------------------------------------ free study tools (/tools) */

export const tools = {
  pill: 'Free study tools',
  headline: 'Study tools, free in your browser.',
  intro: 'The same periodic table, unit converter and formula sheets as in the BoshPlus app. No account, no download.',
  hub: [
    { id: 'periodic-table', icon: 'science', tone: 'mint' as Tone, title: 'Periodic table', body: 'All 118 elements with their mass, electron configuration, melting and boiling points.', meta: '118 elements' },
    { id: 'unit-converter', icon: 'straighten', tone: 'primary' as Tone, title: 'Unit converter', body: 'Length to capacitance: convert between {units} units and see the formula behind it.', meta: '{categories} kinds of units' },
    { id: 'formulas', icon: 'functions', tone: 'ai' as Tone, title: 'Formula sheets', body: 'Maths, physics, chemistry and engineering formulas, with what each letter means and worked examples.', meta: '{formulas} formulas' },
    { id: 'readiness', icon: 'fact_check', tone: 'xp' as Tone, title: 'GCE readiness check', body: '10 questions, about 5 minutes: find out which O Level or A Level topics you know and which to revise first.', meta: '{subjects} subjects' },
  ],
  open: 'Open',
  moreInApp: {
    title: 'Even more in the app',
    body: 'A scientific calculator, a graph plotter, an equation balancer and a moles calculator, with quests and XP for using them.',
    cta: 'Get the app',
  },
  crumbs: { tools: 'Study tools' },
  table: {
    title: 'Periodic table',
    intro: 'Tap an element to see everything about it. The colours show each family.',
    families: 'Families',
    all: 'All',
    scrollHint: 'Swipe sideways to see the whole table.',
    seriesNote: 'Lanthanides and actinides',
  },
  categories: {
    'alkali-metal': 'Alkali metals',
    'alkaline-earth-metal': 'Alkaline earth metals',
    'transition-metal': 'Transition metals',
    'post-transition-metal': 'Post-transition metals',
    metalloid: 'Metalloids',
    nonmetal: 'Nonmetals',
    halogen: 'Halogens',
    'noble-gas': 'Noble gases',
    lanthanide: 'Lanthanides',
    actinide: 'Actinides',
  } as Record<string, string>,
  categorySingular: {
    'alkali-metal': 'Alkali metal',
    'alkaline-earth-metal': 'Alkaline earth metal',
    'transition-metal': 'Transition metal',
    'post-transition-metal': 'Post-transition metal',
    metalloid: 'Metalloid',
    nonmetal: 'Nonmetal',
    halogen: 'Halogen',
    'noble-gas': 'Noble gas',
    lanthanide: 'Lanthanide',
    actinide: 'Actinide',
  } as Record<string, string>,
  element: {
    atomicNumber: 'Atomic number',
    atomicMass: 'Relative atomic mass',
    massNumber: 'Mass number of the longest-lived isotope (no standard atomic weight)',
    group: 'Group',
    period: 'Period',
    block: 'Block',
    blockValue: '{block}-block',
    noGroup: 'none (f-block series)',
    category: 'Family',
    state: 'State at room temperature',
    states: { solid: 'Solid', liquid: 'Liquid', gas: 'Gas', unknown: 'Unknown' } as Record<string, string>,
    density: 'Density',
    melting: 'Melting point',
    boiling: 'Boiling point',
    configuration: 'Electron configuration',
    shells: 'Electrons per shell',
    oxidation: 'Common oxidation states',
    latin: 'Latin name (gives the symbol)',
    estimated: 'estimate',
    unknown: 'Not known',
    none: 'None well established',
    previous: 'Previous',
    next: 'Next',
    backToTable: 'Back to the periodic table',
    metaDescription: '{name} ({symbol}), element {number}: relative atomic mass {mass}, electron configuration, melting and boiling points and more.',
  },
  units: {
    title: 'Unit converter',
    intro: 'Pick a kind of unit, type a value and choose the units. The answer updates as you type.',
    kind: 'Kind of unit',
    quantity: 'Quantity',
    value: 'Value',
    from: 'From',
    to: 'To',
    swap: 'Swap units',
    result: 'Result',
    how: 'How it works:',
    invalid: 'Type a number, like 12.5 or 3e8.',
    everyUnit: '{value} {unit} in every unit',
  },
  formulas: {
    title: 'Formula sheets',
    intro: 'Every formula says what each letter means, when it works, and most have a worked example.',
    count: '{n} formulas',
    topics: 'Topics',
    search: 'Search these formulas',
    searchPlaceholder: 'Try "speed", "moles" or "area"',
    noResults: 'No formula matches that. Try a shorter word.',
    where: 'Where',
    conditions: 'When it works:',
    example: 'Worked example',
    answer: 'Answer:',
    englishOnly: '',
    backToSubjects: 'All formula sheets',
    subjects: { mathematics: 'Mathematics', physics: 'Physics', chemistry: 'Chemistry', electrical: 'Electrical engineering', engineering: 'General engineering' } as Record<string, string>,
  },
  readiness: {
    title: 'GCE readiness check',
    intro: 'Answer 10 questions in about 5 minutes and see which topics you know and which to revise first. Free, no account needed.',
    crumb: 'Readiness check',
    levels: { GCE_OL: 'O Level', GCE_AL: 'A Level' } as Record<string, string>,
    /** French subject names (English keeps the app's names). */
    subjectNames: {} as Record<string, string>,
    pick: 'Choose your subject',
    subjectMeta: '{topics} topics · {questions} questions',
    englishOnly: '',
    glance: { questions: '{n} questions', time: 'About 5 minutes', topics: '{n} topics', free: 'Free, no account' },
    lastScore: 'Last time: {score}/{total}',
    beatIt: 'Try to beat it!',
    keysHint: 'On a keyboard: press 1–4 to answer and Enter for the next question.',
    restart: 'Start again',
    howTitle: 'How it works',
    how: ['10 questions, picked from every topic of the course.', 'After each answer you see why it is right or wrong.', 'Your result shows your strong topics and what to revise first.'],
    start: 'Start the check',
    covers: 'Covers',
    question: 'Question {n} of {total}',
    choices: 'Answers',
    correct: 'Correct!',
    wrong: 'Not quite. The answer is “{answer}”.',
    hint: 'Hint',
    next: 'Next question',
    seeResult: 'See my result',
    resultPill: 'Your result',
    score: '{score} out of {total}',
    bands: [
      { min: 8, title: 'Looking ready', body: 'You know most of this. Keep it fresh with short daily practice, and look at any topic below marked “Revise”.' },
      { min: 5, title: 'On your way', body: 'A good base. Spend your next revision sessions on the topics marked “Revise”, then take the check again.' },
      { min: 0, title: 'Time to build up', body: 'There is plenty to learn, and that is fine. Start with the first topic in your plan: one short lesson a day goes a long way.' },
    ],
    snapshot: 'Ten questions are a quick snapshot, not a prediction of your exam grade.',
    byTopic: 'By topic',
    levelsOfTopic: { strong: 'Strong', almost: 'Almost', revise: 'Revise' } as Record<string, string>,
    plan: 'Your revision plan',
    planIntro: 'Start with your weakest topics. These are their lessons in the BoshPlus app:',
    planNone: 'No weak topic this time. Take the check again for a new set of questions.',
    review: 'Your mistakes, explained',
    yourAnswer: 'Your answer:',
    rightAnswer: 'Right answer:',
    retake: 'Take it again (new questions)',
    other: 'Try another subject',
    share: 'Share on WhatsApp',
    shareText: 'I scored {score}/{total} on the BoshPlus {subject} readiness check. How ready are you?',
    // The result card: a picture of the result for WhatsApp status (app/[lang]/tools/readiness/[subject]/card).
    card: {
      title: 'Your result card',
      body: 'A picture of your result for your WhatsApp status or to send to friends.',
      alt: 'Your result card: {score} out of {total}, {band}',
      share: 'Share the picture',
      save: 'Save the picture',
      loading: 'Making your card…',
      cta: 'How ready are you? Check free at',
    },
    appTitle: 'Turn your plan into daily practice',
    appBody: 'BoshPlus gives you short lessons, AI-written quizzes and flashcards for your weak topics, every day. Join the waitlist to hear when it opens.',
    teaser: {
      pill: 'Free · 5 minutes',
      title: 'How ready are you for the GCE?',
      body: 'Ten questions from your O Level or A Level course. See your strong topics and what to revise first.',
      cta: 'Take the readiness check',
    },
  },
  meta: {
    hub: { title: 'Free study tools', description: 'A free periodic table, unit converter and formula sheets for O Level, A Level, HND and BTS students. From the BoshPlus app.' },
    readiness: { title: 'GCE readiness check', description: 'A free 10-question check for O Level and A Level students: see which topics you know and what to revise first. No account needed.' },
    readinessSubject: { title: '{level} {subject} readiness check', description: 'Ten {level} {subject} questions in about 5 minutes, with explanations, a score by topic and a revision plan. Free, no account needed.' },
    table: { title: 'Periodic table', description: 'Interactive periodic table of all 118 elements, with atomic mass, electron configuration, melting and boiling points.' },
    units: { title: 'Unit converter', description: 'Convert length, mass, temperature, energy, pressure, electrical units and more, with the formula for each conversion.' },
    formulas: { title: 'Formula sheets', description: 'Maths, physics, chemistry and engineering formulas with meanings, conditions and worked examples.' },
  },
};

/* ------------------------------------------------------------------ small interface text */

/** Words inside components (buttons, screen-reader labels, errors). `{x}` marks a value filled in by lib/i18n.ts `fill`. */
export const ui = {
  nav: { main: 'Main', home: 'BoshPlus home', menu: 'Menu', openMenu: 'Open menu', closeMenu: 'Close menu', supportLong: 'Support BoshPlus', getApp: 'Get the app' },
  /** The language switch shows the OTHER language. */
  language: { label: 'Language', other: 'Français', otherShort: 'FR', aria: 'Lire ce site en français' },
  theme: { system: 'Theme: follow system', light: 'Theme: light', dark: 'Theme: dark', switchTo: '{current}. Switch to {next}.', names: { system: 'system', light: 'light', dark: 'dark' } },
  getAppBar: { published: 'BoshPlus is free to start', soon: 'Be first to get BoshPlus', get: 'Get the app', join: 'Join' },
  stores: { appleSoon: 'Coming soon to the', appleLive: 'Download on the', googleSoon: 'Coming soon on', googleLive: 'Get it on' },
  footer: { nav: 'Footer', rights: 'All rights reserved.', soon: 'soon' },
  supportSection: { more: 'More about supporting BoshPlus' },
  legal: { sameText: 'Same text as in the app', nav: 'Legal pages', privacy: 'Privacy', terms: 'Terms', onThisPage: 'On this page', updated: 'Last updated' },
  blog: { minRead: 'min read', previous: 'Previous posts', next: 'More posts' },
  showcase: { tabs: 'App screens', previous: 'Previous screen', next: 'Next screen', screenLabel: '{screen} screen of the BoshPlus app' },
  features: { subjects: 'Subjects', languages: 'Languages', explore: 'Explore', cardQuestion: 'What is mitosis?', cardDue: 'Due today', synced: 'Synced' },
  game: { week: 'This week: {done} of 7 days done', xpTo: 'XP to level {level}', level: 'Level {level}', locked: 'locked' },
  donation: { howOften: 'How often', amountRange: 'Please choose an amount between {min} and {max}.' },
  contact: { nameMissing: 'Please tell us your name.' },
  thanks: { copied: 'Link copied' },
  notFound: { popular: 'Popular pages' },
  breadcrumb: 'Breadcrumb',
};

/** Page titles and descriptions (search results, browser tabs, share cards). */
export const meta = {
  title: 'BoshPlus: study smarter, pass your exams',
  ogTagline: 'O Level · A Level · HND · BTS · AI tutor · streaks & XP',
  about: { title: 'About BoshPlus', description: 'Why BoshPlus exists and what we care about: syllabus-first revision for O Level, A Level, HND and BTS students, free to learn, in English and French.' },
  contact: { title: 'Contact', description: 'Questions, ideas, a bug or a school partnership? Write to the BoshPlus team.' },
  help: { title: 'Help centre', description: 'Answers to common questions about BoshPlus: getting started, lessons and quizzes, the AI tutor, streaks, your account and Premium.' },
  download: { title: 'Download BoshPlus', description: 'BoshPlus is coming to iPhone and Android: lessons, AI-written quizzes, flashcards and an AI tutor for O Level, A Level, HND and BTS.' },
  tutor: { title: 'Ollie, your AI study tutor for the GCE, HND and BTS', description: 'Ask Ollie a question in your own words, scan a problem or ask by voice. Step-by-step answers that follow your syllabus, in English and French. Free to start.' },
  schools: { title: 'BoshPlus for schools', description: 'Help a whole class revise for the GCE: free lessons, quizzes, study rooms and a readiness check for every student, and school plans on the way.' },
  privacy: { title: 'Privacy Policy', description: 'What BoshPlus collects, why, who receives it, and the choices you have. In plain words.' },
  terms: { title: 'Terms of Service', description: 'The rules for using BoshPlus and this website, including donations.' },
  support: { title: 'Support BoshPlus', description: 'Help keep BoshPlus free for every student. Donations are voluntary, go through a secure hosted checkout, and pay for servers, new lessons and free access.' },
  invite: { title: 'A friend invited you to BoshPlus', description: 'Revise together for the GCE, HND and BTS. Use your friend’s code and you both get 3 days of Premium.' },
  thanks: { title: 'Thank you' },
  notFound: { title: 'Page not found' },
};

/* ------------------------------------------------------------------ legal (mirrors src/legal/documents.ts in the app) */

export type LegalSection = { heading: string; paragraphs?: string[]; bullets?: string[]; after?: string[] };
export type LegalDoc = { title: string; tag: string; lead: string; draftNote: string; intro: string[]; sections: LegalSection[] };

const EMAIL = site.contact.privacy;

export const privacy: LegalDoc = {
  title: 'Privacy Policy',
  tag: 'Privacy',
  lead: 'Plain words, no small print.',
  draftNote: "Draft for the website: the app's policy plus a section on this website. Have it reviewed before launch, and fill in the contact email.",
  intro: [
    'This policy explains what BoshPlus collects when you use the app and this website, why, who else receives it, and the choices you have. We have tried to keep it short and in plain words.',
    'BoshPlus is a study app for exam students. You must be at least 13 to use it. If you are under 18, please ask a parent or teacher to read this with you.',
  ],
  sections: [
    { heading: 'Who we are', paragraphs: [`BoshPlus ("we", "us") runs the app, this website and their server. We are an independent project and are not yet a registered company. To reach us about your data, write to ${EMAIL}.`] },
    {
      heading: 'What we collect',
      bullets: [
        'Your account: your email address and a password. Sign-in is handled by a service called Clerk. We never see or store your password.',
        'Your name: only the first name you type when you create your account.',
        'Your study profile: your exam path and subjects.',
        'Your progress: XP, streak, lessons finished, quiz and past-paper scores, the questions you got wrong, and how active you were each day.',
        'Your Premium status: whether you have BoshPlus Premium and when it ends, kept with your account.',
        'Your settings: language, tutor mode, read-aloud voice, sounds and tips.',
        'What you post in the Community forum: the questions and replies you write, which course and topic they belong to, and the likes and reports you make. Other students on your course see your posts with your first name and your level beside them, never your email address.',
        'Study rooms, only if you start or join one: your first name and your level are shown to the other students in the same room, together with whether you are there and the cheer you last sent. A room can be joined only with its code and holds at most 8 students. There is no chat and nothing you can type to each other.',
        'The Weekly League, only if you join it: your first name, your level and the XP you earned this week are shown to other students on your course. You can leave any time from the League screen.',
        'Your AI chats and scan history: saved on your phone. They go to your account only if you turn on "Back up my chats" in Settings. It is off unless you switch it on.',
        'What you send to the AI: the questions you type, the photos you scan, the voice notes you record and the forum posts you write (the AI reads each post once, to check it is safe, before it appears). If you use the natural read-aloud voice, the text of the answer is sent as well, so that audio can be made.',
        'Technical information: your IP address and a random number that identifies your installation of the app. We use them only to stop abuse, by counting how many requests are made. These counters expire within a day.',
        'Usage statistics: only if you switch on "Share anonymous usage statistics". They record which features are used, never your questions, photos or name.',
      ],
    },
    {
      heading: 'This website',
      paragraphs: ['The website collects less than the app. [Check each item against the live site before launch.]'],
      bullets: [
        'Waitlist and newsletter: your email address, kept only to tell you when the app launches or to send study tips. Every email has an unsubscribe link, and you can ask us to delete your address at any time.',
        'Contact form: your name, email and message, kept only to answer you.',
        "Donations: handled entirely on our payment provider's hosted page. We never see or store your card details. We receive the amount, your email for the receipt, and your first name only if you tick \"Add my name to the supporters wall\".",
        'Hosting: our hosting provider runs this website and keeps standard server logs, such as the time and IP address of a request, for a short time for security.',
        'Cookies: no advertising or tracking cookies. Your light or dark mode choice is remembered in your own browser. [Update if analytics are added.]',
      ],
    },
    {
      heading: 'Why we use it',
      paragraphs: ['We use your data only for these reasons. We do not sell it and we do not show advertising.'],
      bullets: [
        'To give you an account and keep your progress safe, so it follows you to a new phone.',
        'To answer your questions with the AI tutor, scanner and voice features.',
        'To protect the app from abuse and keep costs under control.',
        'If you allow it, to learn which features students use so we can improve them.',
      ],
    },
    {
      heading: 'Who receives your data',
      paragraphs: ['We use a few companies to run the app, and each one only gets what it needs. They may process data in countries other than yours, and we will share data if the law requires it.'],
      bullets: [
        'Clerk: signs you in and holds your email address.',
        'Supabase: the database where your profile, progress, mistakes, settings and (if you chose) chats are stored.',
        'Google (Gemini AI): receives your questions, photos, voice notes, forum posts and answers to read aloud, to produce a reply or to check a post. Google handles that content under its own terms and privacy policy. Please do not include your name, phone number or other personal details in what you send.',
        'Our hosting provider: runs our server and may keep standard server logs for a short time for security.',
        "jsDelivr (a public download network): when you first run Python, C or C++, or SQL in BoshPlus Codes, your phone downloads the matching program from it and keeps it. It can see your phone's IP address and which file was asked for. The code you write is never sent anywhere: it runs on your phone.",
        'PostHog: only if you switch on usage statistics.',
        '[Payment provider]: only if you donate on this website.',
      ],
    },
    { heading: 'What our server keeps', paragraphs: ['Our server passes your questions, photos and voice notes to the AI provider and returns the answer. It does not save them. Forum posts and replies are saved so other students can read them, and stay until you delete them or delete your account. A study room is removed when the last student leaves, or after 12 hours with nobody in it. A post that several students report is hidden from the forum, and we may keep it for review. Your account data is kept until you delete your account. Photos and voice notes are not stored in your account.'] },
    {
      heading: 'Your choices',
      bullets: [
        'Delete your account: Settings → Your account → Delete my account. This erases everything we hold about you in our database, including your forum posts, replies and likes, your place in the Weekly League and your study room, and removes your login.',
        'Leave the Weekly League: Community → Weekly League → tap "Visible". You disappear from the board straight away.',
        'Delete a forum post or reply of yours at any time, from the post itself.',
        'Back up my chats: switch it off in Settings and your backed-up chats are deleted from our database.',
        'Delete AI chats and scans from this phone: Settings → AI & privacy.',
        'AI features, usage statistics and the natural voice can each be switched off in Settings.',
        'Study reminders and streak alerts are off until you switch them on. They are set up on your phone only: we do not receive anything about them.',
        `See, correct or ask us to delete your data, including your waitlist or newsletter email: write to ${EMAIL}.`,
      ],
    },
    { heading: 'Children', paragraphs: [`BoshPlus is for students aged 13 and over. We do not knowingly collect data from anyone younger. If you think a child under 13 has an account or has joined the waitlist, write to ${EMAIL} and we will delete it.`] },
    { heading: 'Security', paragraphs: ['Data travels between the app, this website and our server over encrypted connections. Our database can only be reached by our own server, which checks who you are before it returns anything, and it only ever returns your own data. No service is perfectly secure, so please choose a strong password and keep it private.'] },
    { heading: 'Changes to this policy', paragraphs: ['If we change what we collect or who receives it, we will update this page and its date, and tell you in the app if the change matters to you.'] },
    { heading: 'Contact', paragraphs: [`Questions about your privacy: ${EMAIL}.`] },
  ],
};

export const terms: LegalDoc = {
  title: 'Terms of Service',
  tag: 'Terms',
  lead: 'The rules for using BoshPlus.',
  draftNote: "Draft for the website: the app's terms plus a section on donations. Have it reviewed before launch, and fill in the contact email.",
  intro: ['These terms are the rules for using BoshPlus and this website. By creating an account or using the app you agree to them. If you do not agree, please do not use the app.'],
  sections: [
    { heading: 'Who can use the app', paragraphs: ['You must be at least 13. If you are under 18, make sure a parent, guardian or teacher is happy for you to use it.'] },
    { heading: 'Your account', bullets: ['Give a real email address and keep your password private. You are responsible for what happens under your account.', 'One account is for one person.', 'You can delete your account at any time in Settings → Your account.'] },
    {
      heading: 'Using the app properly',
      paragraphs: ['Please do not:'],
      bullets: [
        "try to get around the limits, break the app or its server, or access anyone else's data;",
        "send the AI tutor anything unlawful, abusive or harmful, or other people's personal details;",
        "copy, resell or scrape the app's lessons, questions or answers;",
        'use the app to cheat in an exam.',
      ],
    },
    {
      heading: 'The community forum',
      paragraphs: ['The forum is a place for students on the same course to help each other. By posting you agree to:'],
      bullets: [
        'be kind: no insults, bullying, hate, threats or sexual content;',
        "keep personal details out: no phone numbers, email addresses, links or social media accounts, yours or anyone else's;",
        'never buy, sell or share leaked exam papers or answers;',
        'post only your own words and questions about your studies.',
      ],
      after: [`Every post and reply is checked by software before it appears, and other students can report it. We may hide or delete content, and close accounts that break these rules. Answers from other students can be wrong, so check anything important with your textbook or teacher. If something upsets you, tell a parent or teacher, and write to us at ${EMAIL}.`],
    },
    { heading: 'The AI tutor', paragraphs: ['Answers from Professor Ollie and the other AI features are produced by a computer. They can be wrong or incomplete. Use them to help you learn, and check anything important with your textbook or teacher. They are not professional advice.'] },
    { heading: 'Not connected to exam boards', paragraphs: ['BoshPlus is an independent study app. It is not run, endorsed or approved by any exam board, and we cannot promise any particular grade.'] },
    { heading: 'Our content and yours', paragraphs: ['The app, this website, their lessons, designs and software belong to BoshPlus or its licensors. You get a personal, non-transferable right to use them while following these terms. What you send to the app stays yours. You allow us to process it only to run the features you use, as the Privacy Policy describes.'] },
    {
      heading: 'Donations',
      paragraphs: ['[Draft. Check before donations open.]'],
      bullets: [
        'Donations made on this website are voluntary gifts. They do not buy Premium or unlock any feature.',
        'BoshPlus is not a registered charity, so donations are not tax-deductible.',
        'Payments are taken by our payment provider on its own secure page, under its own terms. We never see your card details.',
        'Monthly donations can be cancelled at any time from the link in your receipt.',
        `If you gave by mistake, write to ${site.contact.support} within [14] days and we will refund you.`,
      ],
    },
    { heading: 'Availability and changes', paragraphs: ['We work to keep the app running, but it may be unavailable at times, and we may change or remove features. If we add paid plans, we will tell you clearly what they cost before you pay.'] },
    { heading: 'Ending your use', paragraphs: ['You can stop using the app and delete your account whenever you like. We may suspend or close an account that breaks these terms or abuses the app.'] },
    { heading: 'Our responsibility', paragraphs: ['The app is provided as it is. To the extent the law allows, we are not responsible for losses that come from using it, such as missed marks or lost study time. Nothing in these terms limits any right you have by law that cannot be limited.'] },
    { heading: 'Changes to these terms', paragraphs: ['We may update these terms. If a change matters to you, we will tell you in the app. Using the app after a change means you accept it.'] },
    { heading: 'Contact', paragraphs: [`Questions about these terms: ${EMAIL}.`] },
  ],
};

/* ------------------------------------------------------------------ about, contact, help, download, schools */


/** What the website says about one exam (/exams/<slug>); the numbers on the page come from generated/exams.json. */
export type ExamWords = {
  name: string;
  pill: string;
  title: string;
  intro: string;
  metaTitle: string;
  metaDescription: string;
  /** What the app gives a student of this exam. */
  gets: { icon: string; tone: Tone; title: string; body: string }[];
  /** What it does not have for this exam yet ({n} is filled in with the number of subjects without full lessons). */
  missing: string[];
  /** HND and BTS: a note under the programmes. */
  programmesNote?: string;
  /** GCE: a link to the free readiness check. */
  try?: { href: string; label: string };
};

export const pages = {
  about: {
    pill: 'About us',
    title: 'Helping every GCE student revise with confidence.',
    intro: 'BoshPlus is a study app for O Level, A Level, HND and BTS students: short lessons that follow the syllabus, practice questions, flashcards and an AI tutor, in English and French.',
    missionTitle: 'Our mission',
    mission: 'Good revision help should not depend on money or on where you live. BoshPlus keeps everything you need to study free, and turns a few minutes a day into a small game you want to come back to.',
    valuesTitle: 'What we care about',
    values: [
      { icon: 'target', tone: 'primary' as Tone, title: 'Syllabus first', body: 'Every lesson and question is written for the exam you are actually sitting.' },
      { icon: 'lock_open', tone: 'mint' as Tone, title: 'Free to learn', body: 'Lessons, quizzes, flashcards, the AI tutor and the tools are free. Premium only adds extras.' },
      { icon: 'verified_user', tone: 'ai' as Tone, title: 'Safe and private', body: 'We ask before using AI, moderate the forum, never sell data and show no ads.' },
      { icon: 'translate', tone: 'teal' as Tone, title: 'English and French', body: 'Study in the language of your exam, in the same app.' },
    ],
    storyTitle: 'Our story',
    story: [
      'BoshPlus was born from a simple idea: making quality education more accessible, engaging, and effective for everyone.',
      'We believe that every student deserves the right tools and resources to succeed, regardless of where they come from. That’s why we created BoshPlus, an all-in-one learning platform that brings technology and education together: study smarter, prepare for exams, find learning resources, join a student community and get personalized help from AI.',
      'But this is only the beginning. Our vision is to grow BoshPlus into a platform that empowers students across Africa and beyond, helping them unlock their potential, achieve their academic goals, and prepare for a brighter future.',
    ],
    teamTitle: 'The team',
    team: [
      {
        name: 'Emmanuel Nwankwo',
        role: 'Founder & CEO',
        bio: 'Builds BoshPlus. Cares about technology, innovation and making education easier to reach.',
      },
    ],
    joinTitle: 'Want to help build BoshPlus?',
    joinBody: 'Teachers, students and developers: we would love to hear from you.',
    joinCta: 'Contact us',
  },
  contact: {
    pill: 'Contact',
    title: 'Talk to us.',
    intro: 'Questions, ideas, a bug, a school partnership or press? Write to us. We read every message and reply by email.',
    channels: [
      { icon: 'mail', key: 'hello' as const, title: 'General questions' },
      { icon: 'help', key: 'support' as const, title: 'Help with the app' },
      { icon: 'shield', key: 'privacy' as const, title: 'Privacy and your data' },
    ],
    formTitle: 'Send us a message',
    formBody: 'Fill in the form and we’ll reply to your email.',
    helpTitle: 'Looking for a quick answer?',
    helpBody: 'Most questions are answered in the help centre.',
    helpCta: 'Open the help centre',
    schoolsTitle: 'Writing for a school?',
    schoolsCta: 'See BoshPlus for schools',
  },
  help: {
    pill: 'Help centre',
    title: 'How can we help?',
    intro: 'Answers to the most common questions about BoshPlus, by topic.',
    jump: 'Topics',
    topics: [
      {
        id: 'start',
        icon: 'flag',
        title: 'Getting started',
        items: [
          { q: 'Is BoshPlus available yet?', a: 'Not yet. The app is coming soon to the App Store and Google Play. Join the waitlist and we’ll email you the day it opens.' },
          { q: 'Which levels and subjects can I study?', a: 'O Level Maths, Physics, Chemistry and Computer Science; A Level Maths, Biology, Computer Science and ICT; and an HND question bank. BTS students pick their programme and get Ollie and AI-written practice papers; BTS has no lessons yet. More subjects are on the way.' },
          { q: 'Do I need an account?', a: 'You can start learning straight away. Signing in saves your progress online, so it follows you to a new phone. [Confirm before launch.]' },
          { q: 'How do I change my level or subjects?', a: 'In the app, open Profile and choose Change path. [Confirm before launch.]' },
        ],
      },
      {
        id: 'learning',
        icon: 'school',
        title: 'Lessons, quizzes and revision',
        items: [
          { q: 'Where do the questions come from?', a: 'Each lesson has its own practice questions. Daily quizzes and practice papers are written by AI from your lessons and syllabus, then checked by a second AI before you see them.' },
          { q: 'What are the flashcards?', a: 'When you finish a lesson, its key ideas become flashcards. BoshPlus brings each card back just before you are likely to forget it, so a few minutes a day keeps everything fresh.' },
          { q: 'What happens to my mistakes?', a: 'Every wrong answer is saved in My Mistakes, so you can practise it again until you get it right.' },
        ],
      },
      {
        id: 'tutor',
        icon: 'psychology',
        title: 'Ollie, the AI tutor',
        items: [
          { q: 'What can Ollie do?', a: 'Type a question, snap a photo of a problem or ask by voice. Ollie answers step by step, using your syllabus, and can read the answer aloud.' },
          { q: 'Is the AI always right?', a: 'No. AI can make mistakes, so check answers against your lessons. BoshPlus asks before your questions are sent to the AI.' },
        ],
      },
      {
        id: 'game',
        icon: 'local_fire_department',
        title: 'Streaks, XP and the league',
        items: [
          { q: 'What happens if I miss a day?', a: 'Your streak starts again, unless a streak freeze covers the missed day.' },
          { q: 'What is the weekly league?', a: 'An opt-in ranking of students on your course by the XP they earned this week. You can stay out of it.' },
        ],
      },
      {
        id: 'account',
        icon: 'verified_user',
        title: 'Account, sync and privacy',
        items: [
          { q: 'Can I use BoshPlus on two phones?', a: 'Yes. Sign in on both and your progress, streak and flashcards follow you.' },
          { q: 'How do I delete my account?', a: 'You can delete your account and its data from inside the app. [Add the exact steps before launch.]' },
          { q: 'Do you sell my data or show ads?', a: 'No. The privacy policy explains what we collect and why.' },
        ],
      },
      {
        id: 'premium',
        icon: 'workspace_premium',
        title: 'Premium and payments',
        items: [
          { q: 'What does Premium add?', a: 'More AI practice papers in every subject, and your practice papers as PDF with the marking scheme. Everything you need to study stays free.' },
          { q: 'How do I pay?', a: 'Payments are not open yet. Join the waitlist to hear when Premium opens. [Add the payment methods when they are ready.]' },
        ],
      },
    ],
    stillTitle: 'Still stuck?',
    stillBody: 'Send us a message and we’ll help.',
    stillCta: 'Contact us',
  },
  /** /i/ADA-7K2M: where an invitation sent from the app points. */
  invite: {
    pill: 'An invitation',
    title: 'A friend wants to revise with you.',
    codeLabel: 'Your friend’s code',
    copy: 'Copy the code',
    copied: 'Code copied',
    stepsTitle: 'How to use it',
    steps: ['Get BoshPlus on your phone.', 'When you create your account, tap “A friend invited me” and type the code.', 'Finish your first lesson. You both get 3 days of Premium.'],
    soon: 'BoshPlus is not in the stores yet. Keep this code: it will work the day the app opens.',
    waitlist: 'Tell me when it opens',
    badTitle: 'This link is not complete.',
    badBody: 'A code has seven letters and numbers, like ADA-7K2M. Ask your friend to send the link again.',
  },
  download: {
    pill: 'Download',
    title: 'Get BoshPlus on your phone.',
    introSoon: 'Coming soon to iPhone and Android. Join the waitlist and we’ll email you the day it opens.',
    introLive: 'Free on iPhone and Android. Download it and start your first lesson in a minute.',
    whatTitle: 'What you get, free',
    what: [
      'Short lessons that follow your syllabus',
      'AI-written daily quizzes and practice papers',
      'Flashcards that come back at the right time',
      'Ollie, the AI tutor',
      'Streaks, XP, badges and a weekly league',
      'Study rooms, the forum and the study tools',
    ],
    worksTitle: 'Works on',
    works: [
      { icon: 'phone_iphone', label: 'iPhone' },
      { icon: 'android', label: 'Android phones' },
      { icon: 'translate', label: 'English and French' },
    ],
    waitlistTitle: 'Be first to get it',
    waitlistBody: 'One email when the app opens. No spam.',
    tryTitle: 'Try BoshPlus now, in your browser',
    try: [
      { href: '/tools/readiness', icon: 'fact_check', label: 'GCE readiness check' },
      { href: '/tools', icon: 'calculate', label: 'Free study tools' },
    ],
  },
  tutorPage: {
    pill: 'AI study tutor',
    title: 'Ollie, the AI tutor that follows your syllabus.',
    intro: 'Stuck on a topic at night, with nobody to ask? Ollie explains it step by step, in English or French, using the subjects you picked in BoshPlus.',
    doTitle: 'What you can ask Ollie to do',
    does: [
      { icon: 'lightbulb', tone: 'xp' as Tone, title: 'Explain a topic', body: 'Ask in your own words. Ollie breaks the idea into small steps with an example.' },
      { icon: 'calculate', tone: 'primary' as Tone, title: 'Work through a problem', body: 'Type it, or scan it with your camera, and follow the working one step at a time.' },
      { icon: 'quiz', tone: 'ai' as Tone, title: 'Quiz you', body: 'Ask for a few questions on a topic and get feedback on each answer.' },
      { icon: 'volume_up', tone: 'mint' as Tone, title: 'Read it aloud', body: 'Hear an answer read out, or ask your question by voice.' },
    ],
    honestTitle: 'Good to know',
    honest: [
      'Ollie is an AI and can make mistakes. Check important answers against your lesson or your teacher.',
      'Ollie’s worked answers are study help. They are not an official marking scheme.',
      'BoshPlus asks before it sends your question to the AI.',
      'Ollie is part of the free plan.',
    ],
    cta: 'Join the waitlist to try Ollie',
  },
  schools: {
    pill: 'For schools',
    title: 'BoshPlus for schools and teachers.',
    intro: 'Help a whole class revise for the GCE, a few minutes a day. School plans are being prepared now, and we would love to build them with you.',
    todayTitle: 'Already free for every student',
    today: [
      { icon: 'menu_book', art: '/icons/quest-lesson.webp', tone: 'primary' as Tone, title: 'Syllabus lessons and quizzes', body: 'Short lessons, practice questions and flashcards for each subject.' },
      { icon: 'timer', art: '/icons/tool-study-room.webp', tone: 'teal' as Tone, title: 'Study rooms', body: 'Students join with a room code and focus together on one shared timer.' },
      { icon: 'fact_check', art: '/icons/scan-multiple.webp', tone: 'xp' as Tone, title: 'Readiness check', body: 'A free 10-question check per subject, in the browser, with no account.' },
      { icon: 'calculate', art: '/icons/more-study-tools.webp', tone: 'mint' as Tone, title: 'Free study tools', body: 'Periodic table, unit converter and formula sheets, ready for class.' },
    ],
    plannedTitle: 'What we are building for teachers',
    plannedLabel: 'Planned',
    planned: ['A class code, so your students join your class', 'See which topics your class finds hardest', 'Set revision topics before a test', 'Progress reports for the term'],
    formTitle: 'Tell us about your school',
    formBody: 'Your name, your school and what you would like. We’ll reply by email.',
    topic: 'School enquiry',
  },
  exams: {
    otherTitle: 'Other exams',
    chooseTitle: 'Subjects you can choose',
    chooseBody: '{n} subjects. Ollie, practice questions and practice papers are there for every one of them.',
    lessonsTitle: 'Full lessons today',
    lessonsBody: 'These subjects have complete lessons, each with its own questions and flashcards. For the others, Ollie and the AI-written practice help you.',
    lessonsUnit: '{n} lessons',
    programmesTitle: 'Pick your own programme',
    programmesBody: '{n} programmes from the Ministry of Higher Education’s official list, in {m} fields of study. You choose yours when you set up the app.',
    fieldsTitle: 'Fields of study',
    getsTitle: 'What you get',
    missingTitle: 'Not in the app yet',
    missingLabel: 'Not yet',
    // English names of the app's subjects and fields of study; content/fr.ts translates them.
    subjectNames: {} as Record<string, string>,
    fieldNames: {} as Record<string, string>,
    levels: {
      'o-level': {
        name: 'O Level',
        pill: 'GCE Ordinary Level',
        title: 'Revise for O Level, a few minutes a day.',
        intro: 'Short lessons, practice questions and an AI tutor for the Cameroon GCE Ordinary Level, in English and French. Pick your subjects and BoshPlus shows only O Level.',
        metaTitle: 'O Level revision with BoshPlus',
        metaDescription: 'Cameroon GCE O Level revision: short lessons, AI-written practice and papers, flashcards and an AI tutor, in English and French.',
        gets: [
          { icon: 'menu_book', tone: 'primary' as Tone, title: 'Short syllabus lessons', body: 'A few minutes each, with practice questions and flashcards that come back just before you would forget them.' },
          { icon: 'auto_awesome', tone: 'ai' as Tone, title: 'Practice written for you', body: 'AI-written questions and practice papers for your own subjects, each checked a second time before you see it.' },
          { icon: 'psychology', tone: 'teal' as Tone, title: 'Ollie, your tutor', body: 'Ask in English or French. Type, speak, or photograph a question and Ollie explains it.' },
          { icon: 'timer', tone: 'xp' as Tone, title: 'Streaks and study rooms', body: 'Earn XP, keep a daily streak, and focus with friends on one shared timer.' },
        ],
        missing: ['Full lessons for the other {n} subjects. Ollie and the practice papers cover them.', 'Real O Level past papers to download. The past-paper library has none for O Level yet.'],
        try: { href: '/tools/readiness', label: 'Try the free readiness check' },
      },
      'a-level': {
        name: 'A Level',
        pill: 'GCE Advanced Level',
        title: 'Revise for A Level, Lower and Upper Sixth.',
        intro: 'Lessons, practice questions and an AI tutor for the Cameroon GCE Advanced Level, in English and French. Pick your subjects and BoshPlus shows only A Level.',
        metaTitle: 'A Level revision with BoshPlus',
        metaDescription: 'Cameroon GCE A Level revision for Lower and Upper Sixth: lessons, AI-written practice and papers, flashcards and an AI tutor, in English and French.',
        gets: [
          { icon: 'menu_book', tone: 'primary' as Tone, title: 'Syllabus lessons', body: 'Lessons that follow the syllabus unit by unit, with practice questions and flashcards that come back just before you would forget them.' },
          { icon: 'auto_awesome', tone: 'ai' as Tone, title: 'Practice written for you', body: 'AI-written questions and practice papers for your own subjects, each checked a second time before you see it.' },
          { icon: 'psychology', tone: 'teal' as Tone, title: 'Ollie, your tutor', body: 'Ask in English or French. Type, speak, or photograph a question and Ollie explains it.' },
          { icon: 'timer', tone: 'xp' as Tone, title: 'Streaks and study rooms', body: 'Earn XP, keep a daily streak, and focus with friends on one shared timer.' },
        ],
        missing: ['Full lessons for the other {n} subjects. Ollie and the practice papers cover them.', 'Real A Level past papers to download. The past-paper library has none for A Level yet.'],
        try: { href: '/tools/readiness', label: 'Try the free readiness check' },
      },
      hnd: {
        name: 'HND',
        pill: 'Higher National Diploma',
        title: 'HND revision for your own programme.',
        intro: 'Choose your programme from the Ministry’s official list, then revise with Ollie, practice papers and real HND past papers.',
        metaTitle: 'HND revision with BoshPlus',
        metaDescription: 'Cameroon HND revision for your own programme: an AI tutor that knows it, AI-written practice papers and real HND past papers to read offline.',
        gets: [
          { icon: 'school', tone: 'primary' as Tone, title: 'Your own programme', body: 'Ollie is given your programme’s official outline and, where we have it, how its national paper is set.' },
          { icon: 'history_edu', tone: 'mint' as Tone, title: 'Real HND past papers', body: 'Scans of the national papers from 2020 to 2025 so far, for Software Engineering and the subjects every programme shares. Download one and read it offline.' },
          { icon: 'auto_awesome', tone: 'ai' as Tone, title: 'Practice written for you', body: 'AI-written questions and practice papers for your programme, each checked a second time before you see it.' },
          { icon: 'psychology', tone: 'teal' as Tone, title: 'Ollie, your tutor', body: 'Ask in English or French. Type, speak, or photograph a question and Ollie explains it.' },
          { icon: 'timer', tone: 'xp' as Tone, title: 'Streaks and study rooms', body: 'Earn XP, keep a daily streak, and focus with friends on one shared timer.' },
        ],
        missing: ['Lessons: the app has no HND lesson courses yet. Ollie and the practice papers cover your programme.', 'Past papers for programmes other than Software Engineering.'],
      },
      bts: {
        name: 'BTS',
        pill: 'Brevet de Technicien Supérieur',
        title: 'BTS revision for your own programme.',
        intro: 'Choose your programme from the Ministry’s official list, then revise with Ollie and practice papers written for it, in French or English.',
        metaTitle: 'BTS revision with BoshPlus',
        metaDescription: 'Cameroon BTS revision for your own programme: an AI tutor that knows your programme and AI-written practice papers, in French or English.',
        programmesNote: 'The Ministry’s official programme and field names are in French.',
        gets: [
          { icon: 'school', tone: 'primary' as Tone, title: 'Your own programme', body: 'Ollie is given your programme’s official outline, so its answers follow what you study.' },
          { icon: 'auto_awesome', tone: 'ai' as Tone, title: 'Practice written for you', body: 'AI-written questions and practice papers for your programme, each checked a second time before you see it.' },
          { icon: 'psychology', tone: 'teal' as Tone, title: 'Ollie, your tutor', body: 'Ask in French or English. Type, speak, or photograph a question and Ollie explains it.' },
          { icon: 'timer', tone: 'xp' as Tone, title: 'Streaks and study rooms', body: 'Earn XP, keep a daily streak, and focus with friends on one shared timer.' },
        ],
        missing: ['Lessons: the app has no BTS lesson courses yet. Ollie and the practice papers cover your programme.', 'Real BTS past papers to download. The past-paper library has none for BTS yet.'],
      },
    } as Record<string, ExamWords>,
  },
};

/* ------------------------------------------------------------------ the whole dictionary */

export const en = {
  lang: 'en' as Lang,
  images,
  site,
  nav,
  hero,
  subjects,
  features,
  tutor,
  showcase,
  gamification,
  why,
  stats,
  pricing,
  support,
  testimonials,
  blog,
  faq,
  cta,
  forms,
  footer,
  notFound,
  tools,
  pages,
  ui,
  meta,
  privacy,
  terms,
};

/** Every language's dictionary has exactly this shape (content/fr.ts is checked against it). */
export type Dict = typeof en;


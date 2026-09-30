export type ForumTopic = 'all' | 'cs' | 'math' | 'physics' | 'papers' | 'hnd';

export const forumFilters: { id: ForumTopic; label: string; dot?: string; icon?: string; iconColor?: string }[] = [
  { id: 'all', label: 'All Topics', icon: 'stars' },
  { id: 'cs', label: 'Computer Science', dot: '#06b6d4' },
  { id: 'math', label: 'Mathematics', dot: '#183ce6' },
  { id: 'physics', label: 'Physics', dot: '#5e25e1' },
  { id: 'papers', label: 'GCE Past Papers', icon: 'history_edu', iconColor: '#775a00' },
  { id: 'hnd', label: 'HND Prep', icon: 'school', iconColor: '#5e25e1' },
];

export const forumLive = { count: '348 students', text: ' active in study lounges now' };

export type ForumPost = {
  id: string;
  topics: ForumTopic[];
  initials: string;
  avatarBg: string;
  avatarFg: string;
  author: string;
  level: number;
  ago: string;
  topicLabel: string;
  topicBg: string;
  topicFg: string;
  topicDot: string;
  status: { kind: 'solved' } | { kind: 'open' } | { kind: 'drill'; label: string };
  title: string;
  /** Plain segments; `code` renders as an inline code chip. */
  body: { text: string; code?: boolean }[];
  clampBody?: boolean;
  likes: number;
  replies: number;
  attachment?: { file: string; caption: string };
  aiAnswer?: { quote: string };
  cheatSheet?: { label: string; code: string };
  recommended?: { name: string; rest: string };
};

export const forumPosts: ForumPost[] = [
  {
    id: 'projectile',
    topics: ['physics', 'papers'],
    initials: 'ME',
    avatarBg: '#e8deff',
    avatarFg: '#20005f',
    author: 'Marcella E.',
    level: 19,
    ago: '15m ago',
    topicLabel: 'Physics • Mechanics',
    topicBg: '#e8deff',
    topicFg: '#20005f',
    topicDot: '#5e25e1',
    status: { kind: 'solved' },
    title: 'Can someone explain this physics question on projectile motion?',
    body: [
      {
        text: 'In GCE 2023 Paper 2 Section B, when resolving initial velocity with air resistance neglected, why is vertical acceleration taken as -g throughout?',
      },
    ],
    clampBody: true,
    likes: 24,
    replies: 8,
    attachment: { file: 'GCE_2023_P2_Q4_Fig.png', caption: 'Trajectory curve at launch angle θ = 42°, v₀ = 28 m/s' },
    aiAnswer: {
      quote:
        '“Gravity acts continuously towards Earth’s center regardless of velocity direction. On ascent, it decelerates vertical velocity to 0 at peak height, then accelerates it downwards...”',
    },
  },
  {
    id: 'sql-joins',
    topics: ['cs', 'hnd'],
    initials: 'JB',
    avatarBg: '#cffafe',
    avatarFg: '#164e63',
    author: 'Junior B.',
    level: 17,
    ago: '1h ago',
    topicLabel: 'Computer Science • Databases',
    topicBg: '#ecfeff',
    topicFg: '#155e75',
    topicDot: '#06b6d4',
    status: { kind: 'open' },
    title: 'Best way to remember SQL joins? (Inner vs Left vs Full Outer)',
    body: [
      { text: 'Preparing for next month’s HND Database exam. Does anyone have a reliable Venn diagram mnemonic or code example that sticks?' },
    ],
    likes: 18,
    replies: 12,
    cheatSheet: { label: 'Mnemonic Cheat Sheet', code: 'SELECT * FROM students LEFT JOIN scores...' },
  },
  {
    id: 'liate',
    topics: ['math', 'papers'],
    initials: 'BN',
    avatarBg: '#dee0ff',
    avatarFg: '#000f5d',
    author: 'Blessing N.',
    level: 18,
    ago: '3h ago',
    topicLabel: 'Mathematics • Calculus',
    topicBg: '#dee0ff',
    topicFg: '#000f5d',
    topicDot: '#183ce6',
    status: { kind: 'drill', label: 'GCE 2024 Drill' },
    title: 'Integration by parts tip for Cambridge / Cameroon GCE A-Level',
    body: [
      { text: 'Remember the LIATE rule: Logarithmic, Inverse trig, Algebraic, Trigonometric, Exponential. It prioritizes which function to designate as ' },
      { text: 'u', code: true },
      { text: '!' },
    ],
    likes: 35,
    replies: 14,
    recommended: { name: 'Prof. Mbella', rest: ' and 4 study group leads' },
  },
];

export const forumCta = {
  title: 'Stuck on a tricky past paper question?',
  body: 'Don’t struggle alone! Snap a photo of your exercise notebook and let tutors & peers guide you step-by-step.',
};

export const league = {
  name: 'Silver League',
  week: 'Week 4 · Resets Mon 00:00',
  timeLeft: '1d 14h left',
  scopes: ['Class', 'Regional (Cameroon)', 'Global'],
  activeScope: 'Global',
  promo: { title: 'Promotion Zone Active', text: 'Top 5 advance to Gold League! Maintain pace.', tag: 'TOP 5' },
};

/** `avatar` indexes `images.avatars`. */
export const podium = {
  first: { name: 'Alex', xp: '2,450 XP', school: 'A-Level Prep', pedestal: 'Bilingual HS', avatar: 1 },
  second: { name: 'Sarah', xp: '2,180 XP', school: 'HND Soft.', avatar: 0 },
  third: { name: 'You', xp: '1,980 XP', school: 'Comp Sci', avatar: 2 },
};

export const leagueRows = [
  { rank: 4, name: 'Daniel K.', level: 19, streak: 9, xp: '1,840 XP', avatar: 3, zone: 'advance' as const },
  { rank: 5, name: 'Blessing N.', level: 17, streak: 14, xp: '1,720 XP', avatar: 4, zone: 'advance' as const, dot: true },
  { rank: 6, name: 'Kevin T.', level: 16, streak: 5, xp: '1,590 XP', avatar: 5, zone: 'stay' as const },
  { rank: 7, name: 'Marcella E.', level: 18, streak: 11, xp: '1,480 XP', avatar: 6, zone: 'stay' as const },
  { rank: 8, name: 'Junior B.', level: 15, streak: 3, xp: '1,350 XP', avatar: 7, zone: 'stay' as const },
];

export const leagueYou = { rank: 3, name: 'Emmanuel (You)', level: 18, xp: '1,980 XP', nudge: '⚡ Only 200 XP to pass Sarah (#2)!' };

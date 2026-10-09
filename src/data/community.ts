/** Weekly League sample content. These rankings are examples until real weekly leagues exist; the forum itself is live (src/community). */
export const league = {
  name: 'Silver League',
  week: 'Week 4 · Resets Mon 00:00',
  timeLeft: '1d 14h left',
  scopes: ['Class', 'Regional (Cameroon)', 'Global'],
  activeScope: 'Global',
  promo: { title: 'Promotion Zone Active', text: 'Top 5 advance to Gold League! Maintain pace.', tag: 'TOP 5' },
};

/** `avatar` indexes `images.avatars`. The cohort label comes from the student's academic path. */
export const podium = {
  first: { name: 'Alex', xp: '2,450 XP', avatar: 1 },
  second: { name: 'Sarah', xp: '2,180 XP', avatar: 0 },
  third: { name: 'You', xp: '1,980 XP', avatar: 2 },
};

export const leagueRows = [
  { rank: 4, name: 'Daniel K.', level: 19, streak: 9, xp: '1,840 XP', avatar: 3, zone: 'advance' as const },
  { rank: 5, name: 'Blessing N.', level: 17, streak: 14, xp: '1,720 XP', avatar: 4, zone: 'advance' as const, dot: true },
  { rank: 6, name: 'Kevin T.', level: 16, streak: 5, xp: '1,590 XP', avatar: 5, zone: 'stay' as const },
  { rank: 7, name: 'Marcella E.', level: 18, streak: 11, xp: '1,480 XP', avatar: 6, zone: 'stay' as const },
  { rank: 8, name: 'Junior B.', level: 15, streak: 3, xp: '1,350 XP', avatar: 7, zone: 'stay' as const },
];

export const leagueYou = { rank: 3, name: 'Emmanuel (You)', level: 18, xp: '1,980 XP', nudge: '⚡ Only 200 XP to pass Sarah (#2)!' };

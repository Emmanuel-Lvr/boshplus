import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { CommunityTab } from '@/components/community/CommunitySwitch';
import { ForumView } from '@/components/community/ForumView';
import { LeagueView } from '@/components/community/LeagueView';

/** Community tab: Student Forum and Weekly League share one tab, with the same switcher pinned in the same place on both. */
export default function CommunityScreen() {
  // `?view=league` opens on the league (from a league result in the inbox).
  const { view: start } = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<CommunityTab>(start === 'league' ? 'league' : 'forum');
  return view === 'forum' ? <ForumView onSwitch={setView} /> : <LeagueView onSwitch={setView} />;
}

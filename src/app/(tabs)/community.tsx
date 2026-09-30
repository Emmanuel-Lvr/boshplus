import { useState } from 'react';

import { ForumView } from '@/components/community/ForumView';
import { LeagueView } from '@/components/community/LeagueView';

/** Community tab: Student Forum and Weekly League share one tab, each keeping its Stitch layout. */
export default function CommunityScreen() {
  const [view, setView] = useState<'league' | 'forum'>('forum');
  return view === 'forum' ? <ForumView onSwitch={setView} /> : <LeagueView onSwitch={setView} />;
}

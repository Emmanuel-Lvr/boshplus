import { useState } from 'react';

import type { CommunityTab } from '@/components/community/CommunitySwitch';
import { ForumView } from '@/components/community/ForumView';
import { LeagueView } from '@/components/community/LeagueView';

/** Community tab: Student Forum and Weekly League share one tab, with the same switcher pinned in the same place on both. */
export default function CommunityScreen() {
  const [view, setView] = useState<CommunityTab>('forum');
  return view === 'forum' ? <ForumView onSwitch={setView} /> : <LeagueView onSwitch={setView} />;
}

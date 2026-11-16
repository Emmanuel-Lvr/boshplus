import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Seg } from '@/components/kit';
import { useT } from '@/i18n';

export type CommunityTab = 'league' | 'forum';

/** The Student Forum / Weekly League switcher (boards "Forum" and "League"). One component, so it looks the same on both tabs. */
export function CommunitySwitch({ active, onChange }: { active: CommunityTab; onChange: (v: CommunityTab) => void }) {
  const t = useT();
  return (
    <Seg
      accessibilityLabel={t('fo.title')}
      value={active}
      onChange={onChange}
      items={[
        { key: 'forum', label: t('community.forum'), icon: 'forum' },
        { key: 'league', label: t('community.league'), icon: 'trophy' },
      ]}
    />
  );
}

/** The top of both tabs: the switcher first, in the same place, then anything the tab adds below it (the forum's search and topics). */
export function CommunityBar({ active, onChange, children }: { active: CommunityTab; onChange: (v: CommunityTab) => void; children?: ReactNode }) {
  return (
    <View style={{ gap: 14 }}>
      <CommunitySwitch active={active} onChange={onChange} />
      {children}
    </View>
  );
}

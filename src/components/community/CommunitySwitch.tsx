import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { T, kp } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';

export type CommunityTab = 'league' | 'forum';

/** The Student Forum / Weekly League switcher (boards "Forum" and "League"). One component, so it looks the same on both tabs. */
export function CommunitySwitch({ active, onChange }: { active: CommunityTab; onChange: (v: CommunityTab) => void }) {
  const t = useT();
  const p = kp();
  const tabs: { key: CommunityTab; label: string; art: ArtName }[] = [
    { key: 'forum', label: t('community.forum'), art: 'alert-reply' },
    { key: 'league', label: t('community.league'), art: 'alert-league' },
  ];
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('fo.title')} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999, backgroundColor: p.halo }}>
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={tab.label}
            onPress={() => {
              if (!on) {
                haptic.select();
                onChange(tab.key);
              }
            }}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 999, backgroundColor: on ? p.card : 'transparent', boxShadow: on ? '0 3px 0 0 #c3c7ff' : undefined }}
          >
            <ArtIcon name={tab.art} size={28} />
            <T w="900" size={15} color={on ? p.text : p.sub}>
              {tab.label}
            </T>
          </Pressable>
        );
      })}
    </View>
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

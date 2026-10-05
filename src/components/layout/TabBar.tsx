// Expo Router 57 bundles its own react-navigation layer; this is a type-only import.
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPillNavigation, NAV_HEIGHT, navBottomOffset, type PillNavItem } from './AnimatedPillNavigation';

/** The five destinations, in display order: route name, label, and an outline / filled Ionicons pair. */
const TABS: (PillNavItem & { route: string })[] = [
  { key: 'home', route: 'index', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'learn', route: 'learn', label: 'Learn', icon: 'book-outline', activeIcon: 'book' },
  { key: 'practice', route: 'practice', label: 'Practice', icon: 'locate-outline', activeIcon: 'locate' },
  { key: 'papers', route: 'past-questions', label: 'Past Papers', icon: 'document-text-outline', activeIcon: 'document-text' },
  { key: 'profile', route: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

/** Adapts the router's tab state to the reusable floating pill navigation. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  // The app canvas colour (`surface`), fading in from nothing so content dissolves behind the pill.
  const fade = scheme === 'dark' ? '20,20,34' : '252,248,255';
  // Community has no tab: Profile stays selected there, since that is where it is opened from.
  const current = state.routes[state.index]?.name;
  const selected = current === 'community' ? 'profile' : current;
  const currentIndex = Math.max(0, TABS.findIndex((t) => t.route === selected));

  const onItemSelected = (index: number) => {
    const route = state.routes.find((r) => r.name === TABS[index].route);
    // Tapping the screen you are on does nothing; tapping Profile from Community (highlighted, but a different screen) goes there.
    if (!route || route.key === state.routes[state.index]?.key) return;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!event.defaultPrevented) navigation.navigate(route.name);
  };

  return (
    // Absolutely positioned, so it takes no layout space: screens run full height underneath the glass.
    // Transparent and touch-through: only the pill itself takes touches.
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: NAV_HEIGHT + navBottomOffset(insets.bottom), paddingBottom: navBottomOffset(insets.bottom) }}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[`rgba(${fade},0)`, `rgba(${fade},0.82)`, `rgba(${fade},0.97)`]}
        locations={[0, 0.5, 1]}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: -28 }}
      />
      <AnimatedPillNavigation items={TABS} currentIndex={currentIndex} onItemSelected={onItemSelected} />
    </View>
  );
}

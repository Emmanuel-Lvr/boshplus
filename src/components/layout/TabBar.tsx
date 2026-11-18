import type { BottomTabBarProps } from 'expo-router/tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNativeGlass } from '@/components/ui/glass';
import { useT } from '@/i18n';
import { AnimatedPillNavigation, NAV_HEIGHT, navBottomOffset, type PillNavItem } from './AnimatedPillNavigation';

/**
 * The five destinations, in display order: route name, label, and the illustrated tab icon (a soft grey copy while idle,
 * full colour when selected; assets/images/ui). The Material Symbol stays as the fallback.
 */
const TABS: (PillNavItem & { route: string })[] = [
  { key: 'home', route: 'index', label: 'Home', icon: 'home', art: { on: require('../../../assets/images/ui/tab-home.webp'), idle: require('../../../assets/images/ui/tab-home-idle.webp') } },
  { key: 'learn', route: 'learn', label: 'Learn', icon: 'school', art: { on: require('../../../assets/images/ui/tab-learn.webp'), idle: require('../../../assets/images/ui/tab-learn-idle.webp') } },
  { key: 'practice', route: 'practice', label: 'Practice', icon: 'quiz', art: { on: require('../../../assets/images/ui/tab-practice.webp'), idle: require('../../../assets/images/ui/tab-practice-idle.webp') } },
  { key: 'papers', route: 'past-questions', label: 'Papers', icon: 'description', art: { on: require('../../../assets/images/ui/tab-papers.webp'), idle: require('../../../assets/images/ui/tab-papers-idle.webp') } },
  { key: 'profile', route: 'profile', label: 'Profile', icon: 'person', art: { on: require('../../../assets/images/ui/tab-profile.webp'), idle: require('../../../assets/images/ui/tab-profile-idle.webp') } },
];

/** Adapts the router's tab state to the reusable floating pill navigation. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const nativeGlass = useNativeGlass();
  // The app canvas colour (`surface`), fading in from nothing so content dissolves behind the pill.
  const fade = scheme === 'dark' ? '18,18,31' : '252,248,255';
  const items = TABS.map((tab) => ({ ...tab, label: t(`tab.${tab.key}` as 'tab.home') }));
  // Community has no tab: Profile stays selected there, since that is where it is opened from. HND past papers keep Papers selected.
  const current = state.routes[state.index]?.name;
  const selected = current === 'community' ? 'profile' : current === 'hnd-papers' || current === 'hnd-paper' || current === 'paper-library' ? 'past-questions' : current;
  const currentIndex = Math.max(0, TABS.findIndex((t) => t.route === selected));

  const onItemSelected = (index: number) => {
    const route = state.routes.find((r) => r.name === TABS[index].route);
    // Tapping the screen you are on does nothing; tapping Profile from Community (highlighted, but a different screen) goes there.
    if (!route || route.key === state.routes[state.index]?.key) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!event.defaultPrevented) navigateToTab(route.key);
  };

  return (
    // Absolutely positioned, so it takes no layout space: screens run full height underneath the glass.
    // Transparent and touch-through: only the pill itself takes touches.
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: NAV_HEIGHT + navBottomOffset(insets.bottom), paddingBottom: navBottomOffset(insets.bottom) }}
    >
      {/* A canvas-coloured fade so content dissolves behind a blur or translucent pill. Real Liquid Glass refracts the content itself, so there it would only hide what the glass is meant to show. */}
      {nativeGlass ? null : (
        <LinearGradient
          pointerEvents="none"
          colors={[`rgba(${fade},0)`, `rgba(${fade},0.85)`, `rgba(${fade},0.97)`, `rgba(${fade},1)`]}
          locations={[0, 0.3, 0.6, 1]}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0 }}
        />
      )}
      <AnimatedPillNavigation items={items} currentIndex={currentIndex} onItemSelected={onItemSelected} />
    </View>
  );
}

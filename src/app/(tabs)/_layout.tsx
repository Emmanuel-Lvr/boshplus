import { Tabs } from 'expo-router';

import { TabBar } from '@/components/layout/TabBar';
import { useQuestionPrefetch } from '@/questions/prefetch';
import { useAcademicStore } from '@/store/academic';

export default function TabsLayout() {
  // Keyed on the academic epoch: when the student changes path, every tab screen remounts, so no
  // local state (a picked unit, a filter chip, a search) from the old path survives.
  const epoch = useAcademicStore((s) => s.epoch);
  // The next quiz's questions are written ahead of time, so it starts at once.
  useQuestionPrefetch();
  return (
    <Tabs key={epoch} tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, tabBarStyle: { position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'box-none' } }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="learn" options={{ title: 'Learn' }} />
      <Tabs.Screen name="practice" options={{ title: 'Practice' }} />
      <Tabs.Screen name="past-questions" options={{ title: 'Papers' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      {/* Community is reached from Profile, so it has no tab of its own. */}
      <Tabs.Screen name="community" options={{ href: null }} />
    </Tabs>
  );
}

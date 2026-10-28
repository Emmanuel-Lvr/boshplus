import { Tabs } from 'expo-router';

import { TabBar } from '@/components/layout/TabBar';
import { usePremiumRefresh } from '@/premium/refresh';
import { useQuestionPrefetch } from '@/questions/prefetch';
import { useAcademicStore } from '@/store/academic';

export default function TabsLayout() {
  // Keyed on the academic epoch: when the student changes path, every tab screen remounts, so no
  // local state (a picked unit, a filter chip, a search) from the old path survives.
  const epoch = useAcademicStore((s) => s.epoch);
  // The next quiz's questions are written ahead of time, so it starts at once.
  useQuestionPrefetch();
  // Whether the student has Premium comes from the server; keep the phone's copy of the answer fresh.
  usePremiumRefresh();
  return (
    // Back (Android, or a screen's own back arrow) returns to the tab the student came from: Community back to Profile, an HND
    // paper back to the HND list and then to Papers. The default would jump straight to Home from any of them.
    <Tabs key={epoch} backBehavior="history" tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, tabBarStyle: { position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'box-none' } }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="learn" options={{ title: 'Learn' }} />
      <Tabs.Screen name="practice" options={{ title: 'Practice' }} />
      <Tabs.Screen name="past-questions" options={{ title: 'Papers' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      {/* Screens without a button of their own: TabBar only draws the five above. Not hidden with href set to null: since SDK 58 that hides the
          route itself, and the navigator sends anyone who opens it back to Home. Community is opened from Profile; the HND
          papers and the past-paper PDF library from Papers, which stays selected there. */}
      <Tabs.Screen name="community" />
      <Tabs.Screen name="hnd-papers" />
      <Tabs.Screen name="hnd-paper" />
      <Tabs.Screen name="paper-library" />
    </Tabs>
  );
}

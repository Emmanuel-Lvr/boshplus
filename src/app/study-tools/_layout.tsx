import { Stack } from 'expo-router';
import { View } from 'react-native';

import { LabToastHost } from '@/components/studytools/lab';
import { soft } from '@/components/kit/soft';

/**
 * The Study Tools: one stack inside the app's own, so Back from any tool returns to the toolbox and then to Profile. The Lab's
 * toasts ("Element found", "Quest done") live out here so they show over whichever tool is open.
 */
export default function StudyToolsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: soft().page } }} />
      <LabToastHost />
    </View>
  );
}

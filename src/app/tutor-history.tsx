import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatList } from '@/components/tutor/ChatList';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { stopSpeaking } from '@/lib/speech';
import { useAcademicProfile } from '@/store/academic';
import { useTutorStore, type Chat } from '@/store/tutor';
import { colors } from '@/theme';

const NO_CHATS: Chat[] = [];

/** All the student's chats with Ollie on their current level: search, filter by subject, open, rename, delete. */
export default function TutorHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const path = useAcademicProfile().path;
  const chats = useTutorStore((s) => s.chats[path]) ?? NO_CHATS;
  const activeId = useTutorStore((s) => s.activeChat[path]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/tutor'));
  const open = (id: string) => {
    stopSpeaking();
    useTutorStore.getState().openChat(path, id);
    back();
  };
  const startNew = () => {
    useTutorStore.getState().newChat(path);
    back();
  };
  return (
    <View className="flex-1 gap-3 bg-surface px-4" style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom }}>
      <View className="flex-row items-center gap-2">
        <Pressable accessibilityRole="button" accessibilityLabel="Back to the chat" onPress={back} className="h-11 w-11 items-center justify-center rounded-2xl bg-surface-container">
          <Icon name="arrow_back_ios_new" size={20} color={colors['on-surface']} />
        </Pressable>
        <Text variant="headline-md" className="flex-1 text-on-surface" accessibilityRole="header">
          Your chats
        </Text>
        <TactileButton label="New" leadingIcon="add" size="sm" onPress={startNew} />
      </View>
      <ChatList
        chats={chats}
        activeId={activeId}
        onOpen={open}
        onNew={startNew}
        onRename={(id, title) => useTutorStore.getState().renameChat(path, id, title)}
        onDelete={(id) => useTutorStore.getState().deleteChat(path, id)}
      />
    </View>
  );
}

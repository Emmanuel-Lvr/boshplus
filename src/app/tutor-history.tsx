import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Hdr } from '@/components/kit';
import { ChatList } from '@/components/tutor/ChatList';
import { quiet } from '@/components/tutor/quiet';
import { TutorButton } from '@/components/tutor/TutorButtons';
import { useT } from '@/i18n';
import { stopSpeaking } from '@/lib/speech';
import { useAcademicProfile } from '@/store/academic';
import { useTutorStore, type Chat } from '@/store/tutor';

const NO_CHATS: Chat[] = [];

/** All the student's chats with Ollie on their current level: search, filter by subject, open, rename, delete. */
export default function TutorHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useT();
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
    <View style={{ flex: 1, backgroundColor: quiet().page, paddingBottom: insets.bottom }}>
      <Hdr
        title={t('tutor.history')}
        onBack={back}
        backLabel={t('tc.ls.back')}
        right={
          chats.length > 0 ? (
            <View style={{ marginRight: 10 }}>
              <TutorButton main small icon="edit_square" label={t('tc.ls.new')} accessibilityLabel={t('tutor.newChat')} onPress={startNew} />
            </View>
          ) : undefined
        }
      />
      <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 4 }}>
        <ChatList
          chats={chats}
          activeId={activeId}
          onOpen={open}
          onNew={startNew}
          onRename={(id, title) => useTutorStore.getState().renameChat(path, id, title)}
          onDelete={(id) => useTutorStore.getState().deleteChat(path, id)}
        />
      </View>
    </View>
  );
}

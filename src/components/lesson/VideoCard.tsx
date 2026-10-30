import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { allowsLoad, APP_ORIGIN, playerPage, thumbnailUrl, watchUrl, type LessonVideo } from '@/content/videos';
import { useT } from '@/i18n';
import { colors, shadowSm } from '@/theme';

/** A lesson video: a thumbnail with a play button that turns into the player inside the card when tapped. Needs internet. */
export function VideoCard({ video }: { video: LessonVideo }) {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <View className="gap-2 overflow-hidden rounded-2xl bg-surface-container-lowest" style={{ boxShadow: shadowSm }}>
      <View style={{ aspectRatio: 16 / 9, backgroundColor: '#000' }}>
        {playing && !failed ? (
          <WebView
            // YouTube refuses to play (error 153) in a page with no address of its own, so the player is put in a tiny page that has one.
            source={{ html: playerPage(video.id), baseUrl: APP_ORIGIN }}
            originWhitelist={['https://*', 'about:*']}
            allowsInlineMediaPlayback
            allowsFullscreenVideo
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            // Only the player itself may load: a tap on a link inside it must not take the student somewhere else in this card.
            onShouldStartLoadWithRequest={allowsLoad}
            onError={() => setFailed(true)}
            onHttpError={() => setFailed(true)}
            style={{ flex: 1, backgroundColor: '#000' }}
          />
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('video.play')}: ${video.title}`} onPress={() => { setFailed(false); setPlaying(true); }} style={{ flex: 1 }}>
            <Image source={{ uri: thumbnailUrl(video.id) }} contentFit="cover" style={{ flex: 1 }} accessibilityIgnoresInvertColors />
            <View className="absolute inset-0 items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.25)' }}>
              <View className="h-16 w-16 items-center justify-center rounded-full bg-primary">
                <Icon name="play_arrow" size={38} color={colors['on-primary']} />
              </View>
            </View>
          </Pressable>
        )}
      </View>
      <View className="flex-row items-center gap-2 px-3 pb-3">
        <Icon name="smart_display" size={20} color={colors.primary} />
        <Text variant="label-lg" weight="800" numberOfLines={2} className="flex-1">
          {video.title}
        </Text>
        {failed ? (
          <Pressable accessibilityRole="button" onPress={() => void Linking.openURL(watchUrl(video.id))}>
            <Text variant="label-md" weight="800" className="text-primary">
              {t('video.openYoutube')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {failed ? (
        <Text variant="label-sm" className="px-3 pb-3 text-on-surface-variant">
          {t('video.failed')}
        </Text>
      ) : null}
    </View>
  );
}

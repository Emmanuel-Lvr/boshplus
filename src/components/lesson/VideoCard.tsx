import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { KCard, KPill, LinkBtn, Row, T, kp } from '@/components/kit';
import { Pulse } from '@/components/kit/motion';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { allowsLoad, APP_ORIGIN, playerPage, thumbnailUrl, watchUrl, type LessonVideo } from '@/content/videos';
import { useT } from '@/i18n';

/** A lesson video: a thumbnail with a play button that turns into the player inside the card when tapped. Needs internet. */
export function VideoCard({ video }: { video: LessonVideo }) {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const p = kp();
  return (
    <KCard p0 flat style={{ backgroundColor: '#14142B', borderColor: '#14142B', borderWidth: 1.5 }}>
      <View style={{ aspectRatio: 16 / 9, backgroundColor: '#14142B' }}>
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
            <Image source={{ uri: thumbnailUrl(video.id) }} contentFit="cover" style={{ flex: 1, opacity: 0.55 }} accessibilityIgnoresInvertColors />
            <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View>
                <Pulse size={72} color="rgba(255,201,60,0.4)" spread={14} style={{ position: 'absolute' }} />
                <ArtIcon name="ui-play" size={72} />
              </View>
            </View>
            <View style={{ position: 'absolute', left: 12, bottom: 12 }}>
              <KPill bg="#14142B" fg="#ffffff" icon="play_arrow" label={t('video.watch')} upper />
            </View>
          </Pressable>
        )}
      </View>
      <Row gap={8} style={{ padding: 12, backgroundColor: p.card }}>
        <T w="800" numberOfLines={2} style={{ flex: 1 }}>
          {video.title}
        </T>
        {failed ? <LinkBtn label={t('video.openYoutube')} onPress={() => void Linking.openURL(watchUrl(video.id))} /> : null}
      </Row>
      {failed ? (
        <T k="sm" color={p.sub} style={{ padding: 12, paddingTop: 0, backgroundColor: p.card }}>
          {t('video.failed')}
        </T>
      ) : null}
    </KCard>
  );
}

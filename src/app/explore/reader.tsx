import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { Empty, openLink } from '@/components/edu/parts';
import { Btn, Hdr, IconBtn, T, kp } from '@/components/kit';
import { readerAllows } from '@/edu/links';

/**
 * Reads a free book inside the app. The page comes straight from the library that offers it (Project Gutenberg or the
 * Internet Archive); nothing is copied or stored by BoshPlus. The reader refuses to leave those libraries' own websites:
 * any other link opens in the phone's browser instead.
 */
export default function ReaderScreen() {
  const router = useRouter();
  const p = kp();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ url?: string; title?: string; source?: string }>();
  const url = typeof params.url === 'string' ? params.url : '';
  const title = typeof params.title === 'string' && params.title ? params.title : 'Book';
  const source = typeof params.source === 'string' && params.source ? params.source : 'the library';
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const allowed = readerAllows(url);

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <Hdr inset={false} title={title} onBack={back} right={allowed ? <IconBtn icon="open_in_new" label="Open this book in the browser" onPress={() => openLink(url)} /> : undefined} />
      {!allowed ? (
        <View style={{ padding: 16 }}>
          <Empty icon="block" title="This book cannot be opened here" body="The reader only opens free books from Project Gutenberg and the Internet Archive." />
        </View>
      ) : failed ? (
        <View style={{ padding: 16 }}>
          <Empty icon="cloud_off" title="The book did not load" body="Check your connection, then try again.">
            <Btn sm tone="soft" icon="refresh" label="Try again" onPress={() => setFailed(false)} />
          </Empty>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <WebView
            source={{ uri: url }}
            originWhitelist={['https://*']}
            onShouldStartLoadWithRequest={(request) => {
              if (readerAllows(request.url) || request.url === 'about:blank') return true;
              // A link out of the library (or an embedded frame from elsewhere): never shown inside the app.
              if (request.isTopFrame !== false && request.navigationType === 'click') openLink(request.url);
              return false;
            }}
            onLoadEnd={() => setLoading(false)}
            onError={() => setFailed(true)}
            onHttpError={(event) => (event.nativeEvent.statusCode >= 500 ? setFailed(true) : undefined)}
            setSupportMultipleWindows={false}
            javaScriptCanOpenWindowsAutomatically={false}
            allowFileAccess={false}
            sharedCookiesEnabled={false}
            incognito
            accessibilityLabel={`${title}, from ${source}`}
            style={{ flex: 1, backgroundColor: p.bg }}
          />
          {loading ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 24, left: 0, right: 0, alignItems: 'center' }}>
              <ActivityIndicator color={p.primary} accessibilityLabel="Loading the book" />
            </View>
          ) : null}
        </View>
      )}
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10), borderTopWidth: 1.5, borderTopColor: p.line, backgroundColor: p.card }}>
        <T k="sm" size={12} lh={16} center color={p.mute}>
          Shown from {source}. BoshPlus does not host or change this book.
        </T>
      </View>
    </View>
  );
}

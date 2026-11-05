import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

import { latexHtml } from './latexHtml';

/** Text with LaTeX maths, drawn by KaTeX in a small web view that grows to fit. */
export function LatexView({ text, color, size = 16, label, markdown, accent, soft }: { text: string; color: string; size?: number; label: string; markdown?: boolean; accent?: string; soft?: string }) {
  const [height, setHeight] = useState(size * 1.6);
  const html = useMemo(() => latexHtml(text, { color, size, markdown, accent, soft, post: 'window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(String(Math.ceil(h)));' }), [text, color, size, markdown, accent, soft]);
  return (
    <View accessible accessibilityLabel={label} style={{ height }}>
      <WebView
        source={{ html }}
        originWhitelist={['*']}
        scrollEnabled={false}
        style={{ backgroundColor: 'transparent' }}
        onMessage={(e) => {
          const h = Number(e.nativeEvent.data);
          if (Number.isFinite(h) && h > 0) setHeight(Math.min(h + 4, 2000));
        }}
        // Links in a question (rare) open nothing inside the app.
        onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith('data:') || r.navigationType !== 'click'}
      />
    </View>
  );
}

import { Image } from 'expo-image';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { T } from '@/components/kit';
import { benchHtml, commandScript, parseBenchMessage, type BenchCommand, type BenchState } from '@/lab3d/bench';
import { findInstrument } from '@/lab3d/instruments';

export interface Lab3DHandle {
  send: (cmd: BenchCommand) => void;
}

interface Props {
  /** The instrument on the bench. Changing it swaps the model without reloading the page. */
  instrument: string;
  style?: StyleProp<ViewStyle>;
  /** Part labels on the model (on by default). */
  labels?: boolean;
  /** Room kept free at the bottom of the view (for a reading or a sheet laid over it). */
  bottomInset?: number;
  onState?: (s: BenchState) => void;
  onReady?: () => void;
  onError?: (message: string) => void;
  accessibilityLabel?: string;
}

/* The page's address: a made-up https origin so the page may set its own #hash. It loads nothing from the network. */
const BASE_URL = 'https://lab3d.boshplus.app/';

/**
 * A real 3D instrument (Three.js, bundled with the app so it works offline) in a web view. Drag to turn it, pinch to zoom.
 * Until the first frame is drawn the instrument's picture shows; if the phone cannot draw 3D the picture stays with a note.
 */
export const Lab3DView = forwardRef<Lab3DHandle, Props>(function Lab3DView({ instrument, style, labels = true, bottomInset, onState, onReady, onError, accessibilityLabel }, ref) {
  // WebView's own type defaults its extra props to `undefined`, which leaves no props at all when a ref is given.
  const web = useRef<WebView<object>>(null);
  // The page is built once, with the first instrument; later changes are sent as commands.
  const [first] = useState(instrument);
  const html = useMemo(() => benchHtml(first), [first]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const shown = useRef(first);
  const info = findInstrument(instrument);

  const send = useCallback((cmd: BenchCommand) => web.current?.injectJavaScript(commandScript(cmd)), []);
  useImperativeHandle(ref, () => ({ send }), [send]);

  // Keep the page in step with the props once it is up.
  useEffect(() => {
    if (!ready) return;
    send({ type: 'labels', on: labels });
    if (bottomInset !== undefined) send({ type: 'inset', bottom: bottomInset });
  }, [bottomInset, labels, ready, send]);
  useEffect(() => {
    if (!ready || shown.current === instrument) return;
    shown.current = instrument;
    send({ type: 'open', key: instrument });
  }, [instrument, ready, send]);

  const onMessage = (e: WebViewMessageEvent) => {
    const m = parseBenchMessage(e.nativeEvent.data);
    if (!m) return;
    if (m.type === 'ready') {
      setReady(true);
      onReady?.();
    } else if (m.type === 'error') {
      setFailed(m.message);
      onError?.(m.message);
    } else onState?.(m);
  };

  return (
    <View style={[{ overflow: 'hidden', backgroundColor: '#E9EDF3' }, style]} accessible={!ready || !!failed} accessibilityRole="image" accessibilityLabel={accessibilityLabel ?? `3D model: ${info?.title ?? instrument}. Drag to turn it, pinch to zoom.`}>
      {failed ? null : (
        <WebView
          ref={web}
          source={{ html, baseUrl: BASE_URL }}
          originWhitelist={['*']}
          style={{ flex: 1, backgroundColor: 'transparent', opacity: ready ? 1 : 0 }}
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          setSupportMultipleWindows={false}
          allowsLinkPreview={false}
          textInteractionEnabled={false}
          onMessage={onMessage}
          onError={() => setFailed('The 3D bench could not load.')}
          onContentProcessDidTerminate={() => web.current?.reload()}
          // Nothing leaves the page: only the page itself (and its own #hash) may load.
          onShouldStartLoadWithRequest={(r) => r.url.startsWith(BASE_URL) || r.url.startsWith('about:') || r.url.startsWith('data:')}
        />
      )}
      {!ready || failed ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E9EDF3' }}>
          {info ? <Image source={info.thumb} contentFit="contain" style={{ width: '78%', height: '78%' }} accessibilityIgnoresInvertColors /> : null}
          <View style={{ position: 'absolute', bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.86)' }}>
            {failed ? null : <ActivityIndicator size="small" color="#5A4BD1" />}
            <T k="sm" w="800" color="#2B2F3A">
              {failed ? 'This phone cannot show 3D here, so this is a picture of the model.' : 'Setting up the bench…'}
            </T>
          </View>
        </View>
      ) : null}
    </View>
  );
});

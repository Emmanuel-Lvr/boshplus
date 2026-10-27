import Constants, { ExecutionEnvironment } from 'expo-constants';
import { forwardRef, useImperativeHandle, useRef, type ComponentType } from 'react';
import { NativeModules, Platform, TurboModuleRegistry, View } from 'react-native';
import { WebView } from 'react-native-webview';

/**
 * Shows a PDF that is on the phone.
 *
 * The real reader is react-native-pdf (native code: it is in a development or store build made after it was added, NOT in
 * Expo Go). Where it is missing:
 *   - iOS: the system's own PDF view inside a WebView (react-native-webview is in Expo Go). Scrolling and zoom work; page
 *     numbers and "carry on where you stopped" do not.
 *   - Android: Android's WebView cannot show PDFs, so `available()` says so and the screen explains it.
 */

export interface PdfReaderHandle {
  goTo(page: number): void;
}

interface Props {
  uri: string;
  /** The folder the file is in (iOS WebView needs read access to it). */
  folderUri: string;
  initialPage: number;
  onPage?: (page: number, pageCount: number) => void;
  onLoaded?: (pageCount: number) => void;
  onError?: (message: string) => void;
}

let cached: ComponentType<any> | null | undefined;

/** react-native-pdf, when this build has its native code; null in Expo Go or in a build made before it was added. */
function nativePdf(): ComponentType<any> | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return cached;
  // react-native-pdf reads files through react-native-blob-util; without that native module the build predates the reader.
  const blobUtil = (TurboModuleRegistry.get as (name: string) => unknown)('ReactNativeBlobUtil') ?? NativeModules.ReactNativeBlobUtil;
  if (!blobUtil) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- only loaded where its native code exists
    cached = (require('react-native-pdf') as { default: ComponentType<any> }).default;
  } catch {
    cached = null;
  }
  return cached;
}

/** Which reader this build can offer: the full one, the basic iOS one, or none. */
export function readerKind(): 'native' | 'basic' | 'none' {
  if (nativePdf()) return 'native';
  return Platform.OS === 'ios' ? 'basic' : 'none';
}

export const PdfReader = forwardRef<PdfReaderHandle, Props>(function PdfReader({ uri, folderUri, initialPage, onPage, onLoaded, onError }, ref) {
  const pdf = useRef<{ setPage?: (n: number) => void } | null>(null);
  useImperativeHandle(ref, () => ({ goTo: (page) => pdf.current?.setPage?.(page) }), []);
  const Pdf = nativePdf();

  if (Pdf) {
    return (
      <Pdf
        ref={pdf}
        source={{ uri, cache: false }}
        page={Math.max(1, initialPage)}
        trustAllCerts={false}
        enableAntialiasing
        enableDoubleTapZoom
        fitPolicy={0}
        spacing={8}
        onLoadComplete={(pages: number) => onLoaded?.(pages)}
        onPageChanged={(page: number, pages: number) => onPage?.(page, pages)}
        onError={(e: unknown) => onError?.(String((e as { message?: string })?.message ?? e))}
        style={{ flex: 1, backgroundColor: '#ecebf5' }}
      />
    );
  }
  if (Platform.OS === 'ios') {
    return (
      <WebView
        source={{ uri }}
        originWhitelist={['file://*']}
        allowingReadAccessToURL={folderUri}
        allowFileAccess
        javaScriptEnabled={false}
        onError={() => onError?.('This PDF could not be shown.')}
        style={{ flex: 1, backgroundColor: '#ecebf5' }}
      />
    );
  }
  return <View style={{ flex: 1 }} />;
});

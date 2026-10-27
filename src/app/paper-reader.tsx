import * as Sharing from 'expo-sharing';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { HndHeader, StateCard } from '@/components/hnd/HndUi';
import { PdfReader, readerKind, type PdfReaderHandle } from '@/components/library/PdfReader';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { paperLine } from '@/library/api';
import type { LocalPaper } from '@/library/db';
import { libraryManager } from '@/library/runtime';
import { canRead } from '@/library/state';
import { usePremium } from '@/premium/store';
import { useAcademicProfile } from '@/store/academic';
import { colors, FONT_SCALE_CAP } from '@/theme';

/**
 * Reads a downloaded past paper, with no connection. Opens at the page the student stopped on, and remembers the page.
 * Only papers of the student's own path open (another path's id is "not found"). A Premium paper opens only while the
 * student has Premium; a free one can also be sent to another app (to print it, for example).
 */
export default function PaperReaderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const path = useAcademicProfile().path;
  const premium = usePremium();
  const [paper, setPaper] = useState<LocalPaper | null | undefined>(undefined);
  const [fileUri, setFileUri] = useState<{ uri: string; folder: string } | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState<number | null>(null);
  const [jump, setJump] = useState('');
  const [error, setError] = useState<string | null>(null);
  const reader = useRef<PdfReaderHandle>(null);
  const kind = readerKind();

  useEffect(() => {
    let live = true;
    libraryManager()
      .then(async (m) => {
        const found = id ? await m.local(path, id) : null;
        if (!live) return;
        if (!found || !m.fileExists(found.fileName)) {
          setPaper(null);
          return;
        }
        const uri = m.uri(found.fileName);
        setFileUri({ uri, folder: uri.slice(0, uri.lastIndexOf('/') + 1) });
        setPaper(found);
        setPage(found.lastPage ?? 1);
        setPages(found.pageCount);
        void m.opened(found.paper.id);
      })
      .catch(() => live && setPaper(null));
    return () => {
      live = false;
    };
  }, [id, path]);

  // The page is saved a moment after the student stops turning pages.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onPage = (p: number, total: number) => {
    setPage(p);
    setPages(total);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      if (paper) void libraryManager().then((m) => m.savePage(paper.paper.id, p, total));
    }, 800);
  };
  useEffect(() => () => void (saveTimer.current && clearTimeout(saveTimer.current)), []);

  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));
  const title = paper?.paper.title ?? 'Past paper';

  const goTo = () => {
    const n = Number.parseInt(jump, 10);
    if (!Number.isInteger(n) || n < 1 || (pages && n > pages)) {
      Alert.alert('Go to page', pages ? `Choose a page from 1 to ${pages}.` : 'Choose a page number.');
      return;
    }
    reader.current?.goTo(n);
    setJump('');
  };

  const share = async () => {
    if (!fileUri || !paper || paper.paper.access !== 'free') return;
    if (!(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(fileUri.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: paper.paper.title });
  };

  const body = () => {
    if (paper === undefined) return null;
    if (paper === null || !fileUri) {
      return (
        <View className="flex-1 justify-center px-margin">
          <StateCard image={images.thinking} title="This paper is not on your phone. Download it again from the library." action="Open the library" onAction={() => router.navigate('/paper-library')} />
        </View>
      );
    }
    if (!canRead(paper, premium)) {
      return (
        <View className="flex-1 justify-center px-margin">
          <StateCard image={images.thinking} title="This is a Premium paper and your Premium has ended. Your copy stays on this phone and opens again when Premium is back." action="See Premium" onAction={() => router.push('/premium')} />
        </View>
      );
    }
    if (kind === 'none') {
      return (
        <View className="flex-1 justify-center gap-space-md px-margin">
          <StateCard image={images.offline} title="Reading papers inside the app needs the full BoshPlus app. This test version (Expo Go on Android) cannot show PDFs." />
          {paper.paper.access === 'free' ? <TactileButton label="Open with another app" tone="outline" onPress={share} /> : null}
        </View>
      );
    }
    if (error) {
      return (
        <View className="flex-1 justify-center px-margin">
          <StateCard image={images.offline} title="This PDF could not be opened. Delete it and download it again." action="Back to the library" onAction={() => router.navigate('/paper-library')} />
        </View>
      );
    }
    return <PdfReader ref={reader} uri={fileUri.uri} folderUri={fileUri.folder} initialPage={paper.lastPage ?? 1} onPage={onPage} onLoaded={setPages} onError={setError} />;
  };

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="px-4 pb-2 pt-1">
        <HndHeader title={title} subtitle={paper ? paperLine(paper.paper) : 'Past exam papers'} onBack={back} />
      </View>
      <View className="flex-1">{body()}</View>
      {paper && fileUri && canRead(paper, premium) && kind !== 'none' && !error ? (
        <View className="flex-row items-center gap-3 border-t border-surface-container-high bg-surface-container-lowest px-4 pt-2" style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
          {kind === 'native' ? (
            <>
              <Text variant="label-md" weight="800" className="text-on-surface" accessibilityLiveRegion="polite">
                Page {page}
                {pages ? ` of ${pages}` : ''}
              </Text>
              <View className="h-10 flex-1 flex-row items-center rounded-xl bg-surface-container px-3">
                <TextInput
                  maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                  value={jump}
                  onChangeText={(t) => setJump(t.replace(/[^0-9]/g, '').slice(0, 4))}
                  onSubmitEditing={goTo}
                  placeholder="Go to page"
                  placeholderTextColor={colors.outline}
                  keyboardType="number-pad"
                  returnKeyType="go"
                  className="flex-1 text-on-surface"
                  style={{ fontSize: 15 }}
                  accessibilityLabel="Go to page"
                />
                <Pressable accessibilityRole="button" accessibilityLabel="Go" onPress={goTo} hitSlop={8}>
                  <Icon name="arrow_forward" size={20} color={colors.primary} />
                </Pressable>
              </View>
            </>
          ) : (
            <Text variant="label-sm" className="flex-1 text-on-surface-variant">
              Basic reader: page numbers and your place are kept in the full app.
            </Text>
          )}
          {paper.paper.access === 'free' ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Open with another app" onPress={share} hitSlop={8} className="h-10 w-10 items-center justify-center rounded-xl bg-surface-container">
              <Icon name="ios_share" size={20} color={colors['on-surface']} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

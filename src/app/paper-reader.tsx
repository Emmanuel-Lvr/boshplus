import * as Sharing from 'expo-sharing';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { HndHeader, StateCard } from '@/components/hnd/HndUi';
import { PdfReader, readerKind, type PdfReaderHandle } from '@/components/library/PdfReader';
import { AskPanel } from '@/components/smartscan/AskPanel';
import { QuestionsView, ScanProblemState } from '@/components/smartscan/QuestionsView';
import { IntroSheet, ModeSwitch, ScanState, scanPercent, type ReaderMode } from '@/components/smartscan/ScanParts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { paperLine } from '@/library/api';
import type { LocalPaper } from '@/library/db';
import { libraryManager } from '@/library/runtime';
import { canRead } from '@/library/state';
import { usePremium } from '@/premium/store';
import { isWorking, questionTitle, type ScanQuestion } from '@/smartscan/api';
import { useReaderJump } from '@/smartscan/jump';
import { useSmartScan } from '@/smartscan/useSmartScan';
import { useAcademicProfile } from '@/store/academic';
import { colors, FONT_SCALE_CAP } from '@/theme';

/**
 * Reads a downloaded past paper, with no connection. Opens at the page the student stopped on, and remembers the page.
 * Only papers of the student's own path open (another path's id is "not found"). A Premium paper opens only while the
 * student has Premium; a free one can also be sent to another app (to print it, for example).
 *
 * SmartScan adds two modes beside the original PDF (which stays the source and stays mounted, so its place is kept):
 * "Questions", the paper's numbered questions read by the paper worker, and "Ask AI", Professor Ollie on one question.
 * Both need a connection; the PDF itself never does.
 */
export default function PaperReaderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; page?: string; mode?: string }>();
  const id = params.id;
  const path = useAcademicProfile().path;
  const premium = usePremium();
  const [paper, setPaper] = useState<LocalPaper | null | undefined>(undefined);
  const [fileUri, setFileUri] = useState<{ uri: string; folder: string } | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState<number | null>(null);
  const [jump, setJump] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ReaderMode>(params.mode === 'questions' || params.mode === 'ask' ? params.mode : 'original');
  const [intro, setIntro] = useState(false);
  const [asking, setAsking] = useState<ScanQuestion | null>(null);
  const [picker, setPicker] = useState(false);
  const reader = useRef<PdfReaderHandle>(null);
  const kind = readerKind();
  const startPage = Number.parseInt(params.page ?? '', 10);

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
        setPage(Number.isInteger(startPage) && startPage >= 1 ? startPage : (found.lastPage ?? 1));
        setPages(found.pageCount);
        void m.opened(found.paper.id);
      })
      .catch(() => live && setPaper(null));
    return () => {
      live = false;
    };
    // The start page only matters when the paper opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, path]);

  const readable = !!paper && !!fileUri && canRead(paper, premium);
  const scan = useSmartScan(readable ? path : null, readable ? paper!.paper.id : null, true);
  const questions = scan.data?.questions ?? [];
  const current = asking && questions.some((q) => q.id === asking.id) ? asking : (questions[0] ?? null);

  // "Open on page N" from a question's details screen (this reader is underneath it).
  useEffect(() => {
    if (!paper) return;
    return useReaderJump.subscribe((j, before) => {
      if (j.nonce === before.nonce || j.paperId !== paper.paper.id) return;
      setMode('original');
      setTimeout(() => reader.current?.goTo(j.page), 50);
    });
  }, [paper]);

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

  const openPage = (n: number) => {
    setMode('original');
    setTimeout(() => reader.current?.goTo(n), 50);
  };

  const share = async () => {
    if (!fileUri || !paper || paper.paper.access !== 'free') return;
    if (!(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(fileUri.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: paper.paper.title });
  };

  // "Extract all questions": a paper already scanned (or being scanned) opens straight away; otherwise explain first.
  const onExtract = () => {
    if (scan.doc) {
      if (scan.doc.status === 'failed') void scan.extract();
      setMode('questions');
      return;
    }
    setIntro(true);
  };
  const startScan = async () => {
    await scan.extract();
    setIntro(false);
    setMode('questions');
  };

  const openQuestion = (q: ScanQuestion) => router.push({ pathname: '/smartscan-question', params: { id: String(q.id), paper: paper?.paper.id ?? '', from: 'reader' } });

  const pdfBody = () => {
    if (kind === 'none') {
      return (
        <View className="flex-1 justify-center gap-space-md px-margin">
          <StateCard image={images.offline} title="Reading papers inside the app needs the full BoshPlus app. This test version (Expo Go on Android) cannot show PDFs. Questions and Ask AI still work." />
          {paper!.paper.access === 'free' ? <TactileButton label="Open with another app" tone="outline" onPress={share} /> : null}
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
    return <PdfReader ref={reader} uri={fileUri!.uri} folderUri={fileUri!.folder} initialPage={Number.isInteger(startPage) && startPage >= 1 ? startPage : (paper!.lastPage ?? 1)} onPage={onPage} onLoaded={setPages} onError={setError} />;
  };

  const askBody = () => {
    if (scan.problem && !scan.data) return <ScanProblemState scan={scan} onRetry={scan.reload} onPremium={() => router.push('/premium')} />;
    if (!current) {
      const working = !!scan.doc && isWorking(scan.doc.status);
      return (
        <ScanState image={images.books} title={working ? 'Ollie is waiting for the questions' : 'Pick a question first'} body={working ? 'Once SmartScan has read this paper, choose any question and ask Ollie to explain it, give a hint or check your answer.' : 'Ask AI works on one question at a time. Extract the questions of this paper first.'}>
          <TactileButton label={working ? 'See the progress' : 'Extract all questions'} leadingIcon="document_scanner" onPress={working ? () => setMode('questions') : onExtract} fullWidth />
        </ScanState>
      );
    }
    return <AskPanel path={path} question={current} paper={scan.data!.paper} onChangeQuestion={() => setPicker(true)} />;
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
    return (
      <View className="flex-1">
        {pdfBody()}
        {mode !== 'original' ? (
          // Ask AI has a text box at the bottom: it rises with the keyboard.
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 110} className="absolute inset-0 bg-surface pt-2">
            {mode === 'questions' ? (
              <QuestionsView scan={scan} onExtract={onExtract} onOpen={openQuestion} onPage={openPage} onOriginal={() => setMode('original')} onPremium={() => router.push('/premium')} />
            ) : (
              askBody()
            )}
          </KeyboardAvoidingView>
        ) : null}
      </View>
    );
  };

  const extractLabel = () => {
    const d = scan.doc;
    if (!d) return 'Extract all questions';
    if (isWorking(d.status)) return `Reading the questions · ${scanPercent(d)}%`;
    if ((d.status === 'ready' || d.status === 'partial') && d.questions) return `Open the ${d.questions} question${d.questions === 1 ? '' : 's'}`;
    return 'See what SmartScan found';
  };

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="gap-2.5 px-4 pb-2 pt-1">
        <HndHeader title={title} subtitle={paper ? paperLine(paper.paper) : 'Past exam papers'} onBack={back} />
        {readable ? (
          <View className="flex-row items-center gap-2">
            <View className="flex-1">
              <ModeSwitch value={mode} onChange={setMode} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Search questions"
              onPress={() => router.push({ pathname: '/smartscan-search', params: { paper: paper!.paper.id } })}
              className="h-12 w-12 items-center justify-center rounded-2xl bg-surface-container"
            >
              <Icon name="search" size={22} color={colors['on-surface']} />
            </Pressable>
          </View>
        ) : null}
      </View>
      <View className="flex-1">{body()}</View>
      {readable && mode === 'original' ? (
        <View className="gap-2 border-t border-surface-container-high bg-surface-container-lowest px-4 pt-2.5" style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
          <TactileButton label={extractLabel()} leadingIcon="document_scanner" onPress={onExtract} fullWidth size="md" />
          {kind !== 'none' && !error ? (
            <View className="flex-row items-center gap-3">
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
              {paper!.paper.access === 'free' ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Open with another app" onPress={share} hitSlop={8} className="h-10 w-10 items-center justify-center rounded-xl bg-surface-container">
                  <Icon name="ios_share" size={20} color={colors['on-surface']} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <IntroSheet visible={intro} busy={scan.starting} onStart={startScan} onClose={() => setIntro(false)} />

      <Modal visible={picker} transparent animationType="fade" onRequestClose={() => setPicker(false)}>
        <Pressable accessibilityLabel="Close" onPress={() => setPicker(false)} className="flex-1 justify-end" style={{ backgroundColor: 'rgba(25,25,48,0.55)' }}>
          <Pressable accessibilityRole="none" onPress={() => {}} className="max-h-[75%] rounded-t-[28px] bg-surface pb-6 pt-4">
            <Text variant="headline-sm" className="px-4 pb-2 text-on-surface" accessibilityRole="header">
              Choose a question
            </Text>
            <ScrollView contentContainerClassName="gap-2 px-4">
              {questions.map((q) => (
                <Pressable
                  key={q.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: q.id === current?.id }}
                  onPress={() => {
                    setAsking(q);
                    setPicker(false);
                  }}
                  className="gap-1 rounded-2xl border px-3.5 py-3"
                  style={{ borderColor: q.id === current?.id ? colors.primary : colors['outline-variant'], backgroundColor: colors['surface-container-lowest'] }}
                >
                  <Text variant="label-md" weight="900" className="text-primary">
                    {questionTitle(q, true)}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface" numberOfLines={2}>
                    {q.text}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

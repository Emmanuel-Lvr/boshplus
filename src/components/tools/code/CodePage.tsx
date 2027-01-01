import { useEffect, type ReactNode, type RefObject } from 'react';
import { Keyboard, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lineHeightFor, PAD_TOP } from '@/components/code/CodeEditor';
import { SymbolBar } from '@/components/code/parts';
import { Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn } from '@/components/kit/SoftParts';
import { useT } from '@/i18n';
import { lineCount, type SymbolKey } from '@/studytools/code/edit';

/** The bar of a code window and the space around it: what the page needs besides the code itself. */
const AROUND = 46 + 4 + 24;

/**
 * How tall the code is: as tall as the code, up to about half the page. While the student types it takes all the room the
 * keyboard leaves (`above` is whatever stays over it).
 */
export function codeHeight(code: string, fontSize: number, room: number, typing: boolean, above = 0): number {
  if (typing) return Math.max(120, room - AROUND - above);
  const line = lineHeightFor(fontSize);
  const wanted = Math.max(5, lineCount(code) + 1) * line + PAD_TOP * 2;
  return Math.min(wanted, Math.max(190, room * 0.52));
}

interface CodePageProps {
  title: string;
  onBack: () => void;
  right: ReactNode;
  /** Run, for the moment the keyboard is up and the bar at the foot is not. */
  onRun: () => void;
  runLabel: string;
  /** The sandbox the code runs in. It is never seen. */
  host: ReactNode;
  children: ReactNode;
  foot: ReactNode;
  /** The code has the keyboard (another field may have it instead). */
  typing: boolean;
  keyboard: number;
  keys: SymbolKey[];
  onKey: (key: SymbolKey) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onRoom: (height: number) => void;
  scroller: RefObject<ScrollViewInstance | null>;
  /** Drawn over the whole page (Python's download, slow motion). */
  over?: ReactNode;
}

/**
 * The page the code editor lives on. Its tree never changes shape while the student types: the editor stays the same view and only
 * grows, because taking it away for a moment would drop the keyboard.
 */
export function CodePage({ title, onBack, right, onRun, runLabel, host, children, foot, typing, keyboard, keys, onKey, onUndo, onRedo, canUndo, canRedo, onRoom, scroller, over }: CodePageProps) {
  const t = useT();
  const s = soft();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (typing) scroller.current?.scrollTo({ y: 0, animated: false });
  }, [scroller, typing]);
  return (
    <View style={{ flex: 1, backgroundColor: s.page, paddingTop: insets.top, paddingBottom: keyboard }}>
      {host}
      <Row gap={10} style={{ height: 64, paddingHorizontal: 16 }}>
        <RoundBtn icon="arrow_back" label={t('tl.back')} onPress={onBack} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <View style={{ minHeight: 40, maxWidth: '100%', paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center', backgroundColor: kp().card, marginBottom: 3, boxShadow: `0 3px 0 0 ${s.lip}` }}>
            <T size={16} lh={21} w="900" accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {title}
            </T>
          </View>
        </View>
        {typing ? <RoundBtn icon="play_arrow" label={runLabel} onPress={onRun} /> : right}
      </Row>
      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        scrollEnabled={!typing}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onLayout={(e) => onRoom(Math.round(e.nativeEvent.layout.height))}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: typing ? 8 : 28 }}
      >
        {children}
      </ScrollView>
      {typing ? <SymbolBar keys={keys} onKey={onKey} onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} onDone={() => Keyboard.dismiss()} /> : null}
      {keyboard === 0 ? <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 10), borderTopWidth: 1, borderTopColor: s.lip, backgroundColor: s.page }}>{foot}</View> : null}
      {over}
    </View>
  );
}

import { useCallback, useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance, ViewInstance } from 'react-native';

/**
 * A long explanation makes the answer sheet tall enough to cover the last answers. Once `answered`, the page moves up by just
 * enough to keep the tile holding `lowTile` (the lower of the right answer and the student's own) above the sheet, `bar`.
 */
export function useAnswerInView(answered: boolean) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const lowTile = useRef<ViewInstance>(null);
  const bar = useRef<ViewInstance>(null);
  useEffect(() => {
    if (!answered) return;
    const id = setTimeout(() => {
      bar.current?.measureInWindow((_x, sheetTop) => {
        lowTile.current?.measureInWindow((_tx, y, _tw, h) => {
          const over = y + h + 14 - sheetTop;
          if (over > 0) scrollRef.current?.scrollTo({ y: scrollY.current + over, animated: true });
        });
      });
    }, 420);
    return () => clearTimeout(id);
  }, [answered]);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
  }, []);
  return { scrollRef, lowTile, bar, onScroll };
}

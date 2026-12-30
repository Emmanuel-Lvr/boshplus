import { BlurView } from 'expo-blur';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { ScrollView, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NAV_HEIGHT, navBottomOffset } from './AnimatedPillNavigation';
import { blurTint, colors, glass } from '@/theme';

import { setNavCompact } from './navChrome';

export const HEADER_HEIGHT = 64;

export interface ScreenProps {
  children: ReactNode;
  /** Content for the translucent top bar (Stitch: fixed, 64px, blurred). */
  header?: ReactNode;
  /** Horizontal padding of the header row (Stitch uses 16 on tabs, 8 on flow screens). */
  headerPadding?: number;
  /** Pinned strip directly below the header (e.g. quiz progress). */
  belowHeader?: ReactNode;
  /** Pinned bar at the bottom (e.g. quiz action bar). Draws its own background. */
  footer?: ReactNode;
  /** Floating element pinned just above the tab bar / bottom inset (e.g. "Next up" card). */
  overlay?: ReactNode;
  /**
   * Floats just under the header, over the content, without pushing it down (unlike `belowHeader`): something that
   * appears and goes while the student scrolls (a lesson map that sticks to the top).
   */
  pinned?: ReactNode;
  /** Lifts the footer (e.g. by the keyboard height). The bottom safe-area padding is dropped while lifted. */
  footerOffset?: number;
  /** The page colour behind everything, header included (default the theme's surface). */
  background?: string;
  /** Footer background colour (default white). */
  footerBackground?: string;
  /** Blur the content scrolling beneath a translucent footer (Stitch: backdrop-blur). */
  footerBlur?: boolean;
  /** Footer drop-shadow override. */
  footerShadow?: string;
  /** Reserve room for the floating pill navigation. */
  tabBar?: boolean;
  /** Extra padding at the end of the scroll area. */
  bottomPad?: number;
  /** Set false for screens that manage their own scrolling. */
  scroll?: boolean;
  /** Pauses the page's scrolling while something on it (a graph being dragged) needs the touch. */
  scrollEnabled?: boolean;
  /** Gives a screen control of the scroll view (a chat scrolling to its newest message). */
  scrollRef?: Ref<ScrollViewInstance>;
  /** Colour behind the clock and battery, for a page that starts with a full-width picture (no top bar). */
  topColor?: string;
  /** Called on every scroll, for a screen that reacts to where it is scrolled to (a "jump to latest" button). */
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

/**
 * Screen scaffold matching the Stitch shell: `bg-surface` canvas, a fixed
 * translucent header and a floating tab bar, with content scrolling underneath.
 */
export function Screen({
  children,
  header,
  headerPadding = 16,
  belowHeader,
  footer,
  overlay,
  pinned,
  footerBackground,
  background,
  footerOffset = 0,
  footerBlur = false,
  footerShadow = '0 -8px 30px rgba(0,0,0,0.08)',
  tabBar = true,
  bottomPad = 0,
  scroll = true,
  scrollEnabled = true,
  scrollRef,
  topColor,
  onScroll: onScrollProp,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const [topHeight, setTopHeight] = useState(0);
  const [footerHeight, setFooterHeight] = useState(0);

  const fallbackTop = header ? insets.top + HEADER_HEIGHT : insets.top;
  const top = header ? topHeight || fallbackTop : fallbackTop;
  // Room taken by the floating pill: its height plus the gap below it (which already clears the home indicator).
  const navReserve = tabBar ? NAV_HEIGHT + navBottomOffset(insets.bottom) : 0;
  const bottom = footer ? footerHeight + footerOffset : tabBar ? navReserve + 12 : insets.bottom;

  // Scrolling down shrinks the pill a little; scrolling up (or reaching the top) restores it.
  const lastY = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScrollProp?.(e);
    if (!tabBar) return;
    const y = e.nativeEvent.contentOffset.y;
    const delta = y - lastY.current;
    lastY.current = y;
    if (y < 16 || delta < -4) setNavCompact(false);
    else if (delta > 4) setNavCompact(true);
  };
  useEffect(() => {
    if (tabBar) setNavCompact(false);
  }, [tabBar]);

  const body = (
    <View style={{ paddingTop: top, paddingBottom: bottom + bottomPad }}>{children}</View>
  );

  return (
    <View className="flex-1 bg-surface" style={background ? { backgroundColor: background } : undefined}>
      {scroll ? (
        <ScrollView ref={scrollRef} scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" onScroll={tabBar || onScrollProp ? onScroll : undefined} scrollEventThrottle={16}>
          {body}
        </ScrollView>
      ) : (
        body
      )}
      {header ? (
        <BlurView
          intensity={40}
          tint={blurTint()}
          onLayout={(e: LayoutChangeEvent) => setTopHeight(Math.round(e.nativeEvent.layout.height))}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            paddingTop: insets.top,
            backgroundColor: background ?? glass(0.8),
            boxShadow: belowHeader || background ? undefined : '0 1px 8px rgba(0,0,0,0.04)',
          }}
        >
          <View style={{ height: HEADER_HEIGHT, paddingHorizontal: headerPadding }} className="flex-row items-center justify-between">
            {header}
          </View>
          {belowHeader}
        </BlurView>
      ) : topColor ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: topColor }} />
      ) : scroll && insets.top > 0 ? (
        // No top bar: a frosted strip behind the clock and battery, so scrolled content does not run under them.
        <BlurView pointerEvents="none" intensity={40} tint={blurTint()} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: background ?? glass(0.8) }} />
      ) : null}
      {pinned ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top }}>
          {pinned}
        </View>
      ) : null}
      {overlay ? (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: footer ? bottom + 8 : tabBar ? navReserve + 8 : insets.bottom }}
        >
          {overlay}
        </View>
      ) : null}
      {footer ? (
        footerBlur ? (
          <BlurView
            intensity={40}
            tint={blurTint()}
            onLayout={(e: LayoutChangeEvent) => setFooterHeight(Math.round(e.nativeEvent.layout.height))}
            style={{
              position: 'absolute',
              bottom: footerOffset,
              left: 0,
              right: 0,
              paddingBottom: footerOffset > 0 ? 0 : insets.bottom,
              boxShadow: footerShadow,
              backgroundColor: footerBackground ?? colors['surface-container-lowest'],
            }}
          >
            {footer}
          </BlurView>
        ) : (
          <View
            onLayout={(e: LayoutChangeEvent) => setFooterHeight(Math.round(e.nativeEvent.layout.height))}
            style={{
              position: 'absolute',
              bottom: footerOffset,
              left: 0,
              right: 0,
              paddingBottom: footerOffset > 0 ? 0 : insets.bottom,
              boxShadow: footerShadow,
              backgroundColor: footerBackground ?? colors['surface-container-lowest'],
            }}
          >
            {footer}
          </View>
        )
      ) : null}
    </View>
  );
}

import * as Clipboard from 'expo-clipboard';
import { Image, type ImageProps } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle, type ScrollViewInstance } from 'react-native';

import { Chip as KitChip, IconBtn as KitIconBtn, KCard as KitCard, Note as KitNote, SearchBox, Seg, T, kp } from '@/components/kit';
import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { toPlainText, parseMarkup, type MathNode } from '@/studytools/formulas/markup';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import type { ToolId } from '@/studytools/tools';
import { colors, FONT_SCALE_CAP } from '@/theme';


/** Records that a tool was opened (for "Recently used"), once per visit. */
export function useToolUsed(id: ToolId) {
  const mark = useStudyToolsStore((s) => s.markToolUsed);
  const openTool = useLabStore((s) => s.openTool);
  useEffect(() => {
    // Braces matter: the store's setter returns a promise, and an effect may only return a cleanup function.
    mark(id);
    openTool(id);
  }, [id, mark, openTool]);
}

/** True after the first frame, so a heavy screen can show a light placeholder first instead of freezing the transition. */
export function useAfterFirstPaint(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 0);
    return () => clearTimeout(id);
  }, []);
  return ready;
}

export interface ToolScreenProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Controls at the right end of the header. */
  right?: ReactNode;
  scrollEnabled?: boolean;
  /** Shows this tool's icon and colour beside the title, so every screen of a tool looks like it belongs to it. */
  tool?: ToolId;
  /** Where the back button goes when there is nothing to go back to (a deep link). */
  fallback?: string;
  /**
   * The "arcade" header of the Stitch designs: a tile back button, the title with a badge beside it, and no tool icon or
   * subtitle. Other screens keep the plain header.
   */
  titleBadge?: ReactNode;
  /** The same arcade header without a badge beside the title. */
  arcade?: boolean;
  /** Lets a screen scroll its page (to bring a card into view). */
  scrollRef?: React.Ref<ScrollViewInstance>;
  /** A bar fixed to the bottom of the screen (the design's `foot`), for the one main action. */
  footer?: ReactNode;
  /** What the back button does instead of going back (a room asks before leaving). */
  onBack?: () => void;
  backIcon?: string;
  backLabel?: string;
}

/** The frame of every Study Tools screen: back button, title, and room above the keyboard. */
export function ToolScreen({ title, subtitle, children, right, scrollEnabled, tool, fallback = '/study-tools', titleBadge, arcade: arcadeProp, scrollRef, footer, onBack, backIcon = 'arrow_back', backLabel = 'Go back' }: ToolScreenProps) {
  const arcade = Boolean(titleBadge) || Boolean(arcadeProp);
  const router = useRouter();
  // The badge beside the title is decoration: on a narrow phone with a large font setting it would cut the title short
  // ("Periodic T…"), so it steps aside there (same rule as the app header's stat pills).
  const { width, fontScale } = useWindowDimensions();
  const roomForBadge = width >= 390 || fontScale <= 1.15;
  const keyboard = useKeyboardHeight();
  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      scrollEnabled={scrollEnabled}
      scrollRef={scrollRef}
      footer={footer}
      footerOffset={footer && keyboard > 0 ? keyboard : undefined}
      bottomPad={keyboard > 0 ? keyboard : 24}
      header={
        <>
          <View className="min-w-0 flex-1 flex-row items-center gap-space-xs">
            <KitIconBtn icon={backIcon} label={backLabel} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback as never)))} />
            <View className="min-w-0 flex-1">
              {titleBadge && roomForBadge ? (
                <View className="flex-row items-center gap-1.5">
                  <T k="h3" accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {title}
                  </T>
                  {titleBadge}
                </View>
              ) : (
                <T k="h3" accessibilityRole="header" numberOfLines={1}>
                  {title}
                </T>
              )}
              {subtitle && !arcade ? (
                <T k="tag" color={kp().sub} numberOfLines={1}>
                  {subtitle}
                </T>
              ) : null}
            </View>
          </View>
          {right ? <View className="flex-row items-center gap-space-xs">{right}</View> : null}
        </>
      }
    >
      <View style={{ paddingTop: 8 }}>{children}</View>
    </Screen>
  );
}

/**
 * Pressed state for a Pressable. A Pressable's `style` must be a plain object here: with NativeWind around it, a style given as a
 * function is dropped on the phone (it works on web, which hides the problem), taking the background and layout with it.
 */
export function usePressed() {
  const [pressed, setPressed] = useState(false);
  return { pressed, handlers: { onPressIn: () => setPressed(true), onPressOut: () => setPressed(false) } };
}

/** A round icon-only button with a real label for screen readers (the kit's solid round button; an active one is tinted). */
export function IconButton({
  icon,
  label,
  onPress,
  active = false,
  disabled = false,
  size = 44,
  color,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  size?: number;
  color?: string;
}) {
  const { pressed, handlers } = usePressed();
  const p = kp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={onPress}
      {...handlers}
      hitSlop={4}
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderColor: active ? '#3d5afe' : p.line,
        backgroundColor: active ? p.tint : p.card,
        marginBottom: pressed ? 0 : 3,
        transform: [{ translateY: pressed ? 3 : 0 }],
        boxShadow: pressed ? undefined : `0 3px 0 0 ${active ? '#3d5afe' : p.line}`,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon name={icon} size={Math.round(size * 0.5)} color={color ?? (active ? p.primary : p.text)} />
    </Pressable>
  );
}

export function SearchField({ value, onChangeText, placeholder, label }: { value: string; onChangeText: (v: string) => void; placeholder: string; label: string }) {
  return (
    <SearchBox
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      accessibilityLabel={label}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="search"
      clearButtonMode="never"
      maxLength={80}
      right={value.length > 0 ? <KitIconBtn icon="cancel" label="Clear search" onPress={() => onChangeText('')} size={20} /> : undefined}
    />
  );
}

export interface ChipOption<T extends string> {
  id: T;
  label: string;
  /** A picture before the label (a subject's). */
  art?: number;
  /** A coloured dot before the label (the periodic table legend). */
  dot?: string;
  count?: number;
}

/** A single-choice row of chips that scrolls sideways on a narrow phone. */
export function Chips<T extends string>({ options, value, onChange, label }: { options: ChipOption<T>[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }}>
      {options.map((o) => (
        <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <KitChip label={o.label} art={o.art} accessibilityLabel={`${o.label}${o.count !== undefined ? `, ${o.count}` : ''}`} on={o.id === value} onPress={() => onChange(o.id)} />
        </View>
      ))}
    </ScrollView>
  );
}

/** Two or three choices side by side (Degrees | Radians). */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (id: T) => void; label: string }) {
  return <Seg accessibilityLabel={label} value={value} onChange={onChange} items={options.map((o) => ({ key: o.id, label: o.label }))} />;
}

/** Copies text and shows "Copied" for a moment. */
export function useCopy(): { copied: boolean; copy: (text: string) => void } {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback((text: string) => {
    Clipboard.setStringAsync(text)
      .then(() => {
        haptic.success();
        playEvent('clipboard.copy');
        setCopied(true);
        AccessibilityInfo.announceForAccessibility('Copied');
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }, []);
  return { copied, copy };
}

export function CopyButton({ text, label = 'Copy', disabled }: { text: string; label?: string; disabled?: boolean }) {
  const { copied, copy } = useCopy();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copied ? 'Copied' : label}
      disabled={disabled || text === ''}
      onPress={() => copy(text)}
      hitSlop={4}
      className="min-h-[40px] flex-row items-center gap-1.5 rounded-full bg-surface-container px-3"
      style={{ opacity: disabled || text === '' ? 0.4 : 1 }}
    >
      <Icon name={copied ? 'check' : 'content_copy'} size={18} color={copied ? colors.secondary : colors['on-surface-variant']} />
      <Text variant="label-md" weight="700" className="text-on-surface-variant">
        {copied ? 'Copied' : label}
      </Text>
    </Pressable>
  );
}

/** "Nothing found" / "nothing here yet": Ollie peering through a magnifying glass (or `art`, e.g. Ollie offline), a title and a line. */
export function EmptyState({ art = images.search, title, body, action }: { art?: ImageProps['source']; title: string; body: string; action?: ReactNode }) {
  const p = kp();
  return (
    <KitCard flat style={{ alignItems: 'center', gap: 10 }}>
      <Image source={art} contentFit="contain" style={{ width: 96, height: 124 }} accessible={false} accessibilityIgnoresInvertColors />
      <T k="h3" center>
        {title}
      </T>
      <T k="sm" center color={p.sub}>
        {body}
      </T>
      {action}
    </KitCard>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  const p = kp();
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 16, backgroundColor: p.roseBg }}>
      <Icon name="error" size={20} color={p.roseInk} fill />
      <T k="sm" w="700" color={p.roseInk} style={{ flex: 1, minWidth: 0 }}>
        {children}
      </T>
    </View>
  );
}

export function Note({ children, icon = 'info' }: { children: ReactNode; icon?: string }) {
  return <KitNote icon={icon}>{typeof children === 'string' ? children : <T k="sm" color={kp().sub}>{children}</T>}</KitNote>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle>; className?: string }) {
  return (
    <KitCard flat style={style as ViewStyle}>
      {children}
    </KitCard>
  );
}

/** A labelled number/text input with the app's field look. */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  suffix,
  onSubmit,
  onBlur,
  error,
  autoCapitalize = 'none',
  maxLength = 40,
  fontSize = 17,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'decimal-pad' | 'numbers-and-punctuation' | 'number-pad';
  suffix?: ReactNode;
  onSubmit?: () => void;
  onBlur?: () => void;
  error?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  maxLength?: number;
  fontSize?: number;
}) {
  return (
    <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5, borderColor: error ? '#FF4D6D' : kp().line, backgroundColor: kp().card }}>
      <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.outline}
        accessibilityLabel={label}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        onBlur={onBlur}
        maxLength={maxLength}
        className="min-w-0 flex-1 py-3 text-on-surface"
        style={{ fontFamily: 'NunitoSans_700Bold', fontSize }}
      />
      {suffix}
    </View>
  );
}

/* ------------------------------------------------------------------ rendering maths */

function Nodes({ nodes, size, color }: { nodes: MathNode[]; size: number; color: string }) {
  return (
    <>
      {nodes.map((n, i) => (
        <MathPiece key={i} node={n} size={size} color={color} />
      ))}
    </>
  );
}

function MathPiece({ node, size, color }: { node: MathNode; size: number; color: string }) {
  const small = Math.max(10, Math.round(size * 0.68));
  switch (node.type) {
    case 'text':
      return (
        <Text weight="600" style={{ fontSize: size, lineHeight: Math.round(size * 1.35), color }}>
          {node.value}
        </Text>
      );
    case 'group':
      return <Nodes nodes={node.children} size={size} color={color} />;
    case 'sup':
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', transform: [{ translateY: -size * 0.38 }] }}>
          <Nodes nodes={node.children} size={small} color={color} />
        </View>
      );
    case 'sub':
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', transform: [{ translateY: size * 0.26 }] }}>
          <Nodes nodes={node.children} size={small} color={color} />
        </View>
      );
    case 'limits':
      return (
        <View style={{ alignItems: 'center', justifyContent: 'space-between', minHeight: size * 2.2 }}>
          <View style={{ flexDirection: 'row' }}>
            <Nodes nodes={node.sup} size={small} color={color} />
          </View>
          <View style={{ flexDirection: 'row' }}>
            <Nodes nodes={node.sub} size={small} color={color} />
          </View>
        </View>
      );
    case 'frac':
      return (
        <View style={{ alignItems: 'center', marginHorizontal: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 3 }}>
            <Nodes nodes={node.numerator} size={size} color={color} />
          </View>
          <View style={{ alignSelf: 'stretch', height: 1.5, backgroundColor: color, marginVertical: 2, borderRadius: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 3 }}>
            <Nodes nodes={node.denominator} size={size} color={color} />
          </View>
        </View>
      );
  }
}

/**
 * A formula drawn as maths: stacked fractions, raised and lowered text. Long ones scroll sideways rather than wrapping
 * into nonsense. Screen readers get the plain-text form.
 */
export function MathView({ markup, size = 18, color }: { markup: string; size?: number; color?: string }) {
  const ink = color ?? colors['on-surface'];
  const nodes = parseMarkup(markup);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessible accessibilityLabel={toPlainText(markup)} contentContainerStyle={{ alignItems: 'center', paddingVertical: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Nodes nodes={nodes} size={size} color={ink} />
      </View>
    </ScrollView>
  );
}

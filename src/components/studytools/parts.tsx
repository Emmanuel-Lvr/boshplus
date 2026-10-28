import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle, type ScrollViewInstance } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { haptic } from '@/lib/haptics';
import { toPlainText, parseMarkup, type MathNode } from '@/studytools/formulas/markup';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { getTool, type ToolId } from '@/studytools/tools';
import { colors, FONT_SCALE_CAP } from '@/theme';

import { accentColors } from './accents';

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
}

/** The frame of every Study Tools screen: back button, title, and room above the keyboard. */
export function ToolScreen({ title, subtitle, children, right, scrollEnabled, tool, fallback = '/study-tools', titleBadge, arcade: arcadeProp, scrollRef }: ToolScreenProps) {
  const arcade = Boolean(titleBadge) || Boolean(arcadeProp);
  const router = useRouter();
  // The badge beside the title is decoration: on a narrow phone with a large font setting it would cut the title short
  // ("Periodic T…"), so it steps aside there (same rule as the app header's stat pills).
  const { width, fontScale } = useWindowDimensions();
  const roomForBadge = width >= 390 || fontScale <= 1.15;
  const info = tool ? getTool(tool) : undefined;
  const accent = info ? accentColors(info.accent) : null;
  const keyboard = useKeyboardHeight();
  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      scrollEnabled={scrollEnabled}
      scrollRef={scrollRef}
      bottomPad={keyboard > 0 ? keyboard : 24}
      header={
        <>
          <View className="min-w-0 flex-1 flex-row items-center gap-space-xs">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
              className={arcade ? 'h-11 w-11 items-center justify-center rounded-xl' : 'min-h-[44px] min-w-[44px] items-center justify-center rounded-full'}
              style={arcade ? { backgroundColor: colors['surface-container'] } : undefined}
            >
              <Icon name={arcade ? 'arrow_back_ios_new' : 'arrow_back'} size={arcade ? 20 : 24} color={colors['on-surface']} />
            </Pressable>
            {info && accent && !arcade ? (
              <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: accent.bg }} accessibilityElementsHidden importantForAccessibility="no">
                <Icon name={info.icon} size={22} color={accent.fg} />
              </View>
            ) : null}
            <View className="min-w-0 flex-1">
              {titleBadge && roomForBadge ? (
                <View className="flex-row items-center gap-1.5">
                  <Text variant="headline-sm" accessibilityRole="header" numberOfLines={1} className="shrink">
                    {title}
                  </Text>
                  {titleBadge}
                </View>
              ) : (
                <Text variant="headline-sm" accessibilityRole="header" numberOfLines={1}>
                  {title}
                </Text>
              )}
              {subtitle && !arcade ? (
                <Text variant="label-sm" numberOfLines={1} className="text-on-surface-variant">
                  {subtitle}
                </Text>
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

/** A round icon-only button with a real label for screen readers. */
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
        backgroundColor: active ? colors['primary-fixed'] : pressed ? colors['surface-container-high'] : colors['surface-container'],
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon name={icon} size={Math.round(size * 0.5)} color={color ?? (active ? colors.primary : colors['on-surface-variant'])} />
    </Pressable>
  );
}

export function SearchField({ value, onChangeText, placeholder, label }: { value: string; onChangeText: (v: string) => void; placeholder: string; label: string }) {
  return (
    <View className="min-h-[48px] flex-row items-center gap-2 rounded-2xl bg-surface-container-lowest px-3" style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}>
      <Icon name="search" size={22} color={colors['on-surface-variant']} />
      <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.outline}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="never"
        maxLength={80}
        className="min-w-0 flex-1 py-3 text-on-surface"
        style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15 }}
      />
      {value.length > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText('')} hitSlop={8} className="h-9 w-9 items-center justify-center rounded-full">
          <Icon name="cancel" size={20} color={colors['on-surface-variant']} />
        </Pressable>
      ) : null}
    </View>
  );
}

export interface ChipOption<T extends string> {
  id: T;
  label: string;
  /** A coloured dot before the label (the periodic table legend). */
  dot?: string;
  count?: number;
}

/** A single-choice row of chips that scrolls sideways on a narrow phone. */
export function Chips<T extends string>({ options, value, onChange, label }: { options: ChipOption<T>[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    // The vertical padding is room for the chips' bottom "lip": a scroll view clips whatever sticks out of it, which made the
    // white chips look cut off. The negative margin gives that room back so the row takes no extra space in the layout.
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 5 }}
      style={{ marginHorizontal: -16, marginBottom: -2 }}
    >
      {options.map((o) => {
        const selected = o.id === value;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`${o.label}${o.count !== undefined ? `, ${o.count}` : ''}`}
            onPress={() => {
              haptic.select();
              onChange(o.id);
            }}
            className="min-h-[40px] flex-row items-center gap-1.5 rounded-full px-4"
            style={{
              backgroundColor: selected ? colors['primary-container'] : colors['surface-container-lowest'],
              // A hairline as well as the lip, so a white chip on the pale canvas has an edge on every side.
              borderWidth: 1,
              borderColor: selected ? colors['primary-container'] : colors['outline-variant'],
              boxShadow: selected ? undefined : `0 2px 0 0 ${colors['outline-variant']}`,
            }}
          >
            {o.dot ? <View className="h-3 w-3 rounded-full" style={{ backgroundColor: o.dot }} /> : null}
            <Text variant="label-md" weight="700" style={{ color: selected ? colors['on-primary'] : colors['on-surface'] }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Two or three choices side by side (Degrees | Radians). */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} className="flex-row rounded-xl bg-surface-container p-1">
      {options.map((o) => {
        const selected = o.id === value;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              haptic.select();
              onChange(o.id);
            }}
            className="min-h-[40px] flex-1 items-center justify-center rounded-lg px-2"
            style={{ backgroundColor: selected ? colors['surface-container-lowest'] : 'transparent', boxShadow: selected ? '0 1px 2px rgba(0,0,0,0.08)' : undefined }}
          >
            <Text variant="label-md" weight="800" numberOfLines={1} style={{ color: selected ? colors.primary : colors['on-surface-variant'] }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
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

export function EmptyState({ icon, title, body, action }: { icon: string; title: string; body: string; action?: ReactNode }) {
  return (
    <View className="items-center gap-space-sm rounded-xl bg-surface-container-lowest px-space-md py-space-lg">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-surface-container">
        <Icon name={icon} size={28} color={colors['on-surface-variant']} />
      </View>
      <Text variant="headline-sm" className="text-center">
        {title}
      </Text>
      <Text variant="body-sm" className="text-center text-on-surface-variant">
        {body}
      </Text>
      {action}
    </View>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <View accessibilityRole="alert" className="flex-row items-start gap-2 rounded-xl p-space-sm" style={{ backgroundColor: colors['error-container'] }}>
      <Icon name="error" size={20} color={colors.error} />
      <Text variant="body-sm" weight="600" className="min-w-0 flex-1" style={{ color: colors['on-error-container'] }}>
        {children}
      </Text>
    </View>
  );
}

export function Note({ children, icon = 'info' }: { children: ReactNode; icon?: string }) {
  return (
    <View className="flex-row items-start gap-2 rounded-xl bg-primary-fixed/40 p-space-sm">
      <Icon name={icon} size={20} color={colors.primary} />
      <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
        {children}
      </Text>
    </View>
  );
}

export function Card({ children, style, className = '' }: { children: ReactNode; style?: StyleProp<ViewStyle>; className?: string }) {
  return (
    <View className={`rounded-xl bg-surface-container-lowest p-space-md ${className}`} style={[{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }, style]}>
      {children}
    </View>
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
    <View
      className="min-h-[52px] flex-row items-center gap-2 rounded-2xl bg-surface-container-lowest px-3"
      style={{ boxShadow: `0 2px 0 0 ${error ? colors.error : colors['outline-variant']}` }}
    >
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

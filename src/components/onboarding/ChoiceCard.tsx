import * as Haptics from 'expo-haptics';
import { Image, type ImageSource } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Bounce, PopIn, Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { SETUP_STEP_XP } from '@/data/onboarding';
import { colors } from '@/theme';

export interface ChoiceCardProps {
  selected: boolean;
  onPress: () => void;
  icon: string;
  title: string;
  /** One-line description under the title. */
  description?: string;
  /** Muted line under the title, used by the level cards. */
  subtitle?: string;
  /** Small pill next to the title (for example "Popular"). */
  tag?: string;
  /** Unselected icon tile colours; selected is always solid primary. */
  tile?: { bg: string; color: string };
  /** A logo shown in place of the icon (an exam board's), on a white tile that a selected card rings in primary. */
  logo?: { source: ImageSource | number; label: string };
  /** `float` bounces a "+10 XP Earned!" pill over the card; `inline` shows a "+10 XP" chip by the title. */
  xp?: 'float' | 'inline';
  /** Place in a list: the cards ease in one after another. Leave out for a card that is not part of a list. */
  index?: number;
  children?: ReactNode;
}


/** A tactile radio card (Stitch: `shadow-[0_4px_0_0_#183ce6]` when selected, 3px grey lip otherwise). */
export function ChoiceCard({ selected, onPress, icon, title, description, subtitle, tag, tile, logo, xp, index, children }: ChoiceCardProps) {
  const card = (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={title}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
    >
      {({ pressed }) => (
        <View
          className={selected ? 'rounded-xl bg-surface-container-low p-4' : 'rounded-xl bg-surface-container-lowest p-4'}
          style={{
            transform: [{ translateY: pressed ? 3 : 0 }],
            boxShadow: pressed ? '0 0 0 0 transparent' : `0 ${selected ? 4 : 3}px 0 0 ${selected ? colors.primary : colors['outline-variant']}`,
          }}
        >
          {selected && xp === 'float' ? (
            <Bounce style={{ position: 'absolute', top: -12, right: 16, zIndex: 2 }}>
              <View className="flex-row items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                <Icon name="star" size={14} color={colors['on-secondary-container']} />
                <Text variant="label-sm" className="text-on-secondary-container">
                  +{SETUP_STEP_XP} XP Earned!
                </Text>
              </View>
            </Bounce>
          ) : null}

          <View className="flex-row items-start gap-3.5">
            {logo ? (
              // Logos are drawn on white in both themes, so they always look as the boards print them, inset so the round corners never clip them.
              <View
                className="h-12 w-12 items-center justify-center overflow-hidden rounded-xl"
                style={{ backgroundColor: '#ffffff', borderWidth: 2, borderColor: selected ? colors.primary : colors['outline-variant'], boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
              >
                <Image source={logo.source} contentFit="contain" style={{ width: 34, height: 34 }} accessibilityLabel={logo.label} />
              </View>
            ) : (
              <View
                className="h-12 w-12 items-center justify-center rounded-xl"
                style={{ backgroundColor: selected ? colors.primary : tile?.bg ?? colors['surface-container-high'], boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
              >
                <Icon name={icon} size={26} color={selected ? colors['on-primary'] : tile?.color ?? colors['on-surface-variant']} />
              </View>
            )}
            <View className="min-w-0 flex-1 pr-8">
              <View className="flex-row flex-wrap items-center gap-2">
                <Text variant="headline-sm" className={selected ? 'text-primary' : 'text-on-surface'} style={{ lineHeight: 22 }}>
                  {title}
                </Text>
                {tag ? (
                  <View className="rounded-full bg-primary-fixed px-2 py-0.5">
                    <Text variant="label-sm" className="text-on-primary-fixed">
                      {tag}
                    </Text>
                  </View>
                ) : null}
                {selected && xp === 'inline' ? (
                  <View className="rounded-full bg-secondary-fixed px-2 py-0.5">
                    <Text variant="label-sm" weight="900" className="text-on-secondary-fixed" style={{ letterSpacing: 0 }}>
                      +{SETUP_STEP_XP} XP
                    </Text>
                  </View>
                ) : null}
              </View>
              {subtitle ? (
                <Text variant="label-sm" weight={selected ? '700' : '600'} className={selected ? 'mt-0.5 text-on-surface-variant' : 'mt-0.5 text-outline'} style={{ letterSpacing: 0 }}>
                  {subtitle}
                </Text>
              ) : null}
              {description ? (
                <Text variant="body-sm" className="mt-1 text-on-surface-variant">
                  {description}
                </Text>
              ) : null}
            </View>
            {selected ? (
              <PopIn style={{ position: 'absolute', right: 0, top: 0 }}>
                <View className="h-6 w-6 items-center justify-center rounded-full bg-primary-container" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                  <Icon name="check" size={16} color={colors['on-primary']} />
                </View>
              </PopIn>
            ) : (
              <View className="absolute right-0 top-0 h-6 w-6 items-center justify-center rounded-full bg-surface-container">
                <View className="h-2.5 w-2.5 rounded-full bg-surface-dim" />
              </View>
            )}
          </View>
          {children}
        </View>
      )}
    </Pressable>
  );
  return index === undefined ? card : <Reveal index={index}>{card}</Reveal>;
}

import * as Haptics from 'expo-haptics';
import { Image, type ImageSource } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Col, Ico, KCard, KPill, Ms, Pop, Rise, Row, T, kp, type Tone } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { GameIcon } from '@/components/ui/GameIcon';
import { SETUP_STEP_XP } from '@/data/onboarding';

export interface ChoiceCardProps {
  selected: boolean;
  onPress: () => void;
  icon: string;
  /** An illustrated icon to show instead of `icon` (components/ui/ArtIcon). */
  art?: ArtName;
  title: string;
  /** One-line description under the title. */
  description?: string;
  /** Muted line under the title, used by the level cards. */
  subtitle?: string;
  /** Small pill next to the title (for example "Popular"). */
  tag?: string;
  /** The icon tile's colour when the card is not chosen (a chosen card's tile is solid blue). */
  tone?: Tone;
  /** Kept for callers that still pass it; the redesign draws the icon tile instead. */
  tile?: { bg: string; color: string };
  /** An exam board's logo, shown on a white tile in place of the icon (white in both themes, as the boards print them). */
  logo?: { source: ImageSource | number; label: string };
  /** Show the "+10 XP" pill on the chosen card. */
  xp?: 'float' | 'inline';
  /** Place in a list: the cards ease in one after another. Leave out for a card that is not part of a list. */
  index?: number;
  children?: ReactNode;
}

/** A tactile radio card (boards "Setup"): an icon tile, the title and a line, and a tick once chosen. */
export function ChoiceCard({ selected, onPress, icon, art, title, description, subtitle, tag, tone = 'blue', logo, xp, index, children }: ChoiceCardProps) {
  const p = kp();
  const card = (
    <KCard
      tight
      sel={selected}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[title, subtitle, description].filter(Boolean).join('. ')}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={{ gap: 10 }}
    >
      <Row gap={12} top={!!description}>
        {logo ? (
          <View style={{ width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', borderWidth: 2, borderColor: selected ? '#3d5afe' : p.line, overflow: 'hidden' }}>
            <Image source={logo.source} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityLabel={logo.label} />
          </View>
        ) : art ? (
          <ArtIcon name={art} size={56} />
        ) : selected ? (
          <Ico size="lg" icon={icon} fill="blue" iconSize={28} />
        ) : (
          <Ico size="lg" icon={icon} tone={tone} iconSize={28} />
        )}
        <Col gap={2} f1>
          <Row gap={8} wrap>
            <T k={subtitle ? 'h3' : 'b'} w="900">
              {title}
            </T>
            {tag ? <KPill upper tone="orange" label={tag} /> : null}
            {selected && xp ? (
              <Pop>
                <KPill xp icon="bolt" label={`+${SETUP_STEP_XP} XP`} />
              </Pop>
            ) : null}
          </Row>
          {subtitle ? (
            <T k="sm" color={p.sub}>
              {subtitle}
            </T>
          ) : null}
          {description ? (
            <T k="sm" color={p.sub}>
              {description}
            </T>
          ) : null}
        </Col>
        {selected ? <GameIcon name="check_circle" size={24} /> : <Ms name="radio_button_unchecked" color={p.mute} />}
      </Row>
      {children ? <View>{children}</View> : null}
    </KCard>
  );
  return index === undefined ? card : <Rise delay={index * 70}>{card}</Rise>;
}

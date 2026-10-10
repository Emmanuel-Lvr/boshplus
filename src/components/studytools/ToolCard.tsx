import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { PressScale } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import type { ToolInfo } from '@/studytools/tools';
import { colors, game } from '@/theme';

import { accentColors } from './accents';

export function ToolCard({
  tool,
  meta,
  favorite,
  fresh = false,
  onOpen,
  onToggleFavorite,
}: {
  tool: ToolInfo;
  /** One true fact about the tool ("118 elements", "59 formulas"), shown at the foot of the card. */
  meta: string;
  favorite: boolean;
  /** Not opened yet: opening it is a discovery for the Lab, so it says so. */
  fresh?: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
}) {
  const { bg, fg } = accentColors(tool.accent);
  return (
    <View className="relative flex-1">
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={`${tool.title}. ${tool.description} ${meta}.${fresh ? ' Not opened yet.' : ''}`}
        onPress={() => {
          haptic.tap();
          onOpen();
        }}
        scaleTo={0.96}
        containerStyle={{ flex: 1 }}
        style={{ flex: 1 }}
      >
        <View className="flex-1 overflow-hidden rounded-2xl bg-surface-container-lowest" style={{ minHeight: 196, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          {/* A band of the tool's own colour, so each tool is recognisable before it is read. */}
          <View style={{ height: 5, backgroundColor: fg, opacity: 0.85 }} />
          <View className="flex-1 gap-space-sm p-space-md">
            <View className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: bg }}>
              <Icon name={tool.icon} size={28} color={fg} />
            </View>
            <View className="gap-1">
              <Text variant="headline-sm" style={{ fontSize: 16, lineHeight: 21 }}>
                {tool.title}
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {tool.description}
              </Text>
            </View>
            <View className="mt-auto flex-row items-center justify-between pt-1">
              <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: bg }}>
                <Text variant="label-sm" weight="800" style={{ color: fg }}>
                  {meta}
                </Text>
              </View>
              {fresh ? (
                <View className="flex-row items-center gap-0.5 rounded-full px-2 py-0.5" style={{ backgroundColor: 'rgba(255,201,60,0.35)' }}>
                  <Icon name="bolt" size={13} color={game['yellow-edge']} />
                  <Text variant="label-sm" weight="900" style={{ color: game.ink, fontSize: 10.5 }}>
                    New
                  </Text>
                </View>
              ) : (
                <Icon name="arrow_forward" size={18} color={colors['on-surface-variant']} />
              )}
            </View>
          </View>
        </View>
      </PressScale>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={favorite ? `Remove ${tool.title} from favourites` : `Add ${tool.title} to favourites`}
        accessibilityState={{ selected: favorite }}
        onPress={() => {
          haptic.select();
          onToggleFavorite();
        }}
        hitSlop={6}
        className="absolute right-1 top-2 h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: favorite ? 'rgba(255,201,60,0.28)' : 'transparent' }}
      >
        <Icon name="star" size={22} color={favorite ? game.yellow : colors['on-surface-variant']} />
      </Pressable>
    </View>
  );
}

/** A compact tile for the Favourites and Recently used rows. */
export function ToolChip({ tool, onOpen }: { tool: ToolInfo; onOpen: () => void }) {
  const { bg, fg } = accentColors(tool.accent);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${tool.title}`}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      className="min-h-[48px] flex-row items-center gap-2 rounded-2xl bg-surface-container-lowest py-1.5 pl-1.5 pr-3.5"
      style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: bg }}>
        <Icon name={tool.icon} size={20} color={fg} />
      </View>
      <Text variant="label-md" weight="800" numberOfLines={1}>
        {tool.title}
      </Text>
    </Pressable>
  );
}

/** "Continue where you left off": the tool used last, as a wide card with one clear action. */
export function ResumeCard({ tool, meta, onOpen }: { tool: ToolInfo; meta: string; onOpen: () => void }) {
  const { bg, fg } = accentColors(tool.accent);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`Continue where you left off: ${tool.title}`}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      scaleTo={0.98}
    >
      <View className="flex-row items-center gap-space-sm rounded-2xl p-space-sm pr-space-md" style={{ backgroundColor: bg }}>
        <View className="h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: colors['surface-container-lowest'] }}>
          <Icon name={tool.icon} size={30} color={fg} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider" style={{ color: fg }}>
            Continue
          </Text>
          <Text variant="headline-sm" numberOfLines={2} style={{ color: colors['on-surface'] }}>
            {tool.title}
          </Text>
          <Text variant="body-sm" numberOfLines={1} style={{ color: colors['on-surface-variant'] }}>
            {meta}
          </Text>
        </View>
        <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: fg }}>
          <Icon name="arrow_forward" size={22} color={colors['on-primary']} />
        </View>
      </View>
    </PressScale>
  );
}

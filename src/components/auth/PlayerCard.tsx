import { Image } from 'expo-image';
import { View } from 'react-native';

import { avatarImage } from '@/avatars';
import { gamePicture } from '@/components/ui/GameIcon';
import { PopIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/**
 * The student's player card (canvas board "Sign up: your player card"): their avatar on a gold ring, their name as they
 * type it (a dashed "Your name" until then), their exam and level, and the setup XP waiting on it. After sign-up it shows
 * SAVED; while they type, Ollie greets them by name.
 */
export function PlayerCard({ name, exam, avatar, xp = 0, saved = false, greet = false }: { name: string; exam: string; avatar: string | null; xp?: number; saved?: boolean; greet?: boolean }) {
  const shown = name.trim().split(/\s+/)[0] ?? '';
  const said = `Your player card: ${shown || 'no name yet'}, ${exam}, level 1${xp > 0 && !saved ? `, ${xp} XP waiting` : ''}${saved ? ', saved' : ''}`;
  return (
    <View accessible accessibilityLabel={said} className="mt-3" style={{ marginBottom: greet && shown ? 14 : 0 }}>
      <View className="flex-row items-center gap-3.5 rounded-[22px] p-4" style={{ backgroundColor: colors.hero, boxShadow: `0 5px 0 0 ${colors['hero-edge']}` }}>
        <View className="h-[66px] w-[66px] items-center justify-center overflow-hidden rounded-full" style={{ backgroundColor: '#edf2fe', borderWidth: 3, borderColor: '#FFC93C' }}>
          <Image source={avatarImage(avatar)} contentFit="contain" style={{ width: 58, height: 58 }} accessible={false} />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text variant="label-sm" style={{ letterSpacing: 0.8, color: '#FFC93C' }}>
            YOUR PLAYER CARD
          </Text>
          {shown ? (
            <Text variant="headline-md" weight="900" numberOfLines={1} style={{ color: '#ffffff' }}>
              {shown}
            </Text>
          ) : (
            <View className="self-start rounded-lg px-2.5 py-0.5" style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.45)' }}>
              <Text variant="body-lg" weight="900" style={{ color: 'rgba(255,255,255,0.75)' }}>
                Your name
              </Text>
            </View>
          )}
          <Text variant="body-sm" style={{ color: '#c9ceff' }}>
            {`${exam} · Level 1`}
          </Text>
        </View>
        {saved ? (
          <View className="flex-row items-center gap-1 rounded-full py-1 pl-1.5 pr-2.5" style={{ backgroundColor: '#d7f5e6' }}>
            <Image source={gamePicture('check_circle')} contentFit="contain" style={{ width: 18, height: 18 }} accessible={false} />
            <Text variant="label-sm" weight="900" style={{ color: '#04694b' }}>
              SAVED
            </Text>
          </View>
        ) : null}
      </View>
      {xp > 0 && !saved ? (
        <View className="absolute flex-row items-center gap-1 rounded-full py-1 pl-1.5 pr-2.5" style={{ right: 12, top: -12, backgroundColor: '#FFC93C', boxShadow: '0 3px 0 0 #DDA312' }}>
          <Image source={gamePicture('bolt')} contentFit="contain" style={{ width: 20, height: 20 }} accessible={false} />
          <Text variant="label-sm" weight="900" style={{ color: '#14142b' }}>
            {`+${xp} XP WAITING`}
          </Text>
        </View>
      ) : null}
      {greet && shown ? (
        <PopIn style={{ position: 'absolute', right: 14, bottom: -14 }}>
          <View className="rounded-2xl bg-surface-container-lowest px-3 py-1.5" style={{ borderBottomRightRadius: 4, boxShadow: `0 3px 0 0 ${colors['surface-container-highest']}` }}>
            <Text variant="label-md" weight="800" numberOfLines={1}>
              {`Nice to meet you, ${shown}!`}
            </Text>
          </View>
        </PopIn>
      ) : null}
    </View>
  );
}

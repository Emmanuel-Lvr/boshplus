import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSubject, pathInfo } from '@/academic';
import { images } from '@/assets';
import { accountsEnabled } from '@/auth/config';
import { InfoCard } from '@/components/auth/AuthScreen';
import { PlayerCard } from '@/components/auth/PlayerCard';
import { SetupDoneMoment } from '@/components/moments/SetupDone';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { gamePicture } from '@/components/ui/GameIcon';
import { Float, PopIn } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { useAcademicProfile } from '@/store/academic';
import { useStreak, useUserStore } from '@/store/user';
import { colors } from '@/theme';

/**
 * "You’re in!" (canvas board "You’re in: claim your reward"): right after sign-up, the setup quest is complete. The player
 * card shows SAVED, the setup XP is paid as a gold coin, and one button goes to the first lesson.
 */
export default function YouAreInScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { xp: xpParam } = useLocalSearchParams<{ xp?: string }>();
  const xp = Math.max(0, Math.round(Number(xpParam) || 0));
  const name = useUserStore((s) => s.name);
  const avatar = useUserStore((s) => s.avatar);
  const streak = useStreak();
  const profile = useAcademicProfile();
  const first = name && name !== 'Student' ? name : '';
  const t = useT();
  // The setup answers seal into a plan card first (canvas "BoshPlus app animations", board 11), then this screen shows.
  const [moment, setMoment] = useState(true);
  const [now] = useState(() => Date.now());
  const plan = useMemo(() => {
    const short = pathInfo(profile.path).short;
    const names = profile.subjects.map((id) => getSubject(id)?.name ?? id);
    const subjectsLine = names.length > 3 ? `${names.slice(0, 3).join(' · ')} +${names.length - 3}` : names.join(' · ');
    const days = profile.examDate ? Math.ceil((Date.parse(profile.examDate) - now) / 86_400_000) : NaN;
    const third = days > 0 ? t('mo.setup.exam', { n: days }) : profile.studyGoal ? t('mo.setup.goal', { n: profile.studyGoal }) : null;
    const answers = [short, subjectsLine, third].filter((a): a is string => !!a);
    const subjectsRow = names.length === 0 ? null : names.length === 1 ? t('mo.setup.subject') : t('mo.setup.subjects', { n: names.length });
    const rows = [short, subjectsRow, third].filter((a): a is string => !!a);
    return { answers, rows };
  }, [profile, t, now]);

  return (
    <View className="flex-1 bg-surface">
      {moment ? null : <ConfettiRain count={28} bursts={3} />}
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 16) + 16, paddingHorizontal: 20 }} showsVerticalScrollIndicator={false}>
        <View className="w-full max-w-md flex-1 gap-3.5 self-center">
          <View className="items-center gap-1">
            <Float amplitude={6} tilt={0} duration={3000}>
              <Image source={images.celebrate} contentFit="contain" style={{ width: 170, height: 170 }} accessibilityLabel="Professor Ollie jumping for joy" />
            </Float>
            <Text variant="label-sm" style={{ letterSpacing: 0.8, color: '#16803C' }}>
              SETUP QUEST COMPLETE
            </Text>
            <Text variant="headline-lg-mobile" weight="900" className="text-center" style={{ fontSize: 30, lineHeight: 36 }} accessibilityRole="header">
              {first ? `You’re In, ${first}!` : 'You’re In!'}
            </Text>
            <Text variant="body-md" className="text-center text-on-surface-variant">
              {accountsEnabled ? 'Your card is saved. Log in on any phone and it comes back with you.' : 'Your card is saved on this phone.'}
            </Text>
          </View>

          <PlayerCard name={first} exam={pathInfo(profile.path).short} avatar={avatar} saved />

          {xp > 0 ? (
            <PopIn delay={300}>
              <View accessible accessibilityLabel={`Your welcome reward: ${xp} XP`} className="flex-row items-center gap-3.5 rounded-[20px] px-4 py-3.5" style={{ backgroundColor: 'rgba(255,201,60,0.2)', boxShadow: '0 4px 0 0 rgba(221,163,18,0.35)' }}>
                <View className="h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: '#FFC93C', boxShadow: '0 4px 0 0 #DDA312' }}>
                  <Image source={gamePicture('bolt')} contentFit="contain" style={{ width: 40, height: 40 }} accessible={false} />
                </View>
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text variant="label-sm" style={{ letterSpacing: 0.8, color: colors['on-secondary-container'] }}>
                    YOUR WELCOME REWARD
                  </Text>
                  <Text variant="display-hero" weight="900" style={{ fontSize: 28, lineHeight: 32, color: colors['on-secondary-container'] }}>
                    {`+${xp} XP`}
                  </Text>
                  <Text variant="body-sm" style={{ color: colors['on-secondary-container'] }}>
                    Earned while you set up. It’s yours now.
                  </Text>
                </View>
              </View>
            </PopIn>
          ) : null}

          {streak === 0 ? <InfoCard picture={gamePicture('local_fire_department') ?? 0} title="Day 1 of your streak" body="starts with your first lesson." /> : null}

          <View className="mt-auto pt-4">
            <TactileButton label="Go to my first lesson" trailingIcon="arrow_forward" labelWeight="900" onPress={() => router.replace('/(tabs)/learn')} />
          </View>
        </View>
      </ScrollView>
      {moment ? <SetupDoneMoment answers={plan.answers} rows={plan.rows} onDone={() => setMoment(false)} /> : null}
    </View>
  );
}

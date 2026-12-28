import { Image } from 'expo-image';
import { View } from 'react-native';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { avatarImage } from '@/avatars';
import { K, Ms, T } from '@/components/kit';
import { Moves } from '@/components/onboarding/introMotion';
import { CARD_W } from '@/components/setup/SetupCard';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { useAcademicStore } from '@/store/academic';
import { useStreak, useUserStore } from '@/store/user';
import { isDark } from '@/theme';

/** One line on the card: filled with what this phone knows, or a dashed space for what the account will bring back. */
function Chip({ label, art, filled }: { label: string; art?: number; filled: boolean }) {
  const dark = isDark();
  if (!filled)
    return (
      <View style={{ height: 24, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: dark ? '#4a4566' : '#cfc9e8', justifyContent: 'center' }}>
        <T k="tag" size={11} lh={14} w="800" color={dark ? '#9a94bd' : '#6f6a8c'} maxFontSizeMultiplier={1} style={{ textTransform: 'none', letterSpacing: 0 }}>
          {label}
        </T>
      </View>
    );
  return (
    <View style={{ height: 24, paddingLeft: art ? 4 : 9, paddingRight: 8, borderRadius: 12, backgroundColor: dark ? 'rgba(124,77,255,0.25)' : '#f1ecff', flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
      {art ? <Image source={art} contentFit="contain" style={{ width: 18, height: 18 }} /> : null}
      <T k="tag" size={11} lh={14} w="900" color={dark ? '#d9ccff' : '#3b1fa8'} numberOfLines={1} maxFontSizeMultiplier={1} style={{ flexShrink: 1, textTransform: 'none', letterSpacing: 0 }}>
        {label}
      </T>
    </View>
  );
}

/**
 * Log-in's player card: the same card the setup flow fills in, shown locked. It carries what this phone already knows
 * (picture, name, exam, streak, XP) and dashed spaces for the rest. The padlock wiggles while logging in.
 */
export function LoginCard({ busy, open = false }: { busy: boolean; /** Logged in: the card reads UNLOCKED and the padlock falls away. */ open?: boolean }) {
  const t = useT();
  const dark = isDark();
  const streak = useStreak();
  const known = useUserStore((s) => !!s.email);
  const name = useUserStore((s) => (s.email && s.name !== 'Student' ? s.name : ''));
  const avatar = useUserStore((s) => s.avatar);
  const xp = useUserStore((s) => s.totalXp);
  const path = useAcademicStore((s) => s.profile?.path ?? null);
  const exam = path ? pathInfo(path).short : null;

  const card = (
    <View accessible accessibilityLabel={[t(open ? 'auth.hero.cardOpen' : 'login.card.said'), name, exam].filter(Boolean).join(', ')} style={{ width: CARD_W, borderRadius: 22, backgroundColor: dark ? '#221d3b' : '#ffffff', boxShadow: '0 16px 34px rgba(40,20,120,0.16)', overflow: 'hidden' }}>
      <View style={{ height: 34, backgroundColor: K.violet, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12 }}>
        <Image source={images.logo} contentFit="cover" style={{ width: 20, height: 20, borderRadius: 6 }} />
        <T k="tag" size={11} lh={14} w="900" color="#ffffff" maxFontSizeMultiplier={1} style={{ flex: 1, letterSpacing: 1.4 }}>
          {t('setup.card.title')}
        </T>
        <T k="tag" size={11} lh={14} w="900" color="#ffffff" maxFontSizeMultiplier={1} style={{ letterSpacing: 0.8 }}>
          {open ? t('auth.hero.unlocked') : busy ? t('login.card.opening') : t('login.card.locked')}
        </T>
      </View>

      <View style={{ padding: 12, flexDirection: 'row', gap: 12 }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, overflow: 'hidden', backgroundColor: dark ? '#2d2750' : '#f4f1fd', borderWidth: avatar ? 3 : 2, borderStyle: avatar ? 'solid' : 'dashed', borderColor: avatar ? '#ffffff' : '#cfc9e8', alignItems: 'center', justifyContent: 'center' }}>
          {avatar ? <Image source={avatarImage(avatar)} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <Ms name="person" size={28} color="#9a94bd" />}
        </View>

        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <View style={{ height: 22, flexDirection: 'row', alignItems: 'center' }}>
            {name ? (
              <T k="h3" size={18} lh={22} w="900" numberOfLines={1} maxFontSizeMultiplier={1}>
                {name}
              </T>
            ) : (
              <>
                <View style={{ height: 12, width: 92, borderRadius: 6, backgroundColor: dark ? '#3a3460' : '#ece8f7' }} />
                <T k="tag" size={11} lh={14} w="800" color="#6f6a8c" maxFontSizeMultiplier={1} style={{ marginLeft: 6, textTransform: 'none', letterSpacing: 0 }}>
                  {t('setup.card.name')}
                </T>
              </>
            )}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            <Chip filled={!!exam} label={exam ?? t('setup.card.exam')} art={exam && path ? ICON_ART[path === 'HND' ? 'path-hnd' : path === 'BTS' ? 'path-bts' : 'path-gce'] : undefined} />
            <Chip filled={known && streak > 0} label={known && streak > 0 ? t('login.card.streak', { n: streak }) : t('login.card.yourStreak')} art={ICON_ART['ui-streak']} />
            <Chip filled={known && xp > 0} label={known && xp > 0 ? `${xp} XP` : t('login.card.yourXp')} art={ICON_ART['ui-xp']} />
          </View>
        </View>
      </View>

      {/* A light sweeps over the card as it settles. */}
      <Moves frames={{ x: [-120, 360] }} duration={1100} delay={1150} pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: 80, backgroundColor: 'rgba(255,255,255,0.35)' }} />
    </View>
  );

  return (
    <Moves frames={{ rotateX: [58, -9, 3, 0], rotateY: [-24, 5, -2, 0], y: [-70, 4, 0, 0], scale: [0.8, 1.02, 1, 1], opacity: [0, 1, 1, 1] }} at={[0, 0.55, 0.78, 1]} perspective={800} duration={950} delay={200}>
      {/* Idle float snapped to whole pixels, so the card's text stays sharp. */}
      <Moves frames={{ y: [0, -5, 0] }} duration={3600} delay={1400} loop ease="inOut" snap>
        {card}
        {/* The padlock hanging off the card's corner: drops in, then wiggles while the account opens. */}
        <Moves frames={{ y: [-30, 4, 0], opacity: [0, 1, 1] }} at={[0, 0.7, 1]} duration={600} delay={900} pointerEvents="none" style={{ position: 'absolute', left: -12, bottom: -18 }}>
          {open ? (
            // Unlocked: the padlock shivers, its shackle springs, and it tumbles off the card.
            <Moves frames={{ rotate: [0, -12, 10, -6, -28, 80], y: [0, 0, 0, -12, -18, 150], x: [0, 0, 0, -4, -10, -30], opacity: [1, 1, 1, 1, 1, 0] }} at={[0, 0.12, 0.24, 0.4, 0.5, 1]} duration={1300} delay={1300} origin="top">
              <Image source={ICON_ART['icon-unlocked']} contentFit="contain" style={{ width: 52, height: 52 }} accessible={false} />
            </Moves>
          ) : (
            <Moves key={busy ? 'busy' : 'still'} frames={busy ? { rotate: [0, -14, 12, -8, 0] } : { rotate: [0, 0] }} duration={700} loop={busy} ease="inOut" origin="top">
              <Image source={ICON_ART['ui-lock']} contentFit="contain" style={{ width: 52, height: 52 }} accessible={false} />
            </Moves>
          )}
        </Moves>
      </Moves>
    </Moves>
  );
}

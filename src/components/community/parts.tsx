import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Pressable, View } from 'react-native';

import Animated from 'react-native-reanimated';

import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { signInAgain } from '@/auth/reauth';
import { Btn, IconBtn, KCard, KPill, Ms, Row, T, kp } from '@/components/kit';
import { MascotImage } from '@/components/ollie/MascotImage';
import { Pulse, usePop } from '@/components/ui/motion';
import { avatarFor, initialsOf } from '@/community/format';
import { topicLook } from '@/community/topics';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { playEvent } from '@/lib/sounds';

/** A round picture made of the student's initials (the forum and the league know names, not pictures). */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const { bg, fg } = avatarFor(name);
  return (
    <View style={{ width: size, height: size, borderRadius: 999, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <T k={size >= 40 ? 'h3' : 'lbl'} color={fg} size={size >= 40 ? Math.round(size * 0.4) : undefined} lh={size >= 40 ? Math.round(size * 0.5) : undefined}>
        {initialsOf(name)}
      </T>
    </View>
  );
}

/** "Lv 9" in the forum's old style; kept for other screens. */
export function LevelBadge({ level }: { level: number }) {
  return <KPill fill="gold" label={`Lv ${level}`} />;
}

/** The topic of a post as a coloured pill, in capitals. */
export function TopicTag({ topic }: { topic: string }) {
  const look = topicLook(topic);
  return <KPill bg={look.bg} fg={look.fg} art={subjectArt(topic)} label={look.label} upper style={{ alignSelf: 'flex-start', maxWidth: '100%' }} />;
}

/** Solved (green, with a tick) or still open. */
export function StatusBadge({ solved }: { solved: boolean }) {
  const t = useT();
  return solved ? <KPill tone="mint" icon="check_circle" label={t('forum.solved')} upper /> : <KPill label={t('forum.open')} upper />;
}

/** The like button: a heart and a count, 44 px high. The heart swells each time it is tapped. */
export function LikeButton({ liked, count, onPress, label }: { liked: boolean; count: number; onPress: () => void; label: string }) {
  const t = useT();
  const p = kp();
  const pop = usePop(liked);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: liked }}
      accessibilityLabel={`${label}: ${t(count === 1 ? 'forum.likes.one' : 'forum.likes.other', { n: count })}`}
      onPress={onPress}
      hitSlop={4}
      style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}
    >
      <Animated.View style={pop}>
        <Row gap={4}>
          <Ms name="favorite" size={20} color={liked ? '#FF4D6D' : p.sub} fill={liked} />
          <T k="sm" w="700" color={liked ? '#FF4D6D' : p.sub}>
            {count}
          </T>
        </Row>
      </Animated.View>
    </Pressable>
  );
}

/** A loading placeholder shaped like a post card. */
export function PostSkeleton() {
  const p = kp();
  const bar = (w: number | string, h = 12) => <View style={{ width: w as number, height: h, borderRadius: 6, backgroundColor: p.track }} />;
  return (
    <Pulse>
      <KCard style={{ gap: 12 }}>
        <Row gap={10}>
          <View style={{ width: 32, height: 32, borderRadius: 999, backgroundColor: p.track }} />
          <View style={{ gap: 6 }}>
            {bar(110)}
            {bar(80)}
          </View>
        </Row>
        {bar('80%', 16)}
        {bar('100%')}
        {bar('66%')}
      </KCard>
    </Pulse>
  );
}

/**
 * What to show when the forum cannot be reached or is not set up, with a way to try again. When the login has expired
 * (`onSignIn`), signing in again is offered next to it, since retrying alone would fail the same way.
 */
export function ForumProblem({ message, onRetry, onSignIn, offline = false }: { message: string; onRetry?: () => void; onSignIn?: () => void; offline?: boolean }) {
  const t = useT();
  const p = kp();
  return (
    <KCard flat style={{ alignItems: 'center', gap: 8 }}>
      {offline ? <MascotImage source={images.offline} contentFit="contain" style={{ width: 130, height: 124 }} accessibilityLabel="Ollie, with no connection" /> : <Ms name={onSignIn ? 'lock_clock' : 'cloud_off'} size={32} color={p.mute} />}
      <T k="b" center color={p.sub}>
        {message}
      </T>
      {onRetry || onSignIn ? (
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 4 }}>
          {onSignIn ? <Btn label={t('community.signInAgain')} icon="login" onPress={onSignIn} /> : null}
          {onRetry ? <Btn tone={onSignIn ? 'soft' : 'primary'} label={t('community.tryAgain')} icon="refresh" onPress={onRetry} /> : null}
        </View>
      ) : null}
    </KCard>
  );
}

/** Board "Community", signed out: an invitation to join instead of an error, with one way in. */
export function SignInInvite({ onSignIn }: { onSignIn: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <KCard style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <ArtIcon name="room-join" size={72} />
        <View style={{ flex: 1, gap: 4 }}>
          <T k="h3" accessibilityRole="header">
            {t('community.inviteTitle')}
          </T>
          <T k="sm" color={p.sub}>
            {t('community.inviteBody')}
          </T>
        </View>
      </View>
      <Btn label={t('community.inviteCta')} onPress={onSignIn} />
    </KCard>
  );
}

/** Signs in again after the login expired; says so if even that fails (no connection). */
export function useReauth() {
  const t = useT();
  return () =>
    void signInAgain().catch(() => {
      Alert.alert(t('community.signInAgain'), t('community.signInFailed'));
    });
}

/** The content of a `Screen` header on a page opened from the forum: a back arrow, the title, and optional buttons at the right. */
export function BackBar({ title, right, close }: { title: string; right?: ReactNode; close?: boolean }) {
  const router = useRouter();
  const t = useT();
  return (
    <>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <IconBtn
          icon={close ? 'close' : 'arrow_back'}
          label={t('community.back')}
          onPress={() => {
            playEvent(close ? 'sheet.close' : 'nav.back');
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
        />
        <T k="h3" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </T>
      </View>
      {right}
    </>
  );
}

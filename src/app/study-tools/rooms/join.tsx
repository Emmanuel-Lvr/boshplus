import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { ToolScreen } from '@/components/studytools/parts';
import { OllieLine, StatusTag, difficultyLabel, levelLabel, topicLabel } from '@/components/rooms/RoomUi';
import { Icon } from '@/components/ui/Icon';
import { PopIn, useShake } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { subjectName } from '@/rooms/quiz/bank';
import { errorText, quizRoomApi, QuizRoomError } from '@/rooms/quiz/api';
import { parseRoomCode } from '@/rooms/quiz/rules';
import { sharedCountry } from '@/rooms/quiz/store';
import type { RoomPeek } from '@/rooms/quiz/types';
import { colors, FONT_SCALE_CAP } from '@/theme';

const ALPHABET = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;

/**
 * Join with a code: four characters after BOSH-, typed or pasted any way. The room is looked up as soon as the code is
 * complete, so a wrong, ended, full or locked room is said before pressing anything; a password is asked only when the
 * room has one. A room with host approval sends the student to its lobby, where they wait to be let in.
 */
export default function JoinWithCode() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const [body, setBody] = useState(() => (parseRoomCode(params.code)?.slice(5) ?? ''));
  // The answer about the code typed: kept with the code it is for, so a newer code never shows an older room.
  const [looked, setLooked] = useState<{ code: string; peek: RoomPeek | null; problem: string | null } | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const input = useRef<TextInputInstance>(null);
  const code = body.length === 4 ? `BOSH-${body}` : null;
  const current = code && looked?.code === code ? looked : null;
  const peek = current?.peek ?? null;
  const looking = code !== null && current === null;
  const error = joinError ?? current?.problem ?? null;
  const shake = useShake(error !== null);

  const onType = (raw: string) => {
    // A pasted "bosh-7k9p", "BOSH 7K9P" or "7k9p" all land as 7K9P.
    const upper = raw.toUpperCase().replace(/^\s*BOSH[\s-]*/, '');
    setBody(upper.replace(ALPHABET, '').slice(0, 4));
    setJoinError(null);
  };

  useEffect(() => {
    if (!code) return undefined;
    let stale = false;
    quizRoomApi.peek(code).then(
      (p) => {
        if (stale) return;
        const problem = p.expired ? errorText('expired') : p.locked && !p.member ? errorText('locked') : p.players >= p.maxPlayers && p.status === 'waiting' && !p.member ? errorText('full') : null;
        setLooked({ code, peek: p, problem });
      },
      (e) => {
        if (stale) return;
        haptic.error();
        setLooked({ code, peek: null, problem: e instanceof QuizRoomError ? e.message : t('qr.err.generic') });
      },
    );
    return () => {
      stale = true;
    };
  }, [code, t]);

  const join = async () => {
    if (!code || busy) return;
    setBusy(true);
    setJoinError(null);
    try {
      const a = await quizRoomApi.join({ code }, { password: password || undefined, country: sharedCountry() });
      haptic.success();
      router.replace(`/study-tools/rooms/${a.state.room.id}` as never);
    } catch (e) {
      haptic.error();
      setJoinError(e instanceof QuizRoomError ? e.message : t('qr.err.generic'));
    } finally {
      setBusy(false);
    }
  };

  const blocked = !!peek && !peek.member && (peek.expired || peek.locked);
  const needsPassword = !!peek && peek.hasPassword && !peek.member;
  return (
    <ToolScreen title={t('qr.joinCode')} tool="room" fallback="/study-tools/rooms">
      <View className="gap-space-lg px-gutter pb-space-xl">
        <View className="items-center gap-1.5 pt-space-sm">
          <View className="h-16 w-16 items-center justify-center rounded-3xl" style={{ backgroundColor: '#DCF7E6' }}>
            <Icon name="key" size={36} color="#15803d" />
          </View>
          <Text variant="headline-sm" className="text-center" accessibilityRole="header">
            {t('qr.enterCode')}
          </Text>
          <Text variant="body-md" className="text-center text-on-surface-variant">
            {t('qr.enterCodeBody')}
          </Text>
        </View>

        <Animated.View style={shake}>
          <Pressable accessibilityRole="none" onPress={() => input.current?.focus()} className="flex-row items-center justify-center gap-1.5">
            <Text variant="headline-sm" weight="900" className="text-on-surface-variant" style={{ letterSpacing: 2 }}>
              BOSH –
            </Text>
            {[0, 1, 2, 3].map((i) => {
              const ch = body[i] ?? '';
              const active = i === body.length;
              return (
                <View
                  key={i}
                  className="h-16 w-12 items-center justify-center rounded-2xl bg-surface-container-lowest"
                  style={{ borderWidth: 2, borderColor: ch || active ? colors['primary-container'] : colors['outline-variant'], boxShadow: `0 3px 0 0 ${ch || active ? colors['primary-container'] : colors['outline-variant']}` }}
                >
                  <Text weight="900" style={{ fontSize: 28, lineHeight: 34 }} maxFontSizeMultiplier={1.1}>
                    {ch}
                  </Text>
                </View>
              );
            })}
          </Pressable>
        </Animated.View>
        {/* One real input under the boxes: typing, pasting and screen readers all use it. */}
        <TextInput
          ref={input}
          value={body}
          onChangeText={onType}
          autoFocus={!params.code}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={14}
          accessibilityLabel={t('qr.codeA11y')}
          maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          textContentType="oneTimeCode"
          style={{ height: 48, borderRadius: 14, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors['on-surface'], backgroundColor: colors['surface-container'] }}
          placeholder={t('qr.codePlaceholder')}
          placeholderTextColor={colors.outline}
        />

        {looking ? (
          <Text variant="body-sm" className="text-center text-on-surface-variant" accessibilityLiveRegion="polite">
            {t('qr.lookingUp')}
          </Text>
        ) : null}

        {peek ? (
          <PopIn>
            <View className="gap-2 rounded-3xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'], boxShadow: `0 4px 0 0 ${colors['outline-variant']}` }}>
              <View className="flex-row items-start gap-space-sm">
                <Icon name={peek.hasPassword ? 'lock' : 'meeting_room'} size={24} color={colors.tertiary} />
                <View className="min-w-0 flex-1">
                  <Text variant="body-lg" weight="900">
                    {peek.name}
                  </Text>
                  <Text variant="label-md" className="text-on-surface-variant">
                    {[levelLabel(peek.level), subjectName(peek.subject), topicLabel(t, peek.topic), difficultyLabel(t, peek.difficulty)].join(' · ')}
                  </Text>
                  <Text variant="label-md" className="text-on-surface-variant">
                    {t('qr.hostedBy', { name: peek.hostName })} · {t('qr.playersOf', { n: peek.players, max: peek.maxPlayers })}
                  </Text>
                </View>
                <StatusTag status={peek.status} />
              </View>
              {needsPassword ? (
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder={t('qr.roomPassword')}
                  placeholderTextColor={colors.outline}
                  accessibilityLabel={t('qr.roomPassword')}
                  maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                  onSubmitEditing={join}
                  style={{ minHeight: 52, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, fontWeight: '700', color: colors['on-surface'], backgroundColor: colors.surface, borderWidth: 2, borderColor: colors['outline-variant'] }}
                />
              ) : null}
              {peek.approval && !peek.member ? <OllieLine text={t('qr.approvalNote', { name: peek.hostName })} /> : null}
              {peek.status !== 'waiting' && !peek.expired ? <OllieLine text={t('qr.lateNote')} /> : null}
            </View>
          </PopIn>
        ) : null}

        {error ? (
          <View accessibilityRole="alert" className="flex-row items-start gap-2 rounded-2xl p-space-sm" style={{ backgroundColor: colors['error-container'] }}>
            <Icon name="error" size={20} color={colors.error} />
            <Text variant="body-sm" weight="700" className="flex-1" style={{ color: colors['on-error-container'] }}>
              {error}
            </Text>
          </View>
        ) : null}

        <TactileButton
          label={busy ? t('qr.joining') : peek?.member ? t('qr.backToRoom') : t('qr.joinRoom')}
          leadingIcon="login"
          disabled={!code || busy || looking || blocked || (needsPassword && !password)}
          onPress={join}
        />
        <Pressable accessibilityRole="link" onPress={() => router.push('/study-tools/room' as never)} className="min-h-[48px] items-center justify-center">
          <Text variant="label-md" weight="900" style={{ color: colors.primary }}>
            {t('qr.focusCodeLink')}
          </Text>
        </Pressable>
      </View>
    </ToolScreen>
  );
}

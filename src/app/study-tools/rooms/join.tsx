import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import Animated, { ZoomIn, useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';

import { Btn, Field, LinkBtn, Row, T, kp } from '@/components/kit';
import { useGlide } from '@/components/room/glide';
import { SoftBtn } from '@/components/room/PanelParts';
import { OllieLine, RoomSubjectTile, levelLabel, topicLabel } from '@/components/rooms/RoomUi';
import { GOLD, useStageSize, type StageSize } from '@/components/rooms/stage/look';
import { Says } from '@/components/rooms/stage/parts';
import { Stage } from '@/components/rooms/stage/Stage';
import { StageFrame } from '@/components/rooms/stage/StageFrame';
import { useShake } from '@/components/ui/motion';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { errorText, quizRoomApi, QuizRoomError } from '@/rooms/quiz/api';
import { subjectName } from '@/rooms/quiz/bank';
import { parseRoomCode } from '@/rooms/quiz/rules';
import { sharedCountry } from '@/rooms/quiz/store';
import type { RoomPeek } from '@/rooms/quiz/types';
import { FONT_SCALE_CAP } from '@/theme';

const ALPHABET = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;
const HEIGHT = 430;

/**
 * Join with a code: four characters after BOSH-, typed or pasted any way, stamped on a ticket. The room is looked up as soon
 * as the code is complete, so a wrong, ended, full or locked room is said before pressing anything; a password is asked only
 * when the room has one. A room with host approval sends the student to its stage, where they wait to be let in.
 */
export default function JoinWithCode() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const [body, setBody] = useState(() => parseRoomCode(params.code)?.slice(5) ?? '');
  // The answer about the code typed: kept with the code it is for, so a newer code never shows an older room.
  const [looked, setLooked] = useState<{ code: string; peek: RoomPeek | null; problem: string | null } | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const code = body.length === 4 ? `BOSH-${body}` : null;
  const current = code && looked?.code === code ? looked : null;
  const peek = current?.peek ?? null;
  const looking = code !== null && current === null;
  const error = joinError ?? current?.problem ?? null;
  const size = useStageSize(HEIGHT);
  const keyboard = useKeyboardHeight() > 0;
  const lift = 150 * size.k;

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
        if (problem) return haptic.error();
        haptic.success();
        playSound('reward');
        // The whole ticket shows, unless there is a password to type.
        if (!p.hasPassword || p.member) Keyboard.dismiss();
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

  const paste = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (text) onType(text);
    } catch {
      // Nothing to paste, or the phone said no: the field is still there to type in.
    }
  };

  const blocked = !!peek && !peek.member && (peek.expired || peek.locked);
  const needsPassword = !!peek && peek.hasPassword && !peek.member;
  const off = !code || busy || looking || !peek || blocked || (needsPassword && !password);
  const good = !!peek && !error;
  const p = kp();
  return (
    <StageFrame
      title={t('qr.joinCode')}
      backLabel={t('qr.back')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/study-tools/rooms' as never))}
      lift={lift}
      stage={
        <Stage size={size} floor={50}>
          <Ticket size={size} body={body} peek={blocked ? null : peek} torn={good} bad={error !== null && !joinError} down={keyboard ? lift - 44 * size.k : 0} />
        </Stage>
      }
      footer={<Btn tone="gold" label={busy ? t('qr.joining') : peek?.member ? t('qr.backToRoom') : t('qr.joinRoom')} disabled={off} onPress={join} />}
    >
      {looking ? <Says title={t('qr.lookingUp')} sub=" " /> : error ? <Says title={t(joinError || peek ? 'qr.cannotEnter' : 'qr.codeFail')} sub={error} /> : good ? <Says title={t('qr.rightPlace')} sub={peek.approval && !peek.member ? t('qr.approvalNote', { name: peek.hostName }) : t('qr.standReady')} /> : <Says title={t('qr.enterCode')} sub={t('qr.enterCodeBody')} />}
      <T size={15} lh={20} w="900" style={{ marginTop: 16, marginBottom: 7 }}>
        {t('qr.codeLabel')}
      </T>
      <TextInput
        value={body ? `BOSH-${body}` : ''}
        onChangeText={onType}
        autoFocus={!params.code}
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        maxLength={14}
        accessibilityLabel={t('qr.codeA11y')}
        maxFontSizeMultiplier={FONT_SCALE_CAP.input}
        placeholder="BOSH-7K9P"
        placeholderTextColor={p.field}
        style={{ height: 54, borderRadius: 16, borderWidth: 2, borderColor: error ? '#ff4d6d' : '#7c4dff', backgroundColor: p.card, paddingHorizontal: 16, fontWeight: '900', fontSize: 20, letterSpacing: 1.5, color: p.text }}
      />
      {needsPassword ? (
        <View style={{ marginTop: 12 }}>
          <Field value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder={t('qr.roomPassword')} accessibilityLabel={t('qr.roomPassword')} onSubmitEditing={join} />
        </View>
      ) : null}
      {good && peek.status !== 'waiting' ? (
        <View style={{ marginTop: 12 }}>
          <OllieLine text={t('qr.lateNote')} />
        </View>
      ) : null}
      <Row gap={10} style={{ marginTop: 12 }}>
        <View style={{ flex: 1 }}>
          <SoftBtn icon="content_paste" label={t('qr.paste')} onPress={() => void paste()} />
        </View>
        <View style={{ flex: 1 }}>
          <SoftBtn label={t('qr.exploreInstead')} onPress={() => router.push('/study-tools/rooms/explore' as never)} />
        </View>
      </Row>
      <LinkBtn center label={t('qr.focusCodeLink')} onPress={() => router.push('/study-tools/room' as never)} />
    </StageFrame>
  );
}

/** How wide each printed bar on the ticket's stub is. */
const BARS = [4, 9, 4, 4, 13, 6, 4, 10, 4, 7, 13, 4, 6, 9, 4, 4, 10, 6];

/** The golden ticket: each letter is stamped on as it is typed, a wrong code shakes it, and the right one tears it open. */
function Ticket({ size, body, peek, torn, bad, down }: { size: StageSize; body: string; peek: RoomPeek | null; torn: boolean; bad: boolean; down: number }) {
  const t = useT();
  const calm = useReducedMotion();
  const { k } = size;
  const w = Math.min(size.w - 32, 330 * k);
  const shake = useShake(bad);
  const open = useGlide(torn ? 1 : 0, { ms: 600 });
  const fall = useGlide(down, { ms: 250 });
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: fall.value }] }));
  const upper = useAnimatedStyle(() => ({ transform: [{ translateY: -10 * open.value }, { rotate: `${-3 * open.value}deg` }] }));
  const lower = useAnimatedStyle(() => ({ transform: [{ translateY: 10 * open.value }] }));
  const info = useAnimatedStyle(() => ({ opacity: open.value }));
  const bars = useAnimatedStyle(() => ({ opacity: 1 - open.value }));
  const tile = Math.floor((w - 32 - 10 * k - 9 * 4) / 8);
  const letter = (c: string | undefined, i: number, typed: boolean) => (
    <View key={i} style={{ width: Math.min(tile, 34 * k), height: 44 * k, borderRadius: 9, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
      {c ? (
        <Animated.View key={c} entering={calm || !typed ? undefined : ZoomIn.duration(180)}>
          <T size={22 * k} lh={28 * k} w="900" color={bad && typed ? '#b3123a' : GOLD.ink} maxFontSizeMultiplier={1}>
            {c}
          </T>
        </Animated.View>
      ) : null}
    </View>
  );
  return (
    <Animated.View style={[{ position: 'absolute', left: (size.w - w) / 2, top: size.y(140), width: w, height: 240 * k }, place]}>
      <Animated.View style={[{ flex: 1 }, shake]}>
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 112 * k, height: 124 * k, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, backgroundColor: '#fff6d8', boxShadow: `0 5px 0 0 ${GOLD.lip}` }, lower]}>
          {/* Until the room is known, the stub only has its printed bars. */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 * k }, bars]}>
            {BARS.map((b, i) => (
              <View key={i} style={{ width: b * k, height: 58 * k, borderRadius: 2, backgroundColor: '#ecd48c' }} />
            ))}
          </Animated.View>
          <Animated.View accessibilityLiveRegion="polite" style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }, info]}>
            {peek ? (
              <>
                <RoomSubjectTile subject={peek.subject} locked={peek.hasPassword} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={19} lh={24} w="900" color={GOLD.ink} numberOfLines={1} maxFontSizeMultiplier={1.1}>
                    {peek.name}
                  </T>
                  <T size={14} lh={19} w="700" color={GOLD.ink} numberOfLines={2} maxFontSizeMultiplier={1.1}>
                    {t('qr.hostedLine', { name: peek.hostName, n: peek.players, max: peek.maxPlayers })}
                  </T>
                  <T size={14} lh={19} w="700" color={GOLD.ink} numberOfLines={1} maxFontSizeMultiplier={1.1}>
                    {[subjectName(peek.subject), levelLabel(peek.level), peek.topic ? topicLabel(t, peek.topic) : null].filter(Boolean).join(', ')}
                  </T>
                </View>
              </>
            ) : null}
          </Animated.View>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 112 * k, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: GOLD.bg, alignItems: 'center', transformOrigin: '0% 100%' }, upper]}>
          <T size={15 * k} lh={20 * k} w="900" color={GOLD.ink} maxFontSizeMultiplier={1.1} style={{ marginTop: 14 * k }}>
            {t('qr.ticket')}
          </T>
          <View accessible accessibilityLabel={`${t('qr.codeLabel')}: BOSH-${body}`} style={{ marginTop: 11 * k, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {[...'BOSH'].map((c, i) => letter(c, i, false))}
            <View style={{ width: 10 * k, height: 4, borderRadius: 2, backgroundColor: GOLD.ink }} />
            {[0, 1, 2, 3].map((i) => letter(body[i], i + 4, true))}
          </View>
          <View style={{ position: 'absolute', left: 8, right: 8, bottom: 0, borderBottomWidth: 3, borderStyle: 'dashed', borderColor: '#a97b05' }} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

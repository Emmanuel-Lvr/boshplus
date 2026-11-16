import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { Platform, TextInput, View, type TextInputInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { images } from '@/assets';
import { Bob, Btn, Col, Field, Foot, Ico, K, KCard, KPill, LinkBtn, Ms, Pop, Row, T, kp } from '@/components/kit';
import { OllieLine, StatusTag, difficultyLabel, levelLabel, roomSubjectLook, topicLabel } from '@/components/rooms/RoomUi';
import { ToolScreen } from '@/components/studytools/parts';
import { useShake } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { subjectName } from '@/rooms/quiz/bank';
import { errorText, quizRoomApi, QuizRoomError } from '@/rooms/quiz/api';
import { parseRoomCode } from '@/rooms/quiz/rules';
import { sharedCountry } from '@/rooms/quiz/store';
import type { RoomPeek } from '@/rooms/quiz/types';
import { FONT_SCALE_CAP } from '@/theme';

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
  const p = kp();
  const paste = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (text) onType(text);
    } catch {
      // Nothing to paste, or the phone said no: the field is still there to type in.
    }
  };
  return (
    <ToolScreen
      title={t('qr.joinCode')}
      tool="room"
      fallback="/study-tools/rooms"
      footer={
        <Foot>
          <Btn label={busy ? t('qr.joining') : peek?.member ? t('qr.backToRoom') : t('qr.joinRoom')} tone={!code || busy || looking || blocked || (needsPassword && !password) ? 'off' : 'primary'} disabled={!code || busy || looking || blocked || (needsPassword && !password)} onPress={join} />
        </Foot>
      }
    >
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <Col gap={8} style={{ alignItems: 'center', paddingTop: 8 }}>
          <Bob>
            <Image source={images.friends} contentFit="contain" style={{ width: 240, height: 150 }} accessibilityIgnoresInvertColors />
          </Bob>
          <T k="h1" center accessibilityRole="header">
            {t('qr.enterCode')}
          </T>
          <T k="b" center color={p.sub}>
            {t('qr.enterCodeBody')}
          </T>
        </Col>

        <Col gap={8}>
          <T k="lbl">{t('qr.codeLabel')}</T>
          <Animated.View style={shake}>
            <TextInput
              ref={input}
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
              style={{ height: 72, borderRadius: 16, borderWidth: 2, borderColor: error ? K.rose : K.blue, backgroundColor: p.card, textAlign: 'center', fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontWeight: '900', fontSize: 28, letterSpacing: 4, color: p.text }}
            />
          </Animated.View>
          <Btn sm tone="soft" icon="content_paste" label={t('qr.paste')} onPress={() => void paste()} style={{ alignSelf: 'center', paddingHorizontal: 18 }} />
        </Col>

        {looking ? (
          <T k="sm" center color={p.sub} accessibilityLiveRegion="polite">
            {t('qr.lookingUp')}
          </T>
        ) : null}

        {peek ? (
          <Pop>
            <KCard borderColor={blocked ? undefined : K.mint} lipColor={blocked ? undefined : K.mint} style={{ gap: 10 }}>
              {!blocked ? (
                <Row gap={8} accessibilityRole="text" accessibilityLiveRegion="polite">
                  <Ms name="check_circle" fill size={20} color={p.mintInk} />
                  <T k="tag" color={p.mintInk}>
                    {t('qr.roomFound')}
                  </T>
                </Row>
              ) : null}
              <Row gap={12}>
                <Ico icon={peek.hasPassword ? 'lock' : roomSubjectLook(peek.subject).icon} tone={roomSubjectLook(peek.subject).tone} round />
                <Col f1>
                  <T k="b" w="800" numberOfLines={1}>
                    {peek.name}
                  </T>
                  <T k="sm" color={p.sub} numberOfLines={1}>
                    {t('qr.hostedBy', { name: peek.hostName })}
                  </T>
                </Col>
                <StatusTag status={peek.status} />
              </Row>
              <Row gap={6} wrap>
                <KPill upper tone="blue" label={subjectName(peek.subject)} />
                <KPill upper tone="grey" label={[levelLabel(peek.level), difficultyLabel(t, peek.difficulty)].join(' · ')} />
                {peek.topic ? <KPill upper tone="grey" label={topicLabel(t, peek.topic)} /> : null}
                <KPill upper tone="grey" label={t('qr.playersOf', { n: peek.players, max: peek.maxPlayers })} />
              </Row>
              {needsPassword ? <Field value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder={t('qr.roomPassword')} accessibilityLabel={t('qr.roomPassword')} onSubmitEditing={join} /> : null}
              {peek.approval && !peek.member ? <OllieLine text={t('qr.approvalNote', { name: peek.hostName })} /> : null}
              {peek.status !== 'waiting' && !peek.expired ? <OllieLine text={t('qr.lateNote')} /> : null}
            </KCard>
          </Pop>
        ) : null}

        {error ? (
          <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
            <Ms name="error" fill size={20} color={p.roseInk} />
            <T k="sm" w="700" color={p.roseInk} style={{ flex: 1 }}>
              {error}
            </T>
          </View>
        ) : null}

        <LinkBtn center label={t('qr.focusCodeLink')} onPress={() => router.push('/study-tools/room' as never)} />
      </Col>
    </ToolScreen>
  );
}

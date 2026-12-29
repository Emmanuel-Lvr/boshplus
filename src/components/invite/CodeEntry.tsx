import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { TextInput, View, type TextInputInstance } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { images } from '@/assets';
import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Ms, Row, T, kp } from '@/components/kit';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Float, PopIn, useShake } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { inviteApi, type InviteApi } from '@/invite/api';
import { cleanCode, isCode } from '@/invite/code';
import type { PendingCode } from '@/invite/store';
import { haptic } from '@/lib/haptics';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';

import { EntryTiles } from './CodeTiles';
import { Gift } from './GiftArt';
import { useRun } from './run';

const DROP_MS = 1150;

type Look = { code: string; result: { name: string; avatar: string | null } | 'unknown' | 'offline' };

/** Seven tiles for a friend's code. A right one drops the gift in; the code can come from a link (`start`). */
export function CodeEntry({ title, start = '', onTake, onSkip, busy, api = inviteApi }: { title: string; start?: string; onTake: (pending: PendingCode) => void; onSkip: () => void; busy?: boolean; api?: InviteApi }) {
  const t = useT();
  const p = kp();
  const input = useRef<TextInputInstance>(null);
  const [typed, setTyped] = useState(() => cleanCode(start));
  const [focused, setFocused] = useState(false);
  const [look, setLook] = useState<Look | null>(null);
  const [attempt, setAttempt] = useState(0);
  const flip = useRun(860);
  const drop = useRun(DROP_MS);
  const keyboard = useKeyboardHeight();
  const complete = isCode(typed);
  const wrong = typed.length === 7 && !complete;

  const { play: playFlip } = flip;
  const { play: playDrop } = drop;
  useEffect(() => {
    if (!complete) return;
    let here = true;
    api
      .lookup(typed)
      .then((found) => {
        if (!here) return;
        setLook({ code: typed, result: found ?? 'unknown' });
        if (found) {
          haptic.success();
          playFlip();
          playDrop();
        } else haptic.error();
      })
      .catch(() => here && setLook({ code: typed, result: 'offline' }));
    return () => {
      here = false;
    };
  }, [api, attempt, complete, playDrop, playFlip, typed]);

  const answer = look?.code === typed && complete ? look.result : null;
  const friend = answer && typeof answer === 'object' ? answer : null;
  const bad = wrong || answer === 'unknown';
  const shake = useShake(bad);
  const gift = useAnimatedStyle(() => {
    const v = drop.t.value;
    return { transform: [{ translateY: kf(v, DROP_MS, [[20, -190], [68, 0]], EASE.in) }, { rotate: `${kf(v, DROP_MS, [[20, -14], [68, 0]])}deg` }, { scaleX: kf(v, DROP_MS, [[68, 1], [77, 1.12], [89, 0.96], [100, 1]], EASE.inOut) }, { scaleY: kf(v, DROP_MS, [[68, 1], [77, 0.86], [89, 1.05], [100, 1]], EASE.inOut) }] };
  });

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footerOffset={keyboard}
      footer={
        <SoftFoot style={{ gap: 6 }}>
          <Btn tone="gold" label={t('invite.take')} disabled={!friend || busy} onPress={() => friend && onTake({ code: typed, name: friend.name, avatar: friend.avatar })} />
          <Btn sm tone="lilac" label={t('invite.noCode')} onPress={onSkip} />
        </SoftFoot>
      }
    >
      <TitleRow title={title} onBack={onSkip} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Float amplitude={5} tilt={0} duration={3200}>
            <Image source={images.wave} contentFit="contain" style={{ width: 120, height: 120 }} accessible={false} accessibilityIgnoresInvertColors />
          </Float>
          <T size={25} lh={31} w="900" center accessibilityRole="header">
            {t('invite.askTitle')}
          </T>
          <T size={16} lh={22} w="700" center color={p.sub}>
            {t('invite.askBody')}
          </T>
        </View>
        <Animated.View style={[{ marginTop: 20, height: 60 }, shake]}>
          <EntryTiles value={typed} state={friend ? 'good' : bad ? 'bad' : 'typing'} flip={flip} focused={focused} />
          <TextInput
            ref={input}
            accessibilityLabel={t('invite.codeLabel')}
            value={typed}
            onChangeText={(v) => setTyped(cleanCode(v))}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoFocus={!start}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            caretHidden
            // Room to paste the whole link.
            maxLength={120}
            style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0.02, color: 'transparent', fontSize: 16 }}
          />
        </Animated.View>
        <View style={{ marginTop: 16, minHeight: 200 }} accessibilityLiveRegion="polite">
          {bad ? (
            <PopIn>
              <View style={{ padding: 14, borderRadius: 16, backgroundColor: p.roseBg }}>
                <T size={16} lh={22} w="800" color={p.roseInk}>
                  {t('invite.badCode')}
                </T>
              </View>
            </PopIn>
          ) : answer === 'offline' ? (
            <SoftCard style={{ gap: 10 }}>
              <T size={16} lh={22} w="800">
                {t('invite.offline')}
              </T>
              <Btn sm tone="lilac" label={t('invite.again')} onPress={() => setAttempt((n) => n + 1)} />
            </SoftCard>
          ) : complete && !friend ? (
            <T size={15} lh={21} w="700" center color={p.sub}>
              {t('invite.checking')}
            </T>
          ) : friend ? (
            <PopIn>
              <SoftCard style={{ minHeight: 146, justifyContent: 'center' }}>
                <View style={{ paddingRight: 112, gap: 10 }}>
                  <Row gap={10}>
                    <StudentAvatar id={friend.avatar} size={50} />
                    <T size={18} lh={23} w="900" style={{ flex: 1 }}>
                      {t('invite.giftFrom', { name: friend.name })}
                    </T>
                  </Row>
                  <T size={15} lh={21} w="700" color={p.sub}>
                    {t('invite.giftHow')}
                  </T>
                </View>
                <Animated.View style={[{ position: 'absolute', right: 14, bottom: 10, transformOrigin: 'bottom' }, gift]}>
                  <Gift size={96} />
                </Animated.View>
              </SoftCard>
              <Row gap={8} top style={{ marginTop: 10, paddingHorizontal: 2 }}>
                <Ms name="lock" size={20} color={p.sub} />
                <T size={14} lh={20} w="700" color={p.sub} style={{ flex: 1 }}>
                  {t('invite.privacy', { name: friend.name })}
                </T>
              </Row>
            </PopIn>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

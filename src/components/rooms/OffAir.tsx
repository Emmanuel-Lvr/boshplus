import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, FadeOutUp, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Btn, Row, T, kp } from '@/components/kit';
import { SoftCard } from '@/components/kit/SoftParts';
import { useGlide } from '@/components/room/glide';
import { SoftBtn } from '@/components/room/PanelParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import type { RoomState } from '@/rooms/quiz/types';

import { LobbyStands } from './Lobby';
import { ordinal } from './ordinal';
import { Pic } from './stage/art';
import { stageLook, useStageSize } from './stage/look';
import { Plate, Says } from './stage/parts';
import { Curtain, Stage, Valance } from './stage/Stage';
import { StageFrame } from './stage/StageFrame';

/** True once `on` has been true for a while: one missed answer from the server is not a power cut. */
export function useLasting(on: boolean, ms: number): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setHeld(on), on ? ms : 0);
    return () => clearTimeout(id);
  }, [ms, on]);
  return on && held;
}

/** "You are back", for a moment after the signal returns. */
export function BackAgain({ out }: { out: boolean }) {
  const t = useT();
  const { top } = useSafeAreaInsets();
  // The last thing seen: 'out' while the lights are out, then 'back' for a moment.
  const [seen, setSeen] = useState<'none' | 'out' | 'back'>('none');
  if (out && seen !== 'out') setSeen('out');
  if (!out && seen === 'out') setSeen('back');
  useEffect(() => {
    if (seen !== 'back') return;
    const id = setTimeout(() => setSeen('none'), 2400);
    return () => clearTimeout(id);
  }, [seen]);
  if (seen !== 'back') return null;
  return (
    <Animated.View entering={FadeInDown.duration(250)} exiting={FadeOutUp.duration(200)} pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 0, right: 0, top: top + 62, alignItems: 'center' }}>
      <Plate big label={t('qr.youAreBack')}>
        <Icon name="check" size={20} color="#35e08a" />
      </Plate>
    </Animated.View>
  );
}

/** No signal: the lights on the stage go out. The battle goes on without this phone, which catches up when it can. */
export function LightsOut({ state, onRetry, onLeave }: { state: RoomState; onRetry: () => void; onLeave: () => void }) {
  const t = useT();
  const calm = useReducedMotion();
  const size = useStageSize(420);
  const waiting = state.room.status === 'waiting';
  const me = state.players.find((x) => x.you && x.role !== 'spectator');
  const v = useSharedValue(calm ? 0.82 : 0);
  useEffect(() => {
    if (!calm) v.value = withSequence(withTiming(0.8, { duration: 120 }), withTiming(0.1, { duration: 80 }), withTiming(0.82, { duration: 160 }), withTiming(0.4, { duration: 120 }), withTiming(0.82, { duration: 320 }));
  }, [calm, v]);
  const black = useAnimatedStyle(() => ({ opacity: v.value }));
  return (
    <StageFrame
      title={state.room.name}
      backIcon={waiting ? 'arrow_back' : 'close'}
      backLabel={waiting ? t('qr.leaveRoom') : t('qr.leaveQuiz')}
      onBack={onLeave}
      stage={
        <Stage size={size} floor={180} dark>
          <LobbyStands state={state} size={size} back />
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#0d0830' }, black]} />
          <Animated.View entering={calm ? undefined : FadeInUp.delay(500).duration(400)} style={{ position: 'absolute', left: size.w / 2 - 80 * size.k, top: size.y(140) }}>
            <Pic source={images.offline as number} w={160 * size.k} h={216 * size.k} />
          </Animated.View>
        </Stage>
      }
      footer={
        <Row gap={10}>
          <SoftBtn label={waiting ? t('qr.leave') : t('qr.leaveQuiz')} onPress={onLeave} />
          <SoftBtn label={t('qr.tryNow')} onPress={onRetry} />
        </Row>
      }
    >
      <Says size={22} title={t('qr.lightsOut')} sub={waiting ? t('qr.lightsOutLobby') : t('qr.lightsOutBody')} />
      {me && !waiting ? (
        <SoftCard style={{ marginTop: 18, padding: 14 }}>
          <Row gap={12}>
            <ArtIcon name="ui-star" size={42} />
            <View style={{ flex: 1 }}>
              <T size={17} lh={22} w="900">
                {t('qr.pointsN', { n: me.score })}
              </T>
              {me.rank ? (
                <T size={14} lh={19} w="700" color={kp().sub}>
                  {t('qr.youWereRank', { place: ordinal(me.rank, t('qr.ordinals')) })}
                </T>
              ) : null}
            </View>
          </Row>
        </SoftCard>
      ) : null}
    </StageFrame>
  );
}

/** The curtain falls: the room has ended, or this student is no longer in it. */
export function CurtainFalls({ title, reason }: { title: string; reason: string }) {
  const t = useT();
  const router = useRouter();
  const calm = useReducedMotion();
  const size = useStageSize(560);
  const [shut, setShut] = useState(calm);
  useEffect(() => {
    const id = setTimeout(() => setShut(true), 350);
    return () => clearTimeout(id);
  }, []);
  const up = useGlide(shut ? 0 : 1, { ms: 500, delay: 1100 });
  const ollie = useAnimatedStyle(() => ({ opacity: 1 - up.value, transform: [{ translateY: 60 * up.value }] }));
  const home = () => router.replace('/study-tools/rooms' as never);
  return (
    <StageFrame
      title={t('qr.title')}
      backLabel={t('qr.backToRooms')}
      onBack={home}
      stage={
        <View>
          <Stage size={size} floor={130} sides={false} valance={false}>
            <Curtain w={size.w} h={size.h} open={shut ? 0 : 0.85} ms={1300} />
          </Stage>
          <Valance size={size} />
          <Animated.View style={[{ position: 'absolute', left: size.w / 2 - 91 * size.k, top: size.y(290) }, ollie]}>
            <Pic source={images.wave as number} w={182 * size.k} h={238 * size.k} />
          </Animated.View>
        </View>
      }
      footer={
        <>
          <Btn tone="gold" label={t('qr.findAnother')} onPress={() => router.replace('/study-tools/rooms/quick' as never)} />
          <Row style={{ marginTop: 9 }}>
            <SoftBtn label={t('qr.backToRooms')} onPress={home} />
          </Row>
        </>
      }
    >
      <Says size={22} title={title} sub={reason} />
    </StageFrame>
  );
}

/** The very first look at the room, before the server has answered: the empty stage, or why it stays empty. */
export function EmptyStage({ error, onRetry, onLeave }: { error: string | null; onRetry: () => void; onLeave: () => void }) {
  const t = useT();
  const size = useStageSize(420);
  return (
    <View style={{ flex: 1, backgroundColor: stageLook().wall }}>
      <StageFrame
        title={t('qr.title')}
        backLabel={t('qr.back')}
        onBack={onLeave}
        stage={
          <Stage size={size} floor={150} dark={error !== null}>
            {error !== null ? (
              <View style={{ position: 'absolute', left: size.w / 2 - 80 * size.k, top: size.y(150) }}>
                <Pic source={images.offline as number} w={160 * size.k} h={216 * size.k} />
              </View>
            ) : null}
          </Stage>
        }
        footer={error !== null ? <Btn tone="gold" label={t('qr.tryAgain')} onPress={onRetry} /> : undefined}
      >
        {error !== null ? <Says size={22} title={t('qr.cantReach')} sub={error} /> : <Says size={22} title={t('qr.getReady')} sub={t('qr.loading')} />}
      </StageFrame>
    </View>
  );
}

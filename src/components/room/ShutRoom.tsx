import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Btn, Row } from '@/components/kit';
import { useT } from '@/i18n';
import type { RoomJson } from '@/rooms/api';
import { deskSpots, skyAt } from '@/rooms/scene';
import { isDark } from '@/theme';

import { Desk } from './Desk';
import { PanelLine, SoftBtn } from './PanelParts';
import { RoomFrame } from './RoomFrame';
import { RoomWindow, Sill } from './RoomWindow';
import { studentPicture } from './students';

const FOUR = [{ you: false }, { you: false }, { you: true }, { you: false }];

/** A room with nobody in it: it has ended, it cannot be reached, or it is still on its way (`loading`). */
export function ShutRoom({ why, room, error }: { why: 'ended' | 'unreachable' | 'loading' | 'none'; room?: RoomJson | null; error?: string | null }) {
  const t = useT();
  const router = useRouter();
  const ended = why === 'ended' || why === 'none';
  // The lamps go out one desk after another once the screen is there.
  const [off, setOff] = useState(!ended);
  useEffect(() => {
    if (!ended) return undefined;
    const id = setTimeout(() => setOff(true), 900);
    return () => clearTimeout(id);
  }, [ended]);
  const { spots } = deskSpots(FOUR);
  const night = { ...skyAt('break', 0.5, false), arm: 20 };
  const lobby = () => (router.canGoBack() ? router.back() : router.replace('/study-tools/room'));
  const fresh = () => router.replace('/study-tools/room');
  const alone = () =>
    router.replace({
      pathname: '/study-tools/room-live',
      params: room ? { solo: '1', f: String(room.focusSec / 60), b: String(room.breakSec / 60), r: String(room.rounds), s: room.subject } : { solo: '1', f: '25', b: '5', r: '4', s: 'general' },
    });
  const words = ended ? [t('sr.closed'), t('sr.closedSub')] : why === 'loading' ? ['··:··', t('sr.getting')] : ['··:··', t('sr.noSignal')];
  return (
    <RoomFrame
      title={t('sr.title')}
      backLabel={t('sr.back')}
      onBack={lobby}
      shade={ended ? 0.64 : isDark() ? 0.45 : 0}
      panel={
        ended ? (
          <View style={{ gap: 14 }}>
            <PanelLine title={t('sr.ended')} sub={t('sr.endedSub')} />
            <Btn tone="gold" label={t('sr.openNew')} onPress={fresh} />
            <Row gap={10}>
              <SoftBtn label={t('sr.haveCode')} onPress={() => router.replace('/study-tools/room-join')} />
              <SoftBtn label={t('sr.alone')} onPress={alone} />
            </Row>
          </View>
        ) : why === 'loading' ? (
          <PanelLine title={t('sr.getting')} />
        ) : (
          <View style={{ gap: 14 }}>
            <PanelLine title={t('sr.noReach')} sub={error ?? t('sr.noReachSub')} />
            <Row>
              <SoftBtn label={t('sr.toLobby')} onPress={fresh} />
            </Row>
          </View>
        )
      }
    >
      <RoomWindow sky={ended ? night : skyAt('waiting', 0, isDark())} digits={words[0]} sub={words[1]} word={ended} cloud={why === 'unreachable'} label={`${ended ? words[0] : ''} ${words[1]}`.trim()} />
      <Sill books={0} rounds={room?.rounds ?? 0} ollie={ended ? 'resting' : 'reading'} />
      {spots.map((spot, i) => (
        <Desk key={i} spot={spot} picture={studentPicture(null)} plate="" label="" on={!off} light={0.8} empty delay={off ? i * 700 : 0} />
      ))}
    </RoomFrame>
  );
}

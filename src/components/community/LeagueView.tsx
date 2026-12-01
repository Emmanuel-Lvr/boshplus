import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { pathInfo } from '@/academic';
import { isLoginExpired } from '@/auth/reauth';
import { images } from '@/assets';
import { Btn, Col, Foot, Hdr, Hero, IconBtn, K, KCard, List, Ms, Rise, Row, RowI, T, Toggle, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { MascotImage } from '@/components/ollie/MascotImage';
import { PopIn, useCountUp } from '@/components/ui/motion';
import type { LeagueBoard, LeagueRow } from '@/league/api';
import { nudgeFor, timeLeft, xpText } from '@/league/format';
import { useBoard } from '@/league/useBoard';
import { useT } from '@/i18n';
import { useUnreadCount } from '@/notifications/unread';
import { syncNow, waitForSync } from '@/sync';
import { useAcademicPath } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useProgress } from '@/store/user';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { CommunityBar, type CommunityTab } from './CommunitySwitch';
import { Avatar, ForumProblem, PostSkeleton, SignInInvite, useReauth } from './parts';

const ordinal = (n: number) => {
  if (useSettingsStore.getState().language === 'fr') return n === 1 ? '1er' : `${n}e`;
  return `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
};

/** One of the top three: the picture, name and XP, then a block as high as the place. The first one wears a crown. */
function PodiumColumn({ row, place, school }: { row: LeagueRow | undefined; place: 1 | 2 | 3; school: string }) {
  const t = useT();
  const first = place === 1;
  const edge = first ? K.gold : place === 2 ? '#cfd3e6' : '#e0a070';
  const size = first ? 76 : 64;
  return (
    <View accessible accessibilityLabel={row ? `${ordinal(place)}: ${row.name}, ${xpText(row.xp)}, ${school}` : `${ordinal(place)}: ${t('league.openSpot')}`} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 6, opacity: row ? 1 : 0.5 }}>
      {first ? <Ms name="crown" size={28} color={K.gold} fill /> : null}
      <View style={{ borderRadius: 999, borderWidth: 3, borderColor: edge, padding: 2 }}>
        {row ? (
          <Avatar name={row.name} size={size - 10} />
        ) : (
          <View style={{ width: size - 10, height: size - 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
            <Ms name="person" color="#ffffff" />
          </View>
        )}
      </View>
      <T k="lbl" color="#ffffff" numberOfLines={1} center>
        {row ? row.name : t('league.openSpot')}
      </T>
      <T k="tag" color={first ? K.gold : kp().heroSub}>
        {row ? xpText(row.xp) : ' '}
      </T>
      <View style={{ alignSelf: 'stretch', height: first ? 84 : place === 2 ? 56 : 40, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: first ? K.gold : 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
        <T k={first ? 'big' : 'h2'} color={first ? K.ink : '#ffffff'}>
          {place}
        </T>
      </View>
    </View>
  );
}

/** The board's week: its title, when it resets, and the three at the top. */
function Podium({ rows, board, cohort }: { rows: LeagueRow[]; board: LeagueBoard | null; cohort: string }) {
  const t = useT();
  const p = kp();
  return (
    <Hero style={{ gap: 16 }}>
      <Row between top>
        <Col gap={2} f1>
          <T k="h2" color="#ffffff" accessibilityRole="header">
            {t('league.title', { course: cohort })}
          </T>
          <T k="sm" color={p.heroSub}>
            {board ? `${t('league.week', { n: board.week.number })} · ${timeLeft(board.week.endsAt)}` : t('league.thisWeek')}
          </T>
        </Col>
        <MascotImage source={images.trophy} contentFit="contain" style={{ width: 60, height: 60 }} accessibilityLabel="" />
      </Row>
      <View accessibilityRole="list" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <PodiumColumn row={rows[1]} place={2} school={cohort} />
        <PodiumColumn row={rows[0]} place={1} school={cohort} />
        <PodiumColumn row={rows[2]} place={3} school={cohort} />
      </View>
    </Hero>
  );
}

/** One student from fourth place down: rank, picture, name and level, XP. Your own row sits on the blue tint. */
function RankRow({ row, last }: { row: LeagueRow; last: boolean }) {
  const t = useT();
  const p = kp();
  return (
    <RowI last={last} bg={row.mine ? p.tint : undefined} accessibilityLabel={`${row.rank}. ${row.mine ? t('league.you', { name: row.name }) : row.name}, ${t('league.level', { n: row.level })}, ${xpText(row.xp)}`}>
      <T k="lbl" color={row.mine ? p.primary : p.sub} style={{ width: 24, textAlign: 'center' }}>
        {row.rank}
      </T>
      <Avatar name={row.name} size={32} />
      <Col f1>
        <T w="800" numberOfLines={1}>
          {row.mine ? t('league.you', { name: row.name }) : row.name}
        </T>
        <T k="tag" color={row.mine ? p.primary : p.sub}>
          {t('league.level', { n: row.level })}
        </T>
      </Col>
      <T k="lbl">{xpText(row.xp)}</T>
    </RowI>
  );
}

/** The foot when you are in the league: where you stand, what it takes to pass the next student, and a button to earn XP. */
function YouCard({ board, name, onEarn }: { board: LeagueBoard; name: string; onEarn: () => void }) {
  const t = useT();
  const you = board.you;
  const xp = useCountUp(you?.xp ?? 0);
  if (!you) return null;
  return (
    <Row gap={12}>
      <Col f1>
        <T w="800" numberOfLines={1}>
          {you.rank ? `${t('league.you', { name })} · #${you.rank}` : t('league.you', { name })}
        </T>
        <T k="sm" color={kp().sub} numberOfLines={2}>
          {`${xpText(xp)} · ${nudgeFor(you)}`}
        </T>
      </Col>
      <Btn sm tone="gold" label={t('league.earn')} onPress={onEarn} />
    </Row>
  );
}

/** The foot when you have not joined yet. */
function JoinCard({ busy, onJoin }: { busy: boolean; onJoin: () => void }) {
  const t = useT();
  return (
    <Row gap={12}>
      <Col f1>
        <T w="800">{t('league.joinTitle')}</T>
        <T k="sm" color={kp().sub}>
          {t('league.joinBody')}
        </T>
      </Col>
      <Btn sm label={busy ? t('league.joining') : t('league.join')} disabled={busy} onPress={onJoin} />
    </Row>
  );
}

export function LeagueView({ onSwitch }: { onSwitch: (v: CommunityTab) => void }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const { name } = useProgress();
  const path = useAcademicPath();
  const cohort = pathInfo(path).short;
  const joined = useSettingsStore((s) => s.leagueJoined);
  const setJoined = useSettingsStore((s) => s.setLeagueJoined);
  const { status, board, error, refresh, reload } = useBoard(path);
  const [busy, setBusy] = useState(false);
  const reauth = useReauth();
  const unread = useUnreadCount();

  /** Joins or leaves, then waits for the account to hear about it so the board is right when it reloads. */
  async function choose(next: boolean) {
    setBusy(true);
    setJoined(next);
    syncNow();
    await waitForSync(8000);
    refresh();
    setBusy(false);
  }

  function confirmLeave() {
    Alert.alert(t('league.leaveTitle'), t('league.leaveBody'), [
      { text: t('league.stay'), style: 'cancel' },
      { text: t('league.leave'), style: 'destructive', onPress: () => void choose(false) },
    ]);
  }

  const rows = board?.rows ?? [];
  const showFoot = status === 'ready' && !!board;

  return (
    <Screen
      tabBar={false}
      bottomPad={showFoot ? 96 : 24}
      footer={
        showFoot && board ? (
          <Foot>
            <PopIn key={joined ? 'you' : 'join'}>{joined && board.you ? <YouCard board={board} name={name} onEarn={() => router.push('/quiz')} /> : <JoinCard busy={busy} onJoin={() => void choose(true)} />}</PopIn>
          </Foot>
        ) : undefined
      }
    >
      <Hdr
        inset={false}
        title={t('fo.title')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
        backLabel={t('community.back')}
        right={<IconBtn icon="notifications" label={unread > 0 ? t('notifications.bellUnread', { n: unread }) : t('notifications.bell')} badge={unread > 0 ? unread : undefined} onPress={() => router.push('/notifications')} />}
      />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <CommunityBar active="league" onChange={onSwitch} />

        <T k="sm" color={p.sub}>
          {board ? t(board.total === 1 ? 'league.rankedOne' : 'league.ranked', { n: board.total, course: cohort }) : t('league.rankedIntro', { course: cohort })}
        </T>

        {status === 'loading' ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : null}

        {status === 'error' && error ? (
          isLoginExpired(error) ? (
          <SignInInvite onSignIn={reauth} />
        ) : (
          <ForumProblem offline={error.status === 0} message={error.message} onRetry={reload} />
        )
        ) : null}

        {status === 'ready' && board && rows.length === 0 ? (
          <KCard flat style={{ alignItems: 'center', gap: 8 }}>
            <ArtIcon name="alert-league" size={56} />
            <T k="h3" center>
              {t('league.emptyTitle')}
            </T>
            <T k="sm" center color={p.sub}>
              {joined ? t('league.emptyJoined') : t('league.emptyNotJoined')}
            </T>
          </KCard>
        ) : null}

        {status === 'ready' && rows.length > 0 ? (
          <>
            <Rise>
              <Podium rows={rows} board={board} cohort={cohort} />
            </Rise>
            {rows.length > 3 ? (
              <List>
                {rows.slice(3).map((r, i, all) => (
                  <RankRow key={`${r.rank}-${r.name}-${i}`} row={r} last={i === all.length - 1} />
                ))}
              </List>
            ) : null}
            {board && board.you && board.you.rank !== null && !rows.some((r) => r.mine) && joined ? (
              <T k="tag" center color={p.sub}>
                {t('league.outside', { rank: board.you.rank, n: rows.length })}
              </T>
            ) : null}
          </>
        ) : null}

        {status === 'ready' && board ? (
          <KCard>
            <Row gap={12}>
              <View style={{ flex: 1 }}>
                <Row gap={12}>
                  <Ms name={joined ? 'visibility' : 'visibility_off'} color={joined ? p.mintInk : p.sub} />
                  <Col f1>
                    <T w="800">{joined ? t('lg.visibleTitle') : t('league.notJoined')}</T>
                    <T k="sm" color={p.sub}>
                      {t('league.joinBody')}
                    </T>
                  </Col>
                </Row>
              </View>
              <Toggle on={joined} disabled={busy} label={t('league.visibleA11y')} onChange={(next) => (next ? void choose(true) : confirmLeave())} />
            </Row>
          </KCard>
        ) : null}
      </View>
    </Screen>
  );
}

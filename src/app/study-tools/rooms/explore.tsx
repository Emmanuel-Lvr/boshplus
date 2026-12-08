import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { Chip, Col, K, KCard, LinkBtn, Ms, Rise, Row, SearchBox, T, kp } from '@/components/kit';
import { RoomCardView, Sheet, SheetRow, SkeletonList, StatePanel, difficultyLabel, languageLabel, levelLabel } from '@/components/rooms/RoomUi';
import { Chips, ToolScreen } from '@/components/studytools/parts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { quizRoomApi, QuizRoomError } from '@/rooms/quiz/api';
import { DIFFICULTIES, LEVELS, ROOM_LANGUAGES, type Difficulty, type RoomLanguage, type RoomLevel } from '@/rooms/quiz/rules';
import { sharedCountry } from '@/rooms/quiz/store';
import type { ExploreFilters, RoomCard } from '@/rooms/quiz/types';
import { useSettingsStore } from '@/store/settings';

type Sort = NonNullable<ExploreFilters['sort']>;
const SORTS: Sort[] = ['popular', 'soon', 'players', 'newest'];

/** Explore: every open public room, with search, filters and sorting, read from the server. */
export default function ExploreRooms() {
  const t = useT();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<RoomLevel | ''>('');
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('');
  const [lang, setLang] = useState<RoomLanguage | ''>('');
  const [status, setStatus] = useState<'' | 'waiting' | 'playing'>('');
  const [free, setFree] = useState(false);
  const [sort, setSort] = useState<Sort>('popular');
  const [sortSheet, setSortSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [rooms, setRooms] = useState<RoomCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [kick, setKick] = useState(0);
  // When the list was read: "starts in" is counted from then (the list is read again every 20 seconds).
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Typing waits a moment before asking the server.
  useEffect(() => {
    const id = setTimeout(() => setQuery(q.trim()), 350);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let stale = false;
    quizRoomApi.explore({ q: query, level, difficulty, language: lang, status, free, sort }).then(
      (r) => {
        if (stale) return;
        setRooms(r.rooms);
        setNowMs(Date.now());
        setError(null);
      },
      (e) => !stale && setError(e instanceof Error ? e.message : t('qr.err.generic')),
    );
    return () => {
      stale = true;
    };
  }, [query, level, difficulty, lang, status, free, sort, kick, t]);

  // Open rooms change by the minute: look again every 20 seconds while this screen is open.
  useEffect(() => {
    const id = setInterval(() => setKick((k) => k + 1), 20_000);
    return () => clearInterval(id);
  }, []);

  const filtered = Boolean(query || level || difficulty || lang || status || free);
  const clear = () => {
    setQ('');
    setLevel('');
    setDifficulty('');
    setLang('');
    setStatus('');
    setFree(false);
  };

  const join = useCallback(
    async (card: RoomCard) => {
      setBusy(card.id);
      setError(null);
      try {
        const watch = card.status !== 'waiting' && card.players >= card.maxPlayers;
        const a = await quizRoomApi.join({ room: card.id }, { spectate: watch, country: sharedCountry() });
        haptic.success();
        router.push(`/study-tools/rooms/${a.state.room.id}` as never);
      } catch (e) {
        haptic.error();
        setError(e instanceof QuizRoomError ? e.message : t('qr.err.generic'));
        setKick((k) => k + 1);
      } finally {
        setBusy(null);
      }
    },
    [router, t],
  );

  const all = { id: '' as const, label: t('qr.all') };
  const p = kp();
  return (
    <ToolScreen title={t('qr.explore')} subtitle={rooms ? t(rooms.length === 1 ? 'qr.roomsOpenOne' : 'qr.roomsOpenNow', { n: rooms.length }) : undefined} tool="room" fallback="/study-tools/rooms">
      <Col gap={14} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('qr.searchPlaceholder')} accessibilityLabel={t('qr.search')} returnKeyType="search" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }} accessibilityRole="toolbar" accessibilityLabel={t('qr.moreFilters')}>
          <Chip
            label={t('qr.anyRoom')}
            on={!status && !free}
            onPress={() => {
              setStatus('');
              setFree(false);
            }}
          />
          <Chip label={t('qr.status.waiting')} on={status === 'waiting'} onPress={() => setStatus(status === 'waiting' ? '' : 'waiting')} />
          <Chip label={t('qr.status.playing')} on={status === 'playing'} onPress={() => setStatus(status === 'playing' ? '' : 'playing')} />
          <Chip label={t('qr.hasSpace')} on={free} onPress={() => setFree((f) => !f)} />
          <Chip icon="tune" iconFill={false} label={t('qr.moreFilters')} on={Boolean(level || difficulty || lang) || more} onPress={() => setMore((m) => !m)} />
        </ScrollView>

        {more ? (
          <Col gap={8}>
            <Chips options={[all, ...LEVELS.map((l) => ({ id: l, label: levelLabel(l) }))]} value={level} onChange={setLevel} label={t('qr.level')} />
            <Chips options={[{ id: '' as const, label: t('qr.anyDifficulty') }, ...DIFFICULTIES.map((d) => ({ id: d, label: difficultyLabel(t, d) }))]} value={difficulty} onChange={setDifficulty} label={t('qr.difficulty')} />
            <Chips options={[{ id: '' as const, label: t('qr.language') }, ...ROOM_LANGUAGES.map((l) => ({ id: l, label: languageLabel(t, l) }))]} value={lang} onChange={setLang} label={t('qr.language')} />
            <LinkBtn icon="swap_vert" label={t('qr.sortBy', { sort: t(`qr.sort.${sort}`) })} onPress={() => setSortSheet(true)} />
          </Col>
        ) : null}

        {error && rooms === null ? (
          <StatePanel pose="offline" title={t('qr.cantLoad')} body={error} action={t('qr.tryAgain')} onAction={() => setKick((k) => k + 1)} />
        ) : rooms === null ? (
          <SkeletonList />
        ) : rooms.length === 0 ? (
          <StatePanel
            pose="thinking"
            title={filtered ? t('qr.noMatchTitle') : t('qr.noRoomsTitle')}
            body={t('qr.noRoomsBody')}
            action={filtered ? t('qr.clearFilters') : t('qr.findMeAMatch')}
            onAction={filtered ? clear : () => router.push('/study-tools/rooms/quick' as never)}
            tone="primary"
          />
        ) : (
          <Col gap={14}>
            {error ? (
              <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg }}>
                <T k="sm" w="700" color={p.roseInk}>
                  {error}
                </T>
              </View>
            ) : null}
            {rooms.map((r, i) => (
              <Rise key={r.id} delay={Math.min(i, 5) * 60}>
                <RoomCardView card={r} busy={busy !== null} onJoin={() => join(r)} language={language} nowMs={nowMs} />
              </Rise>
            ))}
            <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => router.push('/study-tools/rooms/quick' as never)} accessibilityRole="button" accessibilityLabel={`${t('qr.noneFit')} ${t('qr.noneFitBody')}`}>
              <Row gap={12}>
                <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                <Col f1>
                  <T k="b" w="800" color={p.violetInk}>
                    {t('qr.noneFit')}
                  </T>
                  <T k="sm" color={p.sub}>
                    {t('qr.noneFitBody')}
                  </T>
                </Col>
                <Ms name="arrow_forward" color={p.violetInk} />
              </Row>
            </KCard>
          </Col>
        )}
      </Col>

      <Sheet visible={sortSheet} onClose={() => setSortSheet(false)} title={t('qr.sortTitle')}>
        {SORTS.map((s) => (
          <SheetRow
            key={s}
            icon={s === sort ? 'radio_button_checked' : 'radio_button_unchecked'}
            label={t(`qr.sort.${s}`)}
            onPress={() => {
              setSort(s);
              setSortSheet(false);
            }}
          />
        ))}
      </Sheet>
    </ToolScreen>
  );
}

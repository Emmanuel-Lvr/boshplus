import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Chips, SearchField, ToolScreen } from '@/components/studytools/parts';
import { RoomCardView, SectionTitle, Sheet, SheetRow, SkeletonList, StatePanel, difficultyLabel, languageLabel, levelLabel } from '@/components/rooms/RoomUi';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { quizRoomApi, QuizRoomError } from '@/rooms/quiz/api';
import { DIFFICULTIES, LEVELS, ROOM_LANGUAGES, type Difficulty, type RoomLanguage, type RoomLevel } from '@/rooms/quiz/rules';
import { sharedCountry } from '@/rooms/quiz/store';
import type { ExploreFilters, RoomCard } from '@/rooms/quiz/types';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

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
  return (
    <ToolScreen title={t('qr.explore')} tool="room" fallback="/study-tools/rooms">
      <View className="gap-space-md px-gutter pb-space-xl">
        <SearchField value={q} onChangeText={setQ} placeholder={t('qr.searchPlaceholder')} label={t('qr.search')} />
        <Chips options={[all, ...LEVELS.map((l) => ({ id: l, label: levelLabel(l) }))]} value={level} onChange={setLevel} label={t('qr.level')} />
        <Chips options={[{ id: '' as const, label: t('qr.anyDifficulty') }, ...DIFFICULTIES.map((d) => ({ id: d, label: difficultyLabel(t, d) }))]} value={difficulty} onChange={setDifficulty} label={t('qr.difficulty')} />
        <Chips
          options={[
            { id: '' as const, label: t('qr.anyRoom') },
            { id: 'waiting' as const, label: t('qr.status.waiting') },
            { id: 'playing' as const, label: t('qr.status.playing') },
            ...ROOM_LANGUAGES.map((l) => ({ id: `lang:${l}` as const, label: languageLabel(t, l) })),
            { id: 'free' as const, label: t('qr.hasSpace') },
          ]}
          value={free ? 'free' : lang ? (`lang:${lang}` as const) : status}
          onChange={(id) => {
            if (id === 'free') return setFree((f) => !f);
            if (id.startsWith('lang:')) return setLang((cur) => (cur === id.slice(5) ? '' : (id.slice(5) as RoomLanguage)));
            setStatus(id as '' | 'waiting' | 'playing');
            if (id === '') {
              setLang('');
              setFree(false);
            }
          }}
          label={t('qr.moreFilters')}
        />

        <SectionTitle
          right={
            <Pressable accessibilityRole="button" accessibilityLabel={t('qr.sortBy', { sort: t(`qr.sort.${sort}`) })} onPress={() => setSortSheet(true)} className="min-h-[44px] flex-row items-center gap-1 px-1">
              <Icon name="swap_vert" size={18} color={colors.primary} />
              <Text variant="label-md" weight="900" style={{ color: colors.primary }}>
                {t(`qr.sort.${sort}`)}
              </Text>
            </Pressable>
          }
        >
          {rooms ? t(rooms.length === 1 ? 'qr.roomsOne' : 'qr.roomsN', { n: rooms.length }) : t('qr.loading')}
        </SectionTitle>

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
          <View className="gap-space-sm">
            {error ? (
              <View accessibilityRole="alert" className="rounded-2xl p-space-sm" style={{ backgroundColor: colors['error-container'] }}>
                <Text variant="body-sm" weight="700" style={{ color: colors['on-error-container'] }}>
                  {error}
                </Text>
              </View>
            ) : null}
            {rooms.map((r, i) => (
              <Reveal key={r.id} index={i}>
                <RoomCardView card={r} busy={busy !== null} onJoin={() => join(r)} language={language} nowMs={nowMs} />
              </Reveal>
            ))}
          </View>
        )}
      </View>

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

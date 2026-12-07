import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { SectionLabel, SquareHeader, TipRow, TopicArt } from '@/components/community/Square';
import { OfflinePanel } from '@/components/community/SquareStates';
import { PostSkeleton } from '@/components/community/parts';
import { Btn, K, Rise, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { MascotImage } from '@/components/ollie/MascotImage';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useActivity } from '@/community/activity';
import { CommunityError, communityApi, type MyQuestion } from '@/community/api';
import { timeAgo } from '@/community/format';
import { useForumSignal } from '@/community/signal';
import { t as tNow, useT } from '@/i18n';

/** One of your questions: its subject's picture, the title, how it stands, and a count of new replies or "Helped". */
function QuestionRow({ q, fresh, onOpen }: { q: MyQuestion; fresh: number; onOpen: () => void }) {
  const t = useT();
  const p = kp();
  const line =
    fresh > 0
      ? fresh === 1
        ? t('sq.newReplyAgo', { ago: timeAgo(q.latestAt ?? q.createdAt) })
        : t('sq.newRepliesAgo', { n: fresh, ago: timeAgo(q.latestAt ?? q.createdAt) })
      : q.replies === 0
        ? t('sq.noAnswersAgo', { ago: timeAgo(q.createdAt) })
        : q.replies === 1
          ? t('sq.answerAgo', { ago: timeAgo(q.latestAt ?? q.createdAt) })
          : t('sq.answersAgo', { n: q.replies, ago: timeAgo(q.latestAt ?? q.createdAt) });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${q.title}. ${line}`} onPress={onOpen}>
      {({ pressed }) => (
        <View
          style={[
            { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: p.card, transform: [{ translateY: pressed ? 4 : 0 }] },
            fresh > 0 ? { borderWidth: 2, borderColor: K.blue, boxShadow: pressed ? 'none' : '0 4px 0 0 #bbc3ff' } : { boxShadow: pressed ? 'none' : `0 4px 0 0 ${p.line}` },
          ]}
        >
          <TopicArt topic={q.topic} size={40} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T w="900" size={15} lh={20}>
              {q.title}
            </T>
            <T size={13} lh={18} color={p.sub}>
              {line}
            </T>
          </View>
          {fresh > 0 ? (
            <View style={{ minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 999, backgroundColor: K.rose, alignItems: 'center', justifyContent: 'center' }}>
              <T w="900" size={12} lh={16} color="#ffffff">
                {String(fresh)}
              </T>
            </View>
          ) : q.solved ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingLeft: 4, paddingRight: 8, borderRadius: 999, backgroundColor: p.mintBg }}>
              <ArtIcon name="ui-done" size={18} />
              <T w="900" size={11} lh={15} color={p.mintInk} style={{ textTransform: 'uppercase' }}>
                {t('sq.helpedPill')}
              </T>
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/** Board 7, "Your questions": everything you asked, the ones with new replies first. */
export default function MyQuestionsScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const news = useActivity();
  const version = useForumSignal((s) => s.version);
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<{ items?: MyQuestion[]; error?: CommunityError } | null>(null);

  useEffect(() => {
    let stale = false;
    communityApi.myQuestions().then(
      (items) => {
        if (!stale) setResult({ items });
      },
      (e) => {
        if (!stale) setResult({ error: e instanceof CommunityError ? e : new CommunityError(0, 'offline', tNow('community.offline')) });
      },
    );
    return () => {
      stale = true;
    };
  }, [version, round]);

  // Until the server has the full list (migration 0030), the questions with replies are still known from the activity feed.
  const fallback: MyQuestion[] = news.items.map((n) => ({ id: n.id, title: n.title, topic: 'general', replies: n.replies, solved: false, createdAt: n.latestAt, latestAt: n.latestAt }));
  const items = result?.items ?? (result?.error && result.error.status !== 0 ? fallback : null);
  const unreadOf = (id: string) => news.items.find((n) => n.id === id)?.unread ?? 0;
  const fresh = (items ?? []).filter((q) => unreadOf(q.id) > 0);
  const earlier = (items ?? []).filter((q) => unreadOf(q.id) === 0);
  const answered = (items ?? []).filter((q) => q.replies > 0).length;
  const open = (id: string) => router.push({ pathname: '/discussion', params: { id } });

  return (
    <Screen tabBar={false} bottomPad={24}>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 12 }}>
        <SquareHeader title={t('sq.yourQuestions')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/community' as never))} />

        {result === null ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : null}
        {result?.error && result.error.status === 0 ? <OfflinePanel offline message={result.error.message} onRetry={() => setRound((n) => n + 1)} /> : null}

        {items && items.length === 0 ? (
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 22, paddingHorizontal: 18, borderRadius: 24, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}` }}>
            <MascotImage source={images.friends} contentFit="contain" style={{ width: 180, height: 150 }} accessibilityLabel="Professor Ollie with two study friends" />
            <T size={15} lh={22} color={p.sub} center>
              {t('sq.myEmpty')}
            </T>
            <View style={{ alignSelf: 'stretch' }}>
              <Btn tone="gold" icon="edit_square" label={t('sq.askBtn')} onPress={() => router.push('/ask')} />
            </View>
          </View>
        ) : null}

        {items && items.length > 0 ? (
          <>
            <Rise>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, backgroundColor: p.hero, boxShadow: `0 5px 0 0 ${p.heroEdge}` }}>
                <MascotImage source={images.done} contentFit="contain" style={{ width: 84, height: 84 }} accessibilityLabel="Professor Ollie giving a thumbs up" />
                <View style={{ flex: 1, gap: 4 }}>
                  <T w="800" size={11} lh={14} color={K.gold} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>
                    {items.length === 1 ? t('sq.askedOne') : t('sq.askedN', { n: items.length })}
                  </T>
                  <T w="900" size={18} lh={23} color="#ffffff">
                    {answered === 0 ? t('sq.notAnswered') : items.length === 1 ? t('sq.answeredOfOne') : t('sq.answeredOf', { a: answered })}
                  </T>
                  {answered > 0 ? (
                    <T size={13} lh={18} color={p.heroSub}>
                      {t('sq.tapHelped')}
                    </T>
                  ) : null}
                </View>
              </View>
            </Rise>

            {fresh.length > 0 ? <SectionLabel>{t('sq.newRepliesLabel')}</SectionLabel> : null}
            {fresh.map((q) => (
              <QuestionRow key={q.id} q={q} fresh={unreadOf(q.id)} onOpen={() => open(q.id)} />
            ))}
            {earlier.length > 0 ? <SectionLabel>{t('sq.earlier')}</SectionLabel> : null}
            {earlier.map((q) => (
              <QuestionRow key={q.id} q={q} fresh={0} onOpen={() => open(q.id)} />
            ))}

            <TipRow art="icon-bell" style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 4 }}>
              <T size={13} lh={18} color={p.sub}>
                {t('sq.alertsTip')}
              </T>
            </TipRow>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

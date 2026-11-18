import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { images } from '@/assets';
import { Bar, Btn, K, KCard, KPill, Ms, Note, Row, Sect, T, kp } from '@/components/kit';
import { ForumProblem } from '@/components/community/parts';
import { SettingsPage } from '@/components/settings/SettingsParts';
import { studioApi, StudioError, type StudioOverview } from '@/lessons/studio-api';
import { draftState, subjectTag } from '@/lessons/studio-labels';
import { runQueue, useStudioQueue } from '@/lessons/studio-queue';

/**
 * The owner's Lesson Studio (Settings › Lesson Studio): the knowledge library's size, the lessons being written, the drafts
 * waiting for review, and the live lessons (to withdraw one). Only the owner can open it; the server checks every call.
 */
export default function LessonStudio() {
  const router = useRouter();
  const p = kp();
  const [state, setState] = useState<{ data?: StudioOverview; error?: StudioError } | null>(null);
  const queue = useStudioQueue();

  const load = useCallback(() => {
    let stale = false;
    studioApi.overview().then(
      (data) => !stale && setState({ data }),
      (e) => !stale && setState({ error: e instanceof StudioError ? e : new StudioError(0, 'offline', 'Could not reach the server.') }),
    );
    return () => {
      stale = true;
    };
  }, []);

  // Fresh on every visit (a review may have just changed the lists), and the queue carries on where it stopped.
  useFocusEffect(
    useCallback(() => {
      if (useStudioQueue.getState().items.length) void runQueue();
      return load();
    }, [load]),
  );

  const withdraw = (id: number, title: string) =>
    Alert.alert(`Withdraw “${title}”?`, 'Students stop seeing it the next time they open Learn. Their progress is kept.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Withdraw',
        style: 'destructive',
        onPress: () => {
          studioApi.review(id, 'rejected').then(load, (e) => Alert.alert("Couldn't withdraw it", e instanceof StudioError ? e.message : 'Please try again.'));
        },
      },
    ]);

  const data = state?.data;
  const writing = queue.items.length > 0 || queue.running;

  return (
    <SettingsPage title="Lesson Studio" crumb="Owner only">
      {data ? (
        <KCard style={{ gap: 12 }}>
          <Sect title="Knowledge Library" right={<T k="sm" color={p.sub}>Grows by itself</T>} />
          <Row gap={8}>
            {[
              { n: data.stats.documents ?? 0, label: 'Articles' },
              { n: data.stats.media ?? 0, label: 'Pictures' },
              { n: data.stats.facts ?? 0, label: 'Facts' },
            ].map((s) => (
              <View key={s.label} style={{ flex: 1, backgroundColor: p.track, borderRadius: 12, padding: 10, gap: 2 }}>
                <T k="h3">{String(s.n)}</T>
                <T k="tag" color={p.sub}>
                  {s.label}
                </T>
              </View>
            ))}
          </Row>
          <T k="sm" color={p.sub}>
            From Wikipedia, Simple English Wikipedia, Wikibooks, Wikidata and Wikimedia Commons. A topic it doesn&apos;t have yet is looked up when a lesson needs it.
          </T>
        </KCard>
      ) : null}

      <Btn icon="auto_awesome" label="Plan a Subject" onPress={() => router.push('/lesson-studio-plan')} />

      {writing || queue.failed.length || queue.paused ? (
        <KCard style={{ gap: 8 }}>
          <Row gap={10}>
            <Ms name="edit_note" color={K.violet} />
            <T k="lbl" style={{ flex: 1 }} numberOfLines={1}>
              {writing ? `Writing ${queue.items[0]?.label ?? 'lessons'}` : 'Writing finished'}
            </T>
            <T k="sm" w="800" color={p.sub}>
              {`${queue.written} of ${queue.total}`}
            </T>
          </Row>
          <Bar value={queue.total ? (queue.written / queue.total) * 100 : 0} tone="violet" accessibilityLabel={`${queue.written} of ${queue.total} lessons written`} />
          {queue.current ? (
            <T k="sm" color={p.sub}>
              Now: “{queue.current}”. Keep the app open; you can use other screens.
            </T>
          ) : null}
          {queue.paused ? (
            <>
              <Note icon="pause_circle">{queue.paused}</Note>
              <Btn sm tone="soft" icon="play_arrow" label="Continue writing" onPress={() => void runQueue()} />
            </>
          ) : null}
          {queue.failed.length ? (
            <T k="sm" color={p.sub}>
              {`Not written (no usable source): ${queue.failed.map((f) => f.topic).join(', ')}`}
            </T>
          ) : null}
        </KCard>
      ) : null}

      {!state ? (
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <ActivityIndicator color={K.blue} />
        </View>
      ) : null}
      {state?.error ? (
        <ForumProblem
          offline={state.error.status === 0}
          message={state.error.status === 403 ? 'Only the owner can open this page.' : state.error.message}
          onRetry={state.error.retryable ? () => (setState(null), load()) : undefined}
        />
      ) : null}

      {data ? (
        <>
          <Sect title="Waiting for You" right={<T k="lbl" color={p.primary}>{`${data.drafts.length} ${data.drafts.length === 1 ? 'draft' : 'drafts'}`}</T>} />
          {data.drafts.length === 0 ? (
            <KCard flat lock style={{ alignItems: 'center', gap: 8 }}>
              <Image source={images.done} contentFit="contain" style={{ width: 96, height: 96 }} accessibilityIgnoresInvertColors />
              <T k="h3" center>
                Nothing waiting
              </T>
              <T k="sm" center color={p.sub}>
                Plan a subject to write new lessons. They wait here for you to check.
              </T>
            </KCard>
          ) : null}
          {data.drafts.map((d) => {
            const look = draftState(d);
            const sources = d.sources?.length ?? 0;
            return (
              <KCard
                key={d.id}
                style={{ gap: 8 }}
                onPress={() => router.push({ pathname: '/lesson-studio-review', params: { id: String(d.id) } })}
                accessibilityRole="button"
                accessibilityLabel={`${d.content?.title ?? d.topic}, ${subjectTag(d.subjectId, d.lang)}, ${look.label}`}
              >
                <Row gap={8}>
                  <KPill upper tone="violet" label={subjectTag(d.subjectId, d.lang)} />
                  <View style={{ flex: 1 }} />
                  <KPill upper tone={look.tone} label={look.label} />
                </Row>
                <T k="h3">{d.content?.title ?? d.topic}</T>
                <Row gap={12}>
                  <T k="sm" w="700" color={p.sub}>
                    {d.quality?.ok ? `Quality ${d.quality.score}` : "Can't be approved yet"}
                  </T>
                  {d.quality?.ok ? (
                    <>
                      <T k="sm" w="700" color={p.sub}>{`${d.content?.minutes ?? 0} min`}</T>
                      <T k="sm" w="700" color={p.sub}>{`${sources} ${sources === 1 ? 'source' : 'sources'}`}</T>
                    </>
                  ) : null}
                  <View style={{ flex: 1 }} />
                  <Ms name="chevron_right" color={p.mute} />
                </Row>
              </KCard>
            );
          })}

          {data.live.length ? (
            <>
              <Sect title="Live in the App" right={<T k="lbl" color={p.sub}>{String(data.live.length)}</T>} />
              <KCard style={{ gap: 4 }}>
                {data.live.map((l) => (
                  <Row key={l.id} gap={10} style={{ minHeight: 48 }}>
                    <View style={{ flex: 1 }}>
                      <T k="lbl" numberOfLines={1}>
                        {l.title}
                      </T>
                      <T k="sm" color={p.sub} numberOfLines={1}>
                        {`${subjectTag(l.subjectId, l.lang)} · version ${l.version}`}
                      </T>
                    </View>
                    <Btn sm tone="ghost" label="Withdraw" onPress={() => withdraw(l.id, l.title)} accessibilityLabel={`Withdraw ${l.title}`} />
                  </Row>
                ))}
              </KCard>
            </>
          ) : null}
        </>
      ) : null}
    </SettingsPage>
  );
}

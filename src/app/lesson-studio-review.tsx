import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, View } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { getOfficialSpecialty, specialtyTitle } from '@/academic/syllabus';
import { Btn, Foot, Hdr, K, KCard, KPill, Ms, Note, Row, Sect, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { Block } from '@/components/lesson/LessonBlocks';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { studioApi, StudioError, type StudioDraft } from '@/lessons/studio-api';
import { draftState, subjectTag } from '@/lessons/studio-labels';
import { toAppLesson } from '@/content/from-generated';

/**
 * One draft lesson in the Lesson Studio: its quality check, the lesson exactly as students will see it, its sources and
 * their licences, and Reject / Rewrite / Approve. A lesson that failed its checks cannot be approved. Approving makes it
 * live: students get it the next time they open Learn, with no app update.
 */
export default function ReviewDraft() {
  const router = useRouter();
  const p = kp();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [state, setState] = useState<{ draft?: StudioDraft; others?: StudioDraft[]; error?: string } | null>(null);
  const [busy, setBusy] = useState<'approve' | 'reject' | 'rewrite' | null>(null);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    let stale = false;
    studioApi.overview().then(
      (data) => {
        if (stale) return;
        const draft = data.drafts.find((d) => String(d.id) === id);
        setState(draft ? { draft, others: data.drafts.filter((d) => d.id !== draft.id) } : { error: 'This draft is no longer waiting: it was approved, rejected or rewritten.' });
      },
      (e) => !stale && setState({ error: e instanceof StudioError ? e.message : 'Could not reach the server.' }),
    );
    return () => {
      stale = true;
    };
  }, [id]);

  const draft = state?.draft;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/lesson-studio'));

  if (!draft) {
    return (
      <Screen tabBar={false}>
        <Hdr inset={false} title="Review Lesson" onBack={back} />
        <View style={{ padding: 16 }}>{state?.error ? <Note icon="error">{state.error}</Note> : <ActivityIndicator color={K.blue} />}</View>
      </Screen>
    );
  }

  const subject = getSubject(draft.subjectId);
  // A GCE subject, or an HND/BTS programme (whose id is the specialty id).
  const programme = getOfficialSpecialty(draft.subjectId);
  const path = subject?.academicPath ?? programme?.path;
  const subjectName = subject?.name ?? (programme ? specialtyTitle(programme) : draft.subjectId);
  const lesson = toAppLesson(draft.content, 'preview');
  const q = draft.quality;
  const look = draftState(draft);
  const ok = q?.ok === true;
  const left = state?.others?.length ?? 0;

  const approve = async () => {
    setBusy('approve');
    try {
      await studioApi.review(draft.id, 'approved');
      setApproved(true);
    } catch (e) {
      Alert.alert("Couldn't approve it", e instanceof StudioError ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const reject = () =>
    Alert.alert('Reject this lesson?', 'It will not be shown to students. You can write the topic again from Plan a Subject.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: async () => {
          setBusy('reject');
          try {
            await studioApi.review(draft.id, 'rejected');
            back();
          } catch (e) {
            Alert.alert("Couldn't reject it", e instanceof StudioError ? e.message : 'Please try again.');
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  // A new version of the same topic; the old draft is rejected once the new one exists.
  const rewrite = async () => {
    if (!path) return;
    setBusy('rewrite');
    try {
      const fresh = await studioApi.generate({ subjectId: draft.subjectId, topic: draft.topic, path, lang: draft.lang, unit: draft.content.unit, order: draft.content.order });
      await studioApi.review(draft.id, 'rejected').catch(() => undefined);
      router.replace({ pathname: '/lesson-studio-review', params: { id: String(fresh.id) } });
    } catch (e) {
      Alert.alert("Couldn't rewrite it", e instanceof StudioError ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen
      tabBar={false}
      footer={
        <Foot>
          {busy === 'rewrite' ? (
            <Row gap={10} style={{ justifyContent: 'center', minHeight: 56 }} accessibilityLiveRegion="polite">
              <ActivityIndicator color={K.blue} />
              <T k="lbl">Rewriting… about 2 minutes</T>
            </Row>
          ) : (
            <Row gap={8}>
              <Btn tone="ghost" label="Reject" onPress={reject} disabled={!!busy} />
              <Btn tone="soft" icon="refresh" label="Rewrite" onPress={() => void rewrite()} disabled={!!busy} />
              <Btn flex icon="check" label={busy === 'approve' ? 'Approving…' : 'Approve'} onPress={() => void approve()} disabled={!ok || !!busy} />
            </Row>
          )}
        </Foot>
      }
    >
      <Hdr inset={false} title="Review Lesson" onBack={back} />
      <View style={{ paddingHorizontal: 16, gap: 14, paddingBottom: 24 }}>
        <T k="tag" color={p.sub}>{`${subjectTag(draft.subjectId, draft.lang)} · version ${draft.version}`}</T>

        <KCard style={{ gap: 10 }}>
          <Row gap={12}>
            <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 5, borderColor: look.tone === 'rose' ? K.rose : look.tone === 'gold' ? K.gold : K.mint, alignItems: 'center', justifyContent: 'center' }}>
              <T k="lbl" w="900">
                {String(q?.score ?? 0)}
              </T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T k="h3">Quality Check</T>
              <T k="sm" color={p.sub}>
                {!ok ? 'It has problems, so it cannot be approved. Rewrite it or reject it.' : q.warnings.length ? `No problems. ${q.warnings.length} ${q.warnings.length === 1 ? 'thing' : 'things'} to check before you approve.` : 'No problems found.'}
              </T>
            </View>
          </Row>
          {(q?.errors ?? []).map((issue, i) => (
            <Note key={`e${i}`} icon="error" iconColor={K.rose}>
              {issue.message}
            </Note>
          ))}
          {(q?.warnings ?? []).map((issue, i) => (
            <Note key={`w${i}`} icon="flag" iconColor={p.goldInk}>
              {issue.message}
            </Note>
          ))}
        </KCard>

        <T k="tag" color={p.sub}>
          What students will see
        </T>
        <KCard flat style={{ gap: 12, borderStyle: 'dashed' }}>
          <T k="tag" color={p.primary}>{`${subjectName}${draft.content.unit ? ` · ${draft.content.unit}` : ''}`}</T>
          <T k="h1">{lesson.title}</T>
          <Row gap={6}>
            <KPill icon="schedule" iconFill={false} label={`${lesson.minutes} min`} />
            <KPill xp icon="bolt" label={`+${lesson.xp} XP`} />
          </Row>
          {lesson.blocks.map((block, i) => (
            <Block key={i} block={block} />
          ))}
        </KCard>

        <Sect title="Sources" />
        {(draft.sources ?? []).map((s) => (
          <Row key={s.n} gap={8} style={{ alignItems: 'flex-start' }}>
            <T k="sm" w="800">{`[${s.n}]`}</T>
            <T k="sm" style={{ flex: 1 }}>
              {s.attribution || s.title}
            </T>
            <T k="sm" w="800" color={p.sub}>
              {s.licence}
            </T>
          </Row>
        ))}
      </View>

      <Modal visible={approved} transparent animationType="slide" onRequestClose={back} statusBarTranslucent>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,20,43,0.5)' }}>
          <View accessibilityViewIsModal style={{ backgroundColor: p.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 32, alignItems: 'center', gap: 12 }}>
            <ArtIcon name="quest-done" size={88} />
            <T k="h2" center accessibilityRole="header">
              Approved
            </T>
            <T k="b" center color={p.sub}>
              {`“${lesson.title}” reaches students the next time they open Learn. No app update needed.`}
            </T>
            <View style={{ alignSelf: 'stretch', backgroundColor: p.track, borderRadius: 12, padding: 12, gap: 8 }}>
              <Row gap={8}>
                <Ms name="route" color={p.primary} />
                <T k="sm" color={p.sub} style={{ flex: 1 }}>
                  Goes into
                </T>
                <T k="sm" w="800">{`${subjectTag(draft.subjectId)}${draft.content.unit ? ` › ${draft.content.unit}` : ''}`}</T>
              </Row>
              <Row gap={8}>
                <Ms name="download_done" color={p.primary} />
                <T k="sm" color={p.sub} style={{ flex: 1 }}>
                  Saved for offline
                </T>
                <T k="sm" w="800">
                  When it arrives
                </T>
              </Row>
              <Row gap={8}>
                <Ms name="undo" color={p.primary} />
                <T k="sm" color={p.sub} style={{ flex: 1 }}>
                  Changed your mind?
                </T>
                <T k="sm" w="800">
                  Withdraw it in the studio
                </T>
              </Row>
            </View>
            {left > 0 && state?.others?.[0] ? (
              <Btn
                trailingIcon="arrow_forward"
                label={`Next Draft (${left} left)`}
                onPress={() => router.replace({ pathname: '/lesson-studio-review', params: { id: String(state.others![0].id) } })}
                style={{ alignSelf: 'stretch' }}
              />
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => router.replace('/lesson-studio')} style={{ minHeight: 44, justifyContent: 'center' }}>
              <T k="lbl" color={p.primary}>
                Back to the studio
              </T>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

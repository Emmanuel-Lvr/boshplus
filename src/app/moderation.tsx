import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, Alert, View } from 'react-native';

import { images } from '@/assets';

import { SettingsPage } from '@/components/settings/SettingsParts';
import { ForumProblem } from '@/components/community/parts';
import { PaperReportsCard } from '@/components/exam-centre/PaperReportsCard';
import { ProcessingCard } from '@/components/library/ProcessingCard';
import { SmartScanAdminCard } from '@/components/smartscan/SmartScanAdminCard';
import { Btn, Col, Grid, K, KCard, KPill, Note, Row, Seg, T, kp } from '@/components/kit';
import { CommunityError } from '@/community/api';
import { timeAgo } from '@/community/format';
import { topicLook } from '@/community/topics';
import { moderationApi, type Decision, type ReviewItem } from '@/moderation/api';

const REASON_LABEL: Record<string, string> = { unsafe: 'Unkind or unsafe', personal_info: 'Personal details', spam: 'Spam', wrong: 'Wrong or misleading', other: 'Something else' };
const messageOf = (e: unknown) => (e instanceof CommunityError ? e.message : 'Something went wrong. Please try again.');

/** The owner's queue: everything students reported or that was hidden after reports. Only reachable from Settings for the owner. */
export default function ModerationScreen() {
  const [state, setState] = useState<{ items?: ReviewItem[]; error?: CommunityError } | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<'reported' | 'held'>('reported');

  useEffect(() => {
    let stale = false;
    moderationApi.queue().then(
      (items) => {
        if (!stale) setState({ items });
      },
      (e) => {
        if (!stale) setState({ error: e instanceof CommunityError ? e : new CommunityError(0, 'offline', 'Could not reach the server.') });
      },
    );
    return () => {
      stale = true;
    };
  }, [round]);

  async function decide(item: ReviewItem, action: Decision) {
    setBusy(item.id);
    try {
      await moderationApi.decide(item.kind, item.id, action);
      setState((s) => (s?.items ? { items: s.items.filter((i) => i.id !== item.id) } : s));
    } catch (e) {
      Alert.alert("Couldn't do that", messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  function confirmRemove(item: ReviewItem) {
    Alert.alert(`Delete this ${item.kind} for good?`, item.kind === 'post' ? 'Its replies are deleted too. This cannot be undone.' : 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void decide(item, 'remove') },
    ]);
  }

  const p = kp();
  const items = state?.items ?? [];
  const reported = items.filter((i) => i.status !== 'hidden');
  const held = items.filter((i) => i.status === 'hidden');
  const shown = tab === 'reported' ? reported : held;

  return (
    <SettingsPage title="Moderation" crumb="Owner only">
      <ProcessingCard />
      <SmartScanAdminCard />
      <PaperReportsCard />
      <Seg
        items={[
          { key: 'reported' as const, label: `Reported · ${reported.length}` },
          { key: 'held' as const, label: `Hidden · ${held.length}` },
        ]}
        value={tab}
        onChange={setTab}
        accessibilityLabel="Queue"
      />
      <Note icon="info">These posts wait for you. “Keep it” puts the post back for students. “Delete” removes it for good.</Note>
      {!state ? (
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <ActivityIndicator color={K.blue} />
        </View>
      ) : null}
      {state?.error ? (
        <ForumProblem
          offline={state.error.status === 0}
          message={state.error.status === 403 ? 'Only the owner can open this page.' : state.error.message}
          onRetry={state.error.retryable ? () => (setState(null), setRound((n) => n + 1)) : undefined}
        />
      ) : null}
      {state?.items && shown.length === 0 ? (
        <KCard flat lock style={{ alignItems: 'center', gap: 8 }}>
          <Image source={images.done} contentFit="contain" style={{ width: 96, height: 96 }} accessibilityIgnoresInvertColors />
          <T k="h3" center>
            All clear
          </T>
          <T k="sm" center color={p.sub}>
            {items.length === 0 ? 'Nothing has been reported or hidden.' : 'Nothing is waiting in this list.'}
          </T>
        </KCard>
      ) : null}
      {shown.map((item) => (
        <KCard key={item.id} style={{ gap: 10 }} accessibilityLabel={`${item.kind === 'post' ? 'Question' : 'Reply'} by ${item.authorName}`}>
          <Row gap={8}>
            <KPill upper tone={item.status === 'hidden' ? 'rose' : 'gold'} icon="flag" label={`${item.status === 'hidden' ? 'Hidden' : 'Reported'} · ${item.reports} ${item.reports === 1 ? 'report' : 'reports'}`} />
            <View style={{ flex: 1 }} />
            <T k="tag" color={p.mute}>
              {timeAgo(item.createdAt)}
            </T>
          </Row>
          <Col>
            <T k="lbl">
              {item.authorName} · Level {item.authorLevel}
            </T>
            <T k="sm" color={p.sub} numberOfLines={2}>
              {item.kind === 'reply' ? `Reply in “${item.title}”` : `Question in ${topicLook(item.topic).label}`} · {item.path.replace('_', ' ')}
            </T>
          </Col>
          {item.kind === 'post' ? (
            <T k="h3" selectable>
              {item.title}
            </T>
          ) : null}
          {item.body ? (
            <T k="b" selectable>
              {item.body}
            </T>
          ) : null}
          <T k="sm" color={p.sub}>
            Reason given:{' '}
            <T k="sm" w="800" color={p.sub}>
              {Object.entries(item.reasons)
                .map(([reason, count]) => `${REASON_LABEL[reason] ?? reason}${count > 1 ? ` ×${count}` : ''}`)
                .join(', ')}
            </T>
          </T>
          <T k="tag" color={p.mute} selectable style={{ textTransform: 'none', letterSpacing: 0 }}>
            Author id: {item.authorId}
          </T>
          <Grid cols={2}>
            <Btn sm tone="soft" icon="check" label="Keep it" disabled={busy === item.id} onPress={() => void decide(item, 'keep')} />
            <Btn sm tone="danger" icon="delete" label="Delete" disabled={busy === item.id} onPress={() => confirmRemove(item)} />
          </Grid>
        </KCard>
      ))}
    </SettingsPage>
  );
}

import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { timeAgo } from '@/community/format';
import { examsApi } from '@/exams/api';
import type { OpenReport } from '@/exams/types';

/** The owner's list of problems students reported with papers and questions (Moderation page). Owner-only, so English. */

const SOURCE: Record<OpenReport['source'], string> = { official: 'Official paper', typed: 'Typed paper', ai: "Ollie's question" };
const REASON: Record<OpenReport['reason'], string> = {
  missing_pages: 'Pages missing or unreadable',
  wrong_details: 'Wrong subject, year or level',
  rights: 'Should not be shared',
  broken_file: 'Will not open',
  wrong_answer: 'The answer looks wrong',
  unclear: 'Unclear question',
  other: 'Something else',
};

export function PaperReportsCard() {
  const [items, setItems] = useState<OpenReport[] | null | 'error'>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    examsApi.reports().then(
      (list) => live && setItems(list),
      () => live && setItems('error'),
    );
    return () => {
      live = false;
    };
  }, []);

  if (items === null || items === 'error') return null;

  const done = async (r: OpenReport) => {
    setBusy(r.id);
    try {
      await examsApi.resolve(r);
      setItems((list) => (Array.isArray(list) ? list.filter((x) => x.id !== r.id) : list));
    } catch (e) {
      Alert.alert("Couldn't do that", e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View className="gap-space-sm">
      <Text variant="headline-sm" accessibilityRole="header">
        Paper reports {items.length ? `(${items.length})` : ''}
      </Text>
      {items.length === 0 ? (
        <Text variant="body-sm" className="text-on-surface-variant">
          No open reports about papers or questions.
        </Text>
      ) : null}
      {items.map((r) => (
        <Surface key={r.id} className="gap-1.5 rounded-2xl bg-surface-container-lowest p-4" elevation="sm">
          <Text variant="label-sm" className="text-on-surface-variant">
            {SOURCE[r.source]} · {r.students} {r.students === 1 ? 'student' : 'students'} · {timeAgo(r.lastAt)}
          </Text>
          <Text variant="body-lg" weight="800" selectable>
            {r.title || r.ref}
          </Text>
          <Text variant="body-md">{REASON[r.reason]}</Text>
          {(r.notes ?? []).map((n, i) => (
            <Text key={i} variant="body-sm" className="text-on-surface-variant" selectable>
              “{n}”
            </Text>
          ))}
          <Text variant="label-sm" className="text-outline" selectable>
            {r.ref}
          </Text>
          <View className="pt-1">
            <TactileButton label="Mark as done" tone="soft" size="md" disabled={busy === r.id} onPress={() => void done(r)} />
          </View>
        </Surface>
      ))}
    </View>
  );
}

import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { papersAdminApi, type ProcessingSummary } from '@/library/admin';
import { formatSize } from '@/library/api';
import { colors } from '@/theme';

const STATUS: { key: keyof ProcessingSummary['byStatus']; label: string }[] = [
  { key: 'completed', label: 'Enhanced' },
  { key: 'pending', label: 'Waiting' },
  { key: 'processing', label: 'Processing' },
  { key: 'needs_review', label: 'Need review' },
  { key: 'failed', label: 'Failed' },
];

/** The owner's view of the paper worker, on the Moderation page: counts, progress per level, recent problems, retry. */
export function ProcessingCard({ api = papersAdminApi }: { api?: typeof papersAdminApi }) {
  const [s, setS] = useState<ProcessingSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stale = false;
    api.summary().then(
      (x) => !stale && (setS(x), setError(null)),
      (e) => !stale && setError(e instanceof Error ? e.message : 'Could not load.'),
    );
    return () => {
      stale = true;
    };
  }, [api, round]);

  const retry = async () => {
    setBusy(true);
    try {
      const n = await api.retry();
      Alert.alert('Back in the queue', `${n} ${n === 1 ? 'paper goes' : 'papers go'} through the worker again the next time it runs.`);
      setRound((r) => r + 1);
    } catch (e) {
      Alert.alert("Couldn’t do that", e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <Surface className="gap-1 rounded-2xl bg-surface-container-lowest p-4" elevation="sm">
        <Text variant="label-lg">Past-paper processing</Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {error}
        </Text>
      </Surface>
    );
  }
  if (!s) return null;
  const stuck = s.byStatus.failed + s.byStatus.needs_review;
  return (
    <Surface className="gap-space-sm rounded-2xl bg-surface-container-lowest p-4" elevation="sm">
      <Text variant="label-lg">Past-paper processing</Text>
      <Text variant="body-sm" className="text-on-surface-variant">
        {s.serving} of {s.papers} papers served as the clearer BoshPlus copy · {formatSize(s.outputBytes)}
        {s.lastCompletedAt ? ` · last ${new Date(s.lastCompletedAt).toLocaleString()}` : ''}
      </Text>
      <View className="flex-row flex-wrap gap-1.5">
        {STATUS.map(({ key, label }) => (
          <View key={key} className="rounded-full bg-surface-container px-2.5 py-1">
            <Text variant="label-sm" style={{ color: (key === 'failed' || key === 'needs_review') && s.byStatus[key] ? colors.error : colors['on-surface-variant'] }}>
              {label} {s.byStatus[key]}
            </Text>
          </View>
        ))}
        {s.withoutJob ? (
          <View className="rounded-full bg-surface-container px-2.5 py-1">
            <Text variant="label-sm" className="text-on-surface-variant">
              Not queued {s.withoutJob}
            </Text>
          </View>
        ) : null}
      </View>
      {Object.entries(s.byLevel).map(([level, counts]) => (
        <Text key={level} variant="body-sm" className="text-on-surface-variant">
          {level.replace('_', ' ')}: {Object.entries(counts).map(([k, n]) => `${n} ${STATUS.find((x) => x.key === k)?.label.toLowerCase() ?? k}`).join(', ')}
        </Text>
      ))}
      {s.errors.slice(0, 5).map((e) => (
        <Text key={e.paper} variant="label-sm" selectable className="text-on-surface-variant">
          {e.paper} ({e.status}): {e.error ?? 'see the worker report'}
        </Text>
      ))}
      {stuck ? <TactileButton label={busy ? 'Working…' : `Try the ${stuck} again`} tone="outline" size="sm" disabled={busy} onPress={retry} /> : null}
    </Surface>
  );
}

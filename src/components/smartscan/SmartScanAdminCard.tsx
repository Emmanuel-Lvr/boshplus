import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { smartScanAdminApi, type AdminDoc } from '@/smartscan/api';

/** On the Moderation page: how many SmartScan questions wait for a check, and the way into the review. */
export function SmartScanAdminCard({ api = smartScanAdminApi }: { api?: typeof smartScanAdminApi }) {
  const router = useRouter();
  const [docs, setDocs] = useState<AdminDoc[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    api.docs().then(
      (d) => !stale && setDocs(d),
      (e) => !stale && setError(e instanceof Error ? e.message : 'Could not load.'),
    );
    return () => {
      stale = true;
    };
  }, [api]);

  const held = docs?.reduce((n, d) => n + d.held, 0) ?? 0;
  const reported = docs?.reduce((n, d) => n + d.reported, 0) ?? 0;
  const failed = docs?.filter((d) => d.status === 'failed' || d.status === 'partial').length ?? 0;
  const working = docs?.filter((d) => d.status === 'queued' || d.status === 'reading' || d.status === 'structuring').length ?? 0;
  return (
    <Surface className="gap-2 rounded-2xl bg-surface-container-lowest p-4" elevation="sm">
      <Text variant="label-lg">SmartScan questions</Text>
      <Text variant="body-sm" className="text-on-surface-variant">
        {error
          ? error
          : !docs
            ? 'Loading…'
            : docs.length
              ? `${docs.length} papers scanned · ${held} questions to check · ${reported} reported by students · ${failed} with unread pages · ${working} in progress`
              : 'No paper has been scanned yet. Students start scans from the reader, or you can queue papers here.'}
      </Text>
      <View className="flex-row">
        <TactileButton label="Open SmartScan review" tone="outline" size="sm" onPress={() => router.push('/smartscan-admin')} />
      </View>
    </Surface>
  );
}

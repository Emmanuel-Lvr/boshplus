import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReportSheet } from '@/components/smartscan/ReportSheet';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { questionTitle, smartScanApi, SmartScanError, type ScanAsset, type ScanPaper, type ScanQuestion } from '@/smartscan/api';
import { useAcademicProfile } from '@/store/academic';

const ZOOMS = [1, 1.5, 2, 3, 4];

function Round({ icon, label, onPress, disabled }: { icon: string; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} className="h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: 'rgba(255,255,255,0.12)', opacity: disabled ? 0.4 : 1 }}>
      <Icon name={icon} size={22} color="#ffffff" />
    </Pressable>
  );
}

/**
 * A question's diagram full screen: the original crop from the page (never redrawn), with zoom buttons (and pinch on iOS),
 * rotation for landscape tables, the page it came from, and a way to say the crop is wrong.
 */
export default function SmartScanFigureScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ id?: string; asset?: string }>();
  const id = Number.parseInt(params.id ?? '', 10);
  const assetId = Number.parseInt(params.asset ?? '', 10);
  const path = useAcademicProfile().path;
  const [data, setData] = useState<{ question: ScanQuestion; paper: ScanPaper; asset: ScanAsset } | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0);
  const [turn, setTurn] = useState(0);
  const [ratio, setRatio] = useState(4 / 3);
  const [report, setReport] = useState(false);

  useEffect(() => {
    let live = true;
    smartScanApi
      .question(path, id)
      .then((r) => {
        if (!live) return;
        const asset = r.question.assets.find((a) => a.id === assetId) ?? r.question.assets[0];
        setData(asset ? { ...r, asset } : null);
        if (!asset) setProblem('This question has no diagram.');
      })
      .catch((error) => {
        if (!live) return;
        setData(null);
        setProblem(error instanceof SmartScanError ? error.message : 'The diagram could not be loaded.');
      });
    return () => {
      live = false;
    };
  }, [id, assetId, path]);

  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));
  const scale = ZOOMS[zoom];
  const base = width - 32;
  const sideways = turn % 2 === 1;
  // The picture's own box, and the box it takes once turned (a quarter turn swaps width and height).
  const imgW = base * scale;
  const imgH = imgW / ratio;

  return (
    <View className="flex-1 gap-3 px-4" style={{ backgroundColor: '#12121f', paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) }}>
      <View className="flex-row items-center gap-2">
        <Round icon="close" label="Close" onPress={back} />
        <View className="min-w-0 flex-1">
          <Text variant="body-lg" weight="900" style={{ color: '#ffffff' }} numberOfLines={1} accessibilityRole="header">
            {data ? (data.asset.caption ?? (data.asset.kind === 'table' ? 'Table' : 'Diagram')) : 'Diagram'}
          </Text>
          {data ? (
            <Text variant="body-sm" style={{ color: '#c5c5d9' }} numberOfLines={1}>
              {questionTitle(data.question)} · page {data.asset.page}
            </Text>
          ) : null}
        </View>
        <Round icon="rotate_right" label="Rotate" onPress={() => setTurn((t) => (t + 1) % 4)} disabled={!data} />
      </View>

      <View className="flex-1 overflow-hidden rounded-2xl bg-white">
        {data === undefined ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator />
          </View>
        ) : !data || !data.asset.url ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text variant="body-md" className="text-center" style={{ color: '#444656' }}>
              {problem ?? 'The picture could not be loaded. Open the page to see it.'}
            </Text>
          </View>
        ) : (
          <ScrollView
            maximumZoomScale={Platform.OS === 'ios' ? 4 : undefined}
            minimumZoomScale={1}
            contentContainerStyle={{ minWidth: '100%', minHeight: '100%', alignItems: 'center', justifyContent: 'center' }}
            horizontal={false}
          >
            <ScrollView horizontal contentContainerStyle={{ minWidth: '100%', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: sideways ? imgH : imgW, height: sideways ? imgW : imgH, alignItems: 'center', justifyContent: 'center' }}>
                <Image
                  source={{ uri: data.asset.url }}
                  accessibilityLabel={`${data.asset.caption ?? 'Diagram'} from page ${data.asset.page} of ${data.paper.title}`}
                  onLoad={(e) => e.source.width && e.source.height && setRatio(e.source.width / e.source.height)}
                  style={{ width: imgW, height: imgH, transform: [{ rotate: `${turn * 90}deg` }] }}
                  contentFit="contain"
                />
              </View>
            </ScrollView>
          </ScrollView>
        )}
        {data?.asset.url ? (
          <View className="absolute bottom-2.5 left-2.5 h-7 flex-row items-center gap-1 rounded-full px-2.5" style={{ backgroundColor: 'rgba(18,18,31,0.75)' }}>
            <Icon name="crop" size={16} color="#ffffff" />
            <Text variant="label-md" weight="800" style={{ color: '#ffffff' }}>
              Original crop, not redrawn
            </Text>
          </View>
        ) : null}
      </View>

      <View accessibilityRole="toolbar" accessibilityLabel="Zoom" className="flex-row items-center justify-center gap-2.5">
        <Round icon="zoom_out" label="Zoom out" onPress={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0} />
        <Text variant="label-lg" weight="900" className="min-w-14 text-center" style={{ color: '#ffffff' }} accessibilityLiveRegion="polite">
          {Math.round(scale * 100)}%
        </Text>
        <Round icon="zoom_in" label="Zoom in" onPress={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} />
        <Round icon="fit_screen" label="Fit to screen" onPress={() => setZoom(0)} disabled={zoom === 0} />
      </View>

      {data ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/paper-reader', params: { id: data.paper.id, page: String(data.asset.page) } })}
          className="h-[52px] flex-row items-center justify-center gap-1.5 rounded-2xl bg-white"
        >
          <Icon name="picture_as_pdf" size={22} color="#183ce6" />
          <Text variant="label-lg" weight="900" style={{ color: '#183ce6' }}>
            See it on page {data.asset.page}
          </Text>
        </Pressable>
      ) : null}
      {data ? (
        <Pressable accessibilityRole="button" onPress={() => setReport(true)} className="h-11 flex-row items-center justify-center gap-1.5">
          <Icon name="flag" size={18} color="#c5c5d9" />
          <Text variant="label-md" weight="800" style={{ color: '#c5c5d9' }}>
            Wrong or cut-off picture? Tell us
          </Text>
        </Pressable>
      ) : null}
      {data ? <ReportSheet path={path} questionId={data.question.id} visible={report} onClose={() => setReport(false)} preset="wrong_figure" /> : null}
    </View>
  );
}

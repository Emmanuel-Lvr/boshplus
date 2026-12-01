import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Chip, Col, Hdr, Ico, KCard, Ms, Row, T, kp, type Tone } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { gamePicture } from '@/components/ui/GameIcon';
import { Pulse } from '@/components/ui/motion';
import type { SourceCredit } from '@/edu/types';
import type { EduProblem } from '@/edu/useEdu';

/**
 * The shared pieces of the Explore area (Knowledge Hub, Library, Research, Dictionary, Maths Lab, Quiz, World, Science), so
 * the eight sections look and behave like one place: the same header, loading shapes, "nothing found" and "could not load"
 * cards, and the same line saying where the facts come from.
 */

/** Opens a web page in the phone's in-app browser. Only https pages are ever opened. */
export function openLink(url: string | null | undefined): void {
  if (!url || !/^https:\/\//i.test(url)) return;
  WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

export function ExploreScreen({ title, children, right, footer }: { title: string; children: ReactNode; right?: ReactNode; footer?: ReactNode }) {
  const router = useRouter();
  return (
    <Screen tabBar={false} bottomPad={32} footer={footer}>
      <Hdr inset={false} title={title} right={right} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>{children}</View>
    </Screen>
  );
}

/** Grey shapes while a list loads. */
export function ListSkeleton({ rows = 4, picture = true }: { rows?: number; picture?: boolean }) {
  const p = kp();
  const bar = (width: number | `${number}%`, height = 12) => <View style={{ width, height, borderRadius: 6, backgroundColor: p.track }} />;
  return (
    <Pulse style={{ gap: 12 }}>
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ gap: 12 }}>
        {Array.from({ length: rows }, (_, i) => (
          <KCard key={i} tight flat>
            <Row gap={12}>
              {picture ? <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: p.track }} /> : null}
              <Col gap={8} f1>
                {bar('70%', 14)}
                {bar('95%')}
                {bar('45%')}
              </Col>
            </Row>
          </KCard>
        ))}
      </View>
    </Pulse>
  );
}

/** Grey shapes while one article or card loads. */
export function BlockSkeleton({ lines = 5 }: { lines?: number }) {
  const p = kp();
  const widths = ['92%', '100%', '84%', '96%', '60%', '88%', '74%'] as const;
  return (
    <Pulse>
      <KCard flat style={{ gap: 10 }}>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ gap: 10 }}>
          <View style={{ width: '55%', height: 18, borderRadius: 6, backgroundColor: p.track }} />
          {Array.from({ length: lines }, (_, i) => (
            <View key={i} style={{ width: widths[i % widths.length], height: 12, borderRadius: 6, backgroundColor: p.track }} />
          ))}
        </View>
      </KCard>
    </Pulse>
  );
}

const PROBLEMS: Record<string, { icon: string; title: string; art?: number }> = {
  offline: { icon: 'wifi_off', title: 'No connection', art: ICON_ART['icon-offline'] },
  slow: { icon: 'hourglass_top', title: 'This source is slow today', art: gamePicture('timer') },
  timeout: { icon: 'hourglass_top', title: 'This took too long', art: gamePicture('timer') },
  rate_limited: { icon: 'speed', title: 'Too many requests', art: gamePicture('timer') },
  disabled: { icon: 'block', title: 'Switched off for now', art: ICON_ART['ui-lock'] },
  not_configured: { icon: 'build', title: 'Not set up yet', art: ICON_ART['icon-maintenance'] },
  not_found: { icon: 'search_off', title: 'Nothing found', art: images.thinking },
};

/** Pictures for the empty states, by the icon each one was given (an icon with no picture is drawn as it is). */
const EMPTY_ART: Record<string, number | undefined> = {
  search_off: images.thinking,
  bookmarks: ICON_ART['icon-saved'],
  history: ICON_ART['explore-quiz'],
  cloud_off: ICON_ART['icon-offline'],
  block: ICON_ART['ui-lock'],
  task_alt: ICON_ART['quest-done'],
  spellcheck: ICON_ART['explore-dictionary'],
  menu_book: ICON_ART['explore-library'],
  description: ICON_ART['plan-paper'],
  public: ICON_ART['explore-world'],
  show_chart: ICON_ART['icon-stats'],
  vital_signs: ICON_ART['explore-science'],
  eco: ICON_ART['explore-science'],
  event_busy: ICON_ART['exam-countdown'],
};

/** A picture (or, without one, the icon) at the top of an empty or problem card. */
function StateArt({ art, icon, color }: { art?: number; icon: string; color: string }) {
  if (!art) return <Ms name={icon} size={36} color={color} />;
  const ollie = art === images.thinking;
  return <Image source={art} contentFit="contain" style={ollie ? { width: 84, height: 90 } : { width: 52, height: 52 }} accessible={false} accessibilityIgnoresInvertColors />;
}

/** A source could not be reached, is switched off, or is slow: say which, and offer to try again. */
export function Problem({ error, onRetry }: { error: EduProblem; onRetry?: () => void }) {
  const p = kp();
  const look = PROBLEMS[error.code] ?? { icon: 'cloud_off', title: 'This could not be loaded', art: ICON_ART['icon-sync-failed'] };
  const canRetry = onRetry && error.code !== 'disabled' && error.code !== 'not_configured' && error.code !== 'not_found';
  return (
    <KCard flat style={{ alignItems: 'center', gap: 8 }}>
      <View accessible accessibilityRole="alert" style={{ alignItems: 'center', gap: 8 }}>
        <StateArt art={look.art} icon={look.icon} color={p.mute} />
        <T k="h3" center>
          {look.title}
        </T>
        <T k="sm" center color={p.sub}>
          {error.message}
        </T>
      </View>
      {canRetry ? <Btn sm tone="soft" icon="refresh" label="Try again" onPress={onRetry} /> : null}
    </KCard>
  );
}

/** Nothing to show yet, or nothing matched. */
export function Empty({ icon, title, body, children }: { icon: string; title: string; body?: string; children?: ReactNode }) {
  const p = kp();
  return (
    <KCard flat style={{ alignItems: 'center', gap: 8 }}>
      <StateArt art={EMPTY_ART[icon]} icon={icon} color={p.primary} />
      <T k="h3" center>
        {title}
      </T>
      {body ? (
        <T k="sm" center color={p.sub}>
          {body}
        </T>
      ) : null}
      {children}
    </KCard>
  );
}

/** Where the facts on screen come from, and under which licence. Tapping it opens the source. */
export function SourceLine({ source, note }: { source: SourceCredit | null | undefined; note?: string }) {
  const p = kp();
  if (!source || !source.name) return null;
  const text = `Source: ${source.name}${source.licence ? ` · ${source.licence}` : ''}${note ? ` · ${note}` : ''}`;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${text}. Opens the source’s website.`} onPress={() => openLink(source.url)} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', paddingVertical: 6, minHeight: 32 }}>
      <Ms name="info" size={14} color={p.mute} style={{ marginTop: 2 }} />
      <T k="sm" size={12} lh={16} color={p.mute} style={{ flex: 1 }}>
        {text}
      </T>
    </Pressable>
  );
}

/** A row of filter chips that scrolls sideways when it is wider than the screen. */
export function ChipRow<K extends string>({ items, value, onChange, label }: { items: { key: K; label: string; icon?: string }[]; value: K; onChange: (key: K) => void; label: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
      {items.map((item) => (
        <Chip key={item.key} label={item.label} icon={item.icon} on={item.key === value} onPress={() => onChange(item.key)} />
      ))}
    </ScrollView>
  );
}

/** A picture from a source, or a tinted icon when there is none. */
export function Thumb({ uri, icon, tone = 'blue', size = 52, radius = 12 }: { uri: string | null | undefined; icon: string; tone?: Tone; size?: number; radius?: number }) {
  const p = kp();
  if (!uri) return <Ico icon={icon} tone={tone} style={{ width: size, height: size, borderRadius: radius }} />;
  return <Image source={{ uri }} contentFit="cover" transition={150} accessibilityIgnoresInvertColors style={{ width: size, height: size, borderRadius: radius, backgroundColor: p.track }} />;
}

/** One label and its value, for fact sheets (a country, a species). */
export function Fact({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const p = kp();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: last ? 0 : 1.5, borderBottomColor: p.line }}>
      <T k="sm" color={p.sub} style={{ width: 120 }}>
        {label}
      </T>
      <T k="b" w="700" style={{ flex: 1 }}>
        {value}
      </T>
    </View>
  );
}

/** Whole numbers with thin spaces between the thousands; big money and counts shortened to "28.4 million". */
export function shortNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2)} trillion`;
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)} billion`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)} million`;
  if (abs >= 1000) return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return Number.isInteger(value) ? String(value) : value.toFixed(abs < 10 ? 2 : 1);
}

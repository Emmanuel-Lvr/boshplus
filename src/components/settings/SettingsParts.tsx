import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Col, Hdr, Ico, K, KPill, Ms, Rise, T, kp, type Tone } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { playEvent } from '@/lib/sounds';


/**
 * The pieces every Settings screen is built from, so they all look and feel alike:
 *   SettingsPage  the screen: a back header, a scrolling column
 *   Group         a rounded card of rows with a small label above and an optional note below
 *   NavRow        a row that opens another screen (icon tile, title, current value, chevron)
 *   ToggleRow     an on/off row with a line saying what it does
 *   ChoiceRow     one choice among several (a tick shows the chosen one)
 *   ActionRow     a row that does something right away (log out, clear data): red when it is dangerous
 *   InfoRow       a read-only row
 */

/** A screen of Settings: the kit's header with a back button, and a scrolling, centred column. `index` of each Group eases the groups in one after another. */
export function SettingsPage({ title, crumb, children }: { title: string; /** The small line under the title ("Settings"). */ crumb?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const p = kp();
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <Hdr onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} backLabel="Go back">
        <View style={{ flex: 1, minWidth: 0 }}>
          <T k="h3" accessibilityRole="header" numberOfLines={1}>
            {title}
          </T>
          {crumb ? (
            <T k="tag" color={p.sub} numberOfLines={1}>
              {crumb}
            </T>
          ) : null}
        </View>
      </Hdr>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: Math.max(insets.bottom, 16) + 32 }} showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', maxWidth: 448, gap: 20, alignSelf: 'center' }}>{children}</View>
      </ScrollView>
    </View>
  );
}

/** A card of rows with lines between them, a small heading above (optional) and an explanatory note below (optional). */
export function Group({ label, note, index = 0, children }: { label?: string; note?: string; index?: number; children: ReactNode }) {
  const p = kp();
  const rows = Children.toArray(children).filter((c) => isValidElement(c));
  return (
    <Rise delay={Math.min(index, 6) * 50}>
      <Col gap={8}>
        {label ? (
          <T k="tag" accessibilityRole="header" color={p.sub} style={{ paddingHorizontal: 4 }}>
            {label}
          </T>
        ) : null}
        <View style={{ overflow: 'hidden', borderRadius: 22, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}`, marginBottom: 4 }}>
          {rows.map((row, i) => (
            <View key={i} style={i > 0 ? { borderTopWidth: 1.5, borderTopColor: p.line } : undefined}>
              {row}
            </View>
          ))}
        </View>
        {note ? (
          <T k="sm" color={p.sub} style={{ paddingHorizontal: 4 }}>
            {note}
          </T>
        ) : null}
      </Col>
    </Rise>
  );
}

type RowTone = 'primary' | 'secondary' | 'tertiary' | 'neutral' | 'danger';
const TONE: Record<RowTone, Tone> = { primary: 'blue', secondary: 'gold', tertiary: 'violet', neutral: 'grey', danger: 'rose' };

/** The rounded coloured square that holds a row's icon. */
export function IconTile({ icon, tone = 'primary' }: { icon: string; tone?: RowTone }) {
  return <Ico size="sm" tone={TONE[tone]} icon={icon} iconSize={20} />;
}

const ROW = { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 } as const;

/** A row that opens something. `value` is what is chosen now ("English"); `badge` draws attention (a dot, a short word). */
export function NavRow({ icon, art, tone, title, value, detail, badge, badgeTone = 'error', onPress }: { icon?: string; /** An illustrated icon, shown instead of `icon` (components/ui/ArtIcon). */ art?: ArtName; tone?: RowTone; title: string; value?: string; detail?: string; badge?: string; /** Red for something that needs attention (the default), blue for news. */ badgeTone?: 'error' | 'primary'; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={value ? `${title}, ${value}` : title} onPress={onPress} style={ROW}>
      {art ? <ArtIcon name={art} size={40} /> : icon ? <IconTile icon={icon} tone={tone} /> : null}
      <Col f1>
        <T w="800">{title}</T>
        {detail ? (
          <T k="sm" numberOfLines={2} color={p.sub}>
            {detail}
          </T>
        ) : null}
      </Col>
      {value ? (
        <T k="sm" numberOfLines={1} color={p.sub} style={{ maxWidth: '45%' }}>
          {value}
        </T>
      ) : null}
      {badge ? <KPill tone={badgeTone === 'primary' ? 'blue' : 'rose'} label={badge} upper /> : null}
      <Ms name="chevron_right" color={p.mute} />
    </Pressable>
  );
}

/** A setting that is on or off: its name, a line saying what it does, and the switch. The whole row can be pressed. */
export function ToggleRow({ icon, art, tone, title, help, value, onChange }: { icon?: string; /** An illustrated icon, shown instead of `icon` (components/ui/ArtIcon). */ art?: ArtName; tone?: RowTone; title: string; help?: string; value: boolean; onChange: (value: boolean) => void }) {
  const flip = (next: boolean) => {
    playEvent(next ? 'toggle.on' : 'toggle.off');
    onChange(next);
  };
  const p = kp();
  return (
    // With a line of help the row can run long, so the icon and the switch line up with the title instead of floating mid-row.
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityState={{ checked: value }} onPress={() => flip(!value)} style={help ? { ...ROW, alignItems: 'flex-start', paddingVertical: 12 } : ROW}>
      {art ? <ArtIcon name={art} size={40} /> : icon ? <IconTile icon={icon} tone={tone} /> : null}
      <Col f1>
        <T w="800">{title}</T>
        {help ? (
          <T k="sm" color={p.sub}>
            {help}
          </T>
        ) : null}
      </Col>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={flip}
        trackColor={{ true: K.blue, false: p.field }}
        ios_backgroundColor={p.field}
        style={help ? { marginTop: 1 } : undefined}
      />
    </Pressable>
  );
}

/** Kept for the reminder rows, which were written against the old name. */
export const SwitchRow = ToggleRow;

/** One choice among several: the chosen one shows a tick. */
export function ChoiceRow({ title, detail, selected, onPress }: { title: string; detail?: string; selected: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{ selected }} onPress={onPress} style={{ ...ROW, backgroundColor: selected ? p.tint : 'transparent' }}>
      <Col f1>
        <T w={selected ? '900' : '700'} color={selected ? p.onTint : p.text}>
          {title}
        </T>
        {detail ? (
          <T k="sm" color={p.sub}>
            {detail}
          </T>
        ) : null}
      </Col>
      {selected ? <Ms name="check_circle" color={p.primary} fill /> : <Ms name="radio_button_unchecked" color={p.mute} />}
    </Pressable>
  );
}

/** A row that does something at once. `danger` makes it red (log out of everything, delete). */
export function ActionRow({ icon, art, title, detail, danger = false, disabled = false, onPress }: { icon: string; /** An illustrated icon, shown instead of `icon`. */ art?: ArtName; title: string; detail?: string; danger?: boolean; disabled?: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={{ ...ROW, opacity: disabled ? 0.5 : 1 }}>
      {art ? <ArtIcon name={art} size={40} /> : <IconTile icon={icon} tone={danger ? 'danger' : 'neutral'} />}
      <Col f1>
        <T w="800" color={danger ? p.roseInk : p.text}>
          {title}
        </T>
        {detail ? (
          <T k="sm" color={p.sub}>
            {detail}
          </T>
        ) : null}
      </Col>
    </Pressable>
  );
}

/** A read-only row: a label and its value. */
export function InfoRow({ title, value }: { title: string; value: string }) {
  const p = kp();
  return (
    <View accessible accessibilityLabel={`${title}, ${value}`} style={ROW}>
      <T w="800" style={{ flex: 1 }}>
        {title}
      </T>
      <T k="sm" selectable color={p.sub}>
        {value}
      </T>
    </View>
  );
}

/** Free content inside a Group (a block of text, the voice preview) with the same padding as a row. */
export function Block({ children }: { children: ReactNode }) {
  return <View style={{ gap: 6, paddingHorizontal: 16, paddingVertical: 12 }}>{children}</View>;
}

/** The coloured card at the top of a Settings page that says what the page is for (boards "Settings"). */
export function SettingsHero({ tone, picture, icon, kicker, title, body, children }: { tone: 'violet' | 'teal' | 'orange' | 'gold'; picture?: number; icon?: string; kicker?: string; title: string; body?: string; children?: ReactNode }) {
  const p = kp();
  const look = {
    violet: { bg: p.violetBg, edge: K.violet, ink: p.violetInk },
    teal: { bg: p.tealBg, edge: '#14B8A6', ink: p.tealInk },
    orange: { bg: p.orangeBg, edge: K.orange, ink: p.orangeInk },
    gold: { bg: p.goldBg, edge: K.gold, ink: p.goldInk },
  }[tone];
  return (
    <Rise>
      <View style={{ borderRadius: 18, padding: 12, gap: 10, borderWidth: 1.5, borderColor: look.edge, backgroundColor: look.bg, boxShadow: `0 4px 0 0 ${look.edge}`, marginBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {picture !== undefined ? (
            <Image source={picture} contentFit="contain" style={{ width: 64, height: 64 }} accessibilityIgnoresInvertColors />
          ) : icon ? (
            <View style={{ width: 56, height: 56, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: look.edge }}>
              <Ms name={icon} fill size={28} color="#ffffff" />
            </View>
          ) : null}
          <Col gap={2} style={{ flex: 1 }}>
            {kicker ? (
              <T k="tag" color={look.ink}>
                {kicker}
              </T>
            ) : null}
            <T k="b" w="800">
              {title}
            </T>
            {body ? (
              <T k="sm" color={p.sub}>
                {body}
              </T>
            ) : null}
          </Col>
        </View>
        {children}
      </View>
    </Rise>
  );
}

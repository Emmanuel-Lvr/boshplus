import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { memo, useMemo, useRef, useState, type RefObject } from 'react';
import { View, type ViewInstance } from 'react-native';

import { getSpecializations, type AcademicPath, type Specialization } from '@/academic';
import { programmeArt } from '@/academic/subject-art';
import { Col, IconBtn, Ico, KPill, List, Ms, Pop, Row, RowI, SearchBox, T, kp, type Tone } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { SETUP_STEP_XP } from '@/data/onboarding';
import { useT } from '@/i18n';

/** Lower-case, accent-free text so "genie" finds "Génie". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** An icon for a programme, guessed from its field so the long list is easier to scan. */
function iconFor(field: string, title: string): { icon: string; tone: Tone } {
  const t = fold(`${field} ${title}`);
  if (/software|programm|logiciel/.test(t)) return { icon: 'code', tone: 'blue' };
  if (/network|reseau|telecom/.test(t)) return { icon: 'lan', tone: 'cyan' };
  if (/database|donnees/.test(t)) return { icon: 'database', tone: 'cyan' };
  if (/comput|informat/.test(t)) return { icon: 'computer', tone: 'cyan' };
  if (/account|compta/.test(t)) return { icon: 'calculate', tone: 'teal' };
  if (/bank|finance|banque/.test(t)) return { icon: 'account_balance', tone: 'teal' };
  if (/market|commerce|sales|vente/.test(t)) return { icon: 'storefront', tone: 'gold' };
  if (/manag|gestion|business|admin/.test(t)) return { icon: 'business_center', tone: 'teal' };
  if (/health|sante|nurs|medic|pharm|laborat/.test(t)) return { icon: 'medical_services', tone: 'rose' };
  if (/agri|food|aliment/.test(t)) return { icon: 'agriculture', tone: 'lime' };
  if (/electr/.test(t)) return { icon: 'bolt', tone: 'gold' };
  if (/civil|build|batiment|construct|archit/.test(t)) return { icon: 'apartment', tone: 'orange' };
  if (/mechan|mecan|auto|industr/.test(t)) return { icon: 'precision_manufacturing', tone: 'orange' };
  if (/tour|hotel|transport|logist/.test(t)) return { icon: 'luggage', tone: 'violet' };
  if (/journal|communic|media|graphic/.test(t)) return { icon: 'campaign', tone: 'pink' };
  return { icon: 'school', tone: 'violet' };
}

/** Picking a programme also says where its picture was, so the setup flow can fly it onto the player card. */
type OnSelect = (id: string, from?: RefObject<ViewInstance | null>) => void;

const ProgRow = memo(function ProgRow({ item, selected, last, onSelect, xpBadge }: { item: Specialization; selected: boolean; last: boolean; onSelect: OnSelect; xpBadge: boolean }) {
  const p = kp();
  const pic = useRef<ViewInstance>(null);
  const look = iconFor(item.blurb, item.title);
  const art = programmeArt(item.id);
  return (
    <RowI
      last={last}
      bg={selected ? p.tint : undefined}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={item.title}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onSelect(item.id, pic);
      }}
    >
      <View ref={pic} collapsable={false}>
      {/* The programme's picture (one of eight, by field), or the guessed icon when it has none. */}
      {art ? (
        <Image source={art} contentFit="contain" style={{ width: 36, height: 36 }} accessible={false} accessibilityIgnoresInvertColors />
      ) : selected ? (
        <Ico size="sm" icon={look.icon} fill="blue" />
      ) : (
        <Ico size="sm" icon={look.icon} tone={look.tone} />
      )}
      </View>
      <Col gap={4} f1>
        <T k="b" w={selected ? '800' : '700'}>
          {item.title}
        </T>
        {selected && xpBadge ? (
          <Row>
            <Pop>
              <KPill xp icon="bolt" label={`+${SETUP_STEP_XP} XP`} />
            </Pop>
          </Row>
        ) : null}
      </Col>
      {selected ? <GameIcon name="check_circle" size={24} /> : <Ms name="radio_button_unchecked" color={p.mute} />}
    </RowI>
  );
});

/**
 * Searchable list of the official HND / BTS specialties, grouped by the ministry's fields of study.
 * 100+ entries, so it filters as you type instead of scrolling a long list of cards.
 */
export function SpecialtyPicker({ path, selected, onSelect, xpBadge = true }: { path: AcademicPath; selected: string | null | undefined; onSelect: OnSelect; xpBadge?: boolean }) {
  const t = useT();
  const p = kp();
  const [query, setQuery] = useState('');
  const all = useMemo(() => getSpecializations(path), [path]);

  const groups = useMemo(() => {
    const q = fold(query.trim());
    const hits = q ? all.filter((x) => fold(`${x.title} ${x.blurb}`).includes(q)) : all;
    const byField = new Map<string, Specialization[]>();
    for (const x of hits) byField.set(x.blurb, [...(byField.get(x.blurb) ?? []), x]);
    return { hits: hits.length, fields: [...byField.entries()] };
  }, [all, query]);

  return (
    <Col gap={14}>
      <SearchBox
        value={query}
        onChangeText={setQuery}
        placeholder={t('picker.search', { n: all.length })}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        accessibilityLabel="Search programmes"
        right={query ? <IconBtn icon="close" label="Clear search" size={20} onPress={() => setQuery('')} /> : undefined}
      />

      {groups.hits === 0 ? (
        <T k="b" center color={p.sub} style={{ paddingVertical: 16 }}>
          {t('picker.none', { q: query.trim() })}
        </T>
      ) : (
        <List>
          <View accessibilityRole="radiogroup">
            {groups.fields.map(([field, items], gi) => (
              <View key={field}>
                <View style={{ minHeight: 36, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: p.halo, borderBottomWidth: 1.5, borderBottomColor: p.line, borderTopWidth: gi === 0 ? 0 : 1.5, borderTopColor: p.line }}>
                  <T k="tag" color={p.sub} style={{ flex: 1 }} accessibilityRole="header">
                    {field}
                  </T>
                  <T k="tag" color={p.mute}>
                    {items.length}
                  </T>
                </View>
                {items.map((item, i) => (
                  <ProgRow key={item.id} item={item} selected={selected === item.id} last={i === items.length - 1} onSelect={onSelect} xpBadge={xpBadge} />
                ))}
              </View>
            ))}
          </View>
        </List>
      )}
    </Col>
  );
}

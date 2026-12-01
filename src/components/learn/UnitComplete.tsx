import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Btn, Ms, T, kp } from '@/components/kit';
import { MascotImage } from '@/components/ollie/MascotImage';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { PopIn } from '@/components/ui/motion';
import { useSheetSound } from '@/hooks/use-sound';
import { useT } from '@/i18n';

/* Board "Unit finished": the moment the last lesson of a unit is done. Ollie with the trophy, the unit in numbers, then the
   unit test or the next unit. Shown once, when the student is back on the path. */

export interface UnitCompleteInfo {
  number: number;
  units: number;
  title: string;
  lessons: number;
  stars: number;
  maxStars: number;
  xp: number;
  /** The next unit, or null after the last one. */
  next: { number: number; title: string } | null;
  /** Whether the unit has a test to take (it has questions). */
  hasTest: boolean;
}

export function UnitCompleteModal({ info, onClose, onTest, onNext }: { info: UnitCompleteInfo | null; onClose: () => void; onTest: () => void; onNext: () => void }) {
  const t = useT();
  const p = kp();
  const insets = useSafeAreaInsets();
  useSheetSound(info !== null);
  if (!info) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: p.bg }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', gap: 16, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24, paddingHorizontal: 20 }}>
          <View style={{ width: 240, height: 230, alignItems: 'center', justifyContent: 'flex-end' }}>
            <ArtIcon name="ui-sparkles" size={40} style={{ position: 'absolute', left: 6, top: 18 }} />
            <ArtIcon name="ui-sparkles" size={32} style={{ position: 'absolute', right: 10, top: 50 }} />
            <PopIn>
              <MascotImage source={images.trophy} contentFit="contain" style={{ width: 200, height: 210 }} accessibilityLabel={t('lp.ollieTrophy')} />
            </PopIn>
          </View>
          <T k="tag" color={p.primary}>
            {t('lp.ucTag', { n: info.number, total: info.units }).toUpperCase()}
          </T>
          <T k="h1" center accessibilityRole="header">
            {t('lp.ucTitle', { unit: info.title })}
          </T>
          <T k="b" center color={p.sub}>
            {t('lp.ucBody')}
          </T>
          <View style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
            <Stat art="quest-lesson" value={String(info.lessons)} label={t('lp.ucLessons')} />
            <Stat art="ui-star" value={t('lp.ucStarsValue', { n: info.stars, max: info.maxStars })} label={t('lp.ucStars')} />
            <Stat art="icon-xp" value={String(info.xp)} label={t('lp.ucXp')} gold />
          </View>
          <View style={{ flex: 1, minHeight: 12 }} />
          <View style={{ alignSelf: 'stretch', gap: 12 }}>
            {info.hasTest ? <Btn label={t('lp.ucTest')} onPress={onTest} /> : null}
            <Btn tone={info.hasTest ? 'soft' : 'primary'} label={info.next ? t('lp.ucNext', { n: info.next.number, title: info.next.title }) : t('lp.ucBack')} onPress={onNext} />
          </View>
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('lp.close')}
          onPress={onClose}
          hitSlop={6}
          style={{ position: 'absolute', right: 16, top: insets.top + 8, width: 44, height: 44, borderRadius: 999, backgroundColor: p.halo, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ms name="close" color={p.text} />
        </Pressable>
      </View>
    </Modal>
  );
}

function Stat({ art, value, label, gold }: { art: ArtName; value: string; label: string; gold?: boolean }) {
  const p = kp();
  const ink = gold ? p.goldInk : p.text;
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        gap: 2,
        paddingVertical: 12,
        paddingHorizontal: 4,
        borderRadius: 16,
        backgroundColor: gold ? p.goldBg : p.card,
        boxShadow: `0 3px 0 0 ${gold ? '#f1d98a' : p.line}`,
      }}
    >
      <ArtIcon name={art} size={30} />
      <T k="h3" w="900" color={ink}>
        {value}
      </T>
      <T k="tag" color={gold ? p.goldInk : p.sub} center>
        {label.toUpperCase()}
      </T>
    </View>
  );
}

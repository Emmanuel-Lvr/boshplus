import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { languageLogos } from '@/assets';
import { T } from '@/components/kit';
import { Shelf, toolInk } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { LANGUAGES, type LanguageId } from '@/studytools/code/languages';
import { languageName, languageNote } from '@/studytools/code/words';

/** Each language is a cartridge that slides into Ollie's computer: its case, and the darker edge under it. */
const CASE: Record<LanguageId, readonly [string, string]> = {
  python: ['#2f6fe0', '#1f4fa8'],
  javascript: ['#c28a00', '#8f6500'],
  web: ['#0f766e', '#0a544e'],
  c: ['#5661b8', '#3b4590'],
  cpp: ['#2a4c9b', '#1a3270'],
  sql: ['#c2410c', '#8a2d07'],
};

export const CARTRIDGE = { w: 106, h: 86 };

/** One cartridge: gold pins on top, a coloured case and a white label. Drawn at its real size, whatever `w` and `h` are. */
export function Cartridge({ language, w = CARTRIDGE.w, h = CARTRIDGE.h, grey }: { language: LanguageId; w?: number; h?: number; /** An empty one: the download fills it with colour. */ grey?: boolean }) {
  const lang = useSettingsStore((s) => s.language);
  const k = h / CARTRIDGE.h;
  const [body, edge] = grey ? (['#cbc7dc', '#aeaac2'] as const) : CASE[language];
  const logo = h * 0.36;
  return (
    <View pointerEvents="none" accessible={false} style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: 16 * k, right: 16 * k, top: 0, flexDirection: 'row', justifyContent: 'space-between' }}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={{ width: 7 * k, height: 8 * k, borderTopLeftRadius: 2 * k, borderTopRightRadius: 2 * k, backgroundColor: grey ? '#dedbe9' : '#FFC93C' }} />
        ))}
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 7 * k, bottom: 0, borderTopLeftRadius: 12 * k, borderTopRightRadius: 12 * k, borderBottomLeftRadius: 8 * k, borderBottomRightRadius: 8 * k, overflow: 'hidden', backgroundColor: body }}>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 5 * k, backgroundColor: edge }} />
      </View>
      <View style={{ position: 'absolute', left: 8 * k, right: 8 * k, top: 15 * k, bottom: 12 * k, borderRadius: 7 * k, backgroundColor: grey ? '#f3f2f8' : '#ffffff', alignItems: 'center', justifyContent: 'center', gap: k }}>
        <Image source={languageLogos[language]} contentFit="contain" style={{ width: logo * 1.35, height: logo, opacity: grey ? 0.25 : 1 }} accessible={false} accessibilityIgnoresInvertColors />
        <T size={14 * k} lh={18 * k} w="900" color={grey ? '#77738f' : '#191930'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={{ paddingHorizontal: 3 }}>
          {languageName(language, lang)}
        </T>
      </View>
    </View>
  );
}

/** One cartridge on the shelf. It rises off the wood while a finger is on it. */
function OnShelf({ language, onPick }: { language: LanguageId; onPick: (l: LanguageId) => void }) {
  const t = useT();
  const lang = useSettingsStore((s) => s.language);
  const [held, setHeld] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('tl.code.newA11y', { name: languageName(language, lang), note: languageNote(language, lang) })}
      onPressIn={() => setHeld(true)}
      onPressOut={() => setHeld(false)}
      onPress={() => {
        haptic.select();
        playEvent('answer.pick');
        onPick(language);
      }}
      style={{ transform: [{ translateY: held ? -9 : 0 }] }}
    >
      <Cartridge language={language} />
    </Pressable>
  );
}

/** The six languages on two wooden shelves. `taken` leaves a gap where that cartridge was. */
export function CartridgeShelves({ onPick, taken }: { onPick: (l: LanguageId) => void; taken?: LanguageId }) {
  const c = toolInk();
  const rows = [LANGUAGES.slice(0, 3), LANGUAGES.slice(3)];
  return (
    <View style={{ gap: 14 }}>
      {rows.map((row, i) => (
        <View key={i}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10 }}>
            {row.map((l) => (l.id === taken ? <View key={l.id} style={{ width: CARTRIDGE.w, height: CARTRIDGE.h }} /> : <OnShelf key={l.id} language={l.id} onPick={onPick} />))}
          </View>
          <Shelf style={{ height: 10, borderTopLeftRadius: 3, borderTopRightRadius: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: c.plank }} />
        </View>
      ))}
    </View>
  );
}

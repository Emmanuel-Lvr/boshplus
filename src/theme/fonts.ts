import { MaterialSymbolsOutlined_400Regular, MaterialSymbolsOutlined_400Regular_Filled } from '@expo-google-fonts/material-symbols-outlined';
import {
  NunitoSans_400Regular,
  NunitoSans_500Medium,
  NunitoSans_600SemiBold,
  NunitoSans_700Bold,
  NunitoSans_800ExtraBold,
  NunitoSans_900Black,
} from '@expo-google-fonts/nunito-sans';
import { LilitaOne_400Regular } from '@expo-google-fonts/lilita-one';

export type FontWeight = '400' | '500' | '600' | '700' | '800' | '900';

/** One loaded font file per weight — React Native does not synthesise weights for custom fonts. */
export const FONT_ASSETS = {
  MaterialSymbolsOutlined_400Regular,
  /** The same icons filled in (the redesign's `fill` icons). Same codepoints as the outlined file. */
  MaterialSymbolsOutlined_400Regular_Filled,
  NunitoSans_400Regular,
  NunitoSans_500Medium,
  NunitoSans_600SemiBold,
  NunitoSans_700Bold,
  NunitoSans_800ExtraBold,
  NunitoSans_900Black,
  /** A chunky, rounded game font for big fun numbers (the streak count). SIL Open Font License. */
  LilitaOne_400Regular,
};

const FAMILY_BY_WEIGHT: Record<FontWeight, keyof typeof FONT_ASSETS> = {
  '400': 'NunitoSans_400Regular',
  '500': 'NunitoSans_500Medium',
  '600': 'NunitoSans_600SemiBold',
  '700': 'NunitoSans_700Bold',
  '800': 'NunitoSans_800ExtraBold',
  '900': 'NunitoSans_900Black',
};

export const fontFamilyForWeight = (weight: FontWeight) => FAMILY_BY_WEIGHT[weight];

/** The fun display font, for big playful numbers. It has one weight: do not set fontWeight with it. */
export const FUN_FONT = 'LilitaOne_400Regular';

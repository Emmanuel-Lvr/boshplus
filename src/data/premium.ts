import type { StringKey } from '@/i18n';

/** What BoshPlus Premium really includes today. Nothing is listed here that the app does not do. The words live in src/i18n/strings.ts. */
export const premiumPerks: { icon: string; bg: string; fg: string; title: StringKey; text: StringKey }[] = [
  { icon: 'auto_stories', bg: 'rgba(253,199,58,0.2)', fg: '#775a00', title: 'premium.perk1.title', text: 'premium.perk1.text' },
  { icon: 'picture_as_pdf', bg: 'rgba(61,90,254,0.1)', fg: '#183ce6', title: 'premium.perk2.title', text: 'premium.perk2.text' },
];

/** Said on the Premium screen so nobody thinks they must pay to study. */
export const alwaysFree: StringKey[] = ['premium.free1', 'premium.free2', 'premium.free3', 'premium.free4'];

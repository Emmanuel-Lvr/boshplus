export interface SystemVoice {
  identifier: string;
  name: string;
  language: string;
  quality?: string;
}

/** Voices that are jokes (or the old robotic ones: Kathy, Vicki, Bruce...) rather than natural speech. */
const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|bruce|vicki|victoria|agnes|hysterical|deranged|grandma|grandpa|princess|eddy|flo|reed|rocko|sandy|shelley)\b/i;

/** How natural a voice installed on the phone sounds. `basic` is the small voice every phone has, which sounds robotic. */
export type VoiceTier = 'premium' | 'enhanced' | 'basic';

/**
 * Premium and Enhanced voices are a download on iPhones (Settings > Accessibility > Spoken Content > Voices); Android's
 * network and neural voices need data. Expo reports only `Enhanced` as a quality, so Premium is read from the name
 * ("Zoe (Premium)") and from Apple's identifiers (com.apple.voice.premium.en-US.Zoe).
 */
export function voiceTier(v: SystemVoice): VoiceTier {
  const text = `${v.name} ${v.identifier} ${v.quality ?? ''}`;
  if (/premium/i.test(text)) return 'premium';
  if (/enhanced|neural|wavenet|network|natural/i.test(text)) return 'enhanced';
  return 'basic';
}

function score(v: SystemVoice, language: string): number {
  if (NOVELTY.test(v.name)) return -100;
  let s = 0;
  const tier = voiceTier(v);
  if (tier === 'premium') s += 40;
  else if (tier === 'enhanced') s += 30;
  if (/compact|eloquence/i.test(`${v.name} ${v.identifier}`)) s -= 20;
  // The speaker's own variety: UK English is closest to what Cameroonian students hear, then US; France for French.
  if (language === 'en') s += /en[-_]gb/i.test(v.language) ? 6 : /en[-_]us/i.test(v.language) ? 4 : /en[-_](za|au|ie)/i.test(v.language) ? 3 : 0;
  if (language === 'fr') s += /fr[-_]fr/i.test(v.language) ? 6 : /fr[-_]ca/i.test(v.language) ? 2 : 0;
  return s;
}

/** The most natural-sounding voice the phone has for a language, or undefined to let the phone choose. */
export function chooseVoice(voices: SystemVoice[], language: 'en' | 'fr'): SystemVoice | undefined {
  const same = voices.filter((v) => v.language.toLowerCase().startsWith(language));
  const best = [...same].sort((a, b) => score(b, language) - score(a, language))[0];
  return best && score(best, language) > -100 ? best : undefined;
}

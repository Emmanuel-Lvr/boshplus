/**
 * Which licences BoshPlus may reuse commercially, and how to credit each source. Checked file by file for pictures (Commons
 * gives every file its own licence) and once per project for text (all of Wikipedia's text is CC BY-SA 4.0, all of
 * Wikidata is CC0).
 *
 * Allowed: public domain, CC0, CC BY and CC BY-SA (any version). Share-alike means that what we adapt from such a source
 * must be shared under the same licence; that is why every adapted lesson keeps its sources and licence (see lessons/).
 * Refused: anything NonCommercial (NC) or NoDerivatives (ND), GFDL-only, "fair use", and anything we cannot identify.
 */

export interface LicenceInfo {
  /** Short name as shown to students, e.g. "CC BY-SA 4.0". */
  name: string;
  url: string | null;
  /** Credit to the author is required. */
  attribution: boolean;
  /** Adaptations must keep the same licence. */
  shareAlike: boolean;
}

export const WIKIPEDIA_TEXT: LicenceInfo = { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/', attribution: true, shareAlike: true };
export const WIKIDATA: LicenceInfo = { name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', attribution: false, shareAlike: false };
/** What BoshPlus itself writes or draws. */
export const BOSHPLUS: LicenceInfo = { name: 'BoshPlus', url: null, attribution: false, shareAlike: false };

/**
 * Reads a licence as Commons' extmetadata names it ("CC BY-SA 4.0", "Public domain", "CC0", "cc-by-3.0") and says whether we
 * may use it. Returns null when it is not allowed or not recognised: such a file is never stored.
 */
export function classifyLicence(shortName: string | undefined, url?: string): LicenceInfo | null {
  const raw = (shortName ?? '').trim();
  const s = raw.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!s) return null;
  if (/\bnc\b|non ?commercial|\bnd\b|no ?deriv|fair use|non free|gfdl only/.test(s)) return null;
  if (/^(public domain|pd\b|pd |cc0|cc zero)/.test(s) || s === 'pd' || /no restrictions/.test(s)) {
    return { name: s.startsWith('cc0') || s.startsWith('cc zero') ? 'CC0 1.0' : 'Public domain', url: url ?? null, attribution: false, shareAlike: false };
  }
  const cc = s.match(/^cc by( sa)?(?: (\d(?:\.\d)?))?/);
  if (cc) {
    const sa = !!cc[1];
    const version = cc[2] ?? '';
    return {
      name: `CC BY${sa ? '-SA' : ''}${version ? ` ${version}` : ''}`,
      url: url ?? (version ? `https://creativecommons.org/licenses/by${sa ? '-sa' : ''}/${version}/` : null),
      attribution: true,
      shareAlike: sa,
    };
  }
  return null;
}

/** The credit line for a Wikipedia article (TASL: title, author, source, licence). */
export function wikipediaAttribution(title: string, lang: 'en' | 'fr'): string {
  return lang === 'fr'
    ? `« ${title} », Wikipédia (contributeurs de Wikipédia), sous licence ${WIKIPEDIA_TEXT.name}`
    : `"${title}", Wikipedia (Wikipedia contributors), licensed under ${WIKIPEDIA_TEXT.name}`;
}

/** The credit line for a Commons picture. */
export function commonsAttribution(artist: string, licence: LicenceInfo): string {
  const who = artist.trim() || 'Unknown author';
  return `${who}, ${licence.name}, via Wikimedia Commons`.slice(0, 600);
}

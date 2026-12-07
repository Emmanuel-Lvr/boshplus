/**
 * The fixed rules that keep contact details out of the forum, shared by the server's safety check
 * (src/server/community-safety.ts) and the app, which uses them to show the student which part of their post was kept
 * private (board 4, "Ollie kept this private"). Plain text rules only: no network, no AI.
 */

/** Invisible characters and look-alikes used to dodge the rules ("0 6 7 7 ...", zero-width spaces between letters). */
export function flatten(text: string): string {
  return text.normalize('NFKC').replace(/[​-‏⁠﻿]/g, '');
}

/** A run of digits long enough to be a phone number, allowing spaces, dashes, brackets and a leading + between them (not dots: 3.14159265 is maths). */
export const PHONE = /(?:\+?\d[ \-()]{0,2}){9,}/;
export const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/;
export const LINK = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]{2,}\.(?:com|net|org|io|cm|me|co|app|xyz|ly|link|info|biz|tv|gg)\b/i;
/** Pointing a stranger to another app: "dm me", "add me on whatsapp", "my insta is". */
export const CONTACT_INTENT = /\b(?:dm|inbox|text|call|whats\s?app|message|add|contact)\s+me\b|\b(?:my|me\s+on)\s+(?:whats\s?app|telegram|snap(?:chat)?|insta(?:gram)?|tiktok|facebook|fb|discord)\b|\bwhats\s?app\s+(?:me|number|no)\b/i;

/** Exam years ("papers 2019 2020 2021") are digits too, but not a phone number. Same length, so places in the text stay put. */
const withoutYears = (text: string) => text.replace(/\b(?:19|20)\d{2}\b/g, 'YYYY');

export type ContactKind = 'phone' | 'email' | 'link' | 'handle';

export interface ContactFinding {
  kind: ContactKind;
  /** The flattened text the place is in, and where the contact detail starts and ends in it. */
  text: string;
  start: number;
  end: number;
}

/** The first contact detail in the text, or null when there is none. */
export function findContact(raw: string): ContactFinding | null {
  const text = flatten(raw);
  const checks: [ContactKind, RegExp, string][] = [
    ['phone', PHONE, withoutYears(text)],
    ['email', EMAIL, text],
    ['link', LINK, text],
    ['handle', CONTACT_INTENT, text],
  ];
  for (const [kind, rule, haystack] of checks) {
    const m = rule.exec(haystack);
    if (m) return { kind, text, start: m.index, end: m.index + m[0].trimEnd().length };
  }
  return null;
}

/** The contact detail itself with most of it hidden ("6•• ••• •••"), so the sheet can point at it without repeating it. */
export function maskContact(part: string, kind: ContactKind): string {
  if (kind === 'handle') return part;
  let shown = 0;
  return part.replace(/[^\s\-()+@.]/g, (ch) => (shown++ < (kind === 'phone' ? 1 : 2) ? ch : '•'));
}

/** A short piece of the text around the contact detail: some words before it, the masked detail, a few words after. */
export function contactExcerpt(f: ContactFinding): { before: string; masked: string; after: string } {
  const before = f.text.slice(Math.max(0, f.start - 48), f.start);
  const after = f.text.slice(f.end, f.end + 24);
  return { before: (f.start > 48 ? '…' : '') + before.replace(/^\S*\s/, f.start > 48 ? '' : '$&'), masked: maskContact(f.text.slice(f.start, f.end), f.kind), after: after + (f.end + 24 < f.text.length ? '…' : '') };
}

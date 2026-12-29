/** An invite code: three letters of a first name and four characters, shown with a dash ("ADA-7K2M"). */

/** Where a code's link points: a page of the website that shows the code and how to get the app. */
export const INVITE_SITE = 'https://boshplus.vercel.app/i/';

export const CODE_LENGTH = 7;

/** What was typed or pasted, as the seven characters of a code (fewer while typing). A pasted link works too. */
export function cleanCode(raw: string): string {
  const link = /\/i\/([A-Za-z0-9-]+)/.exec(raw);
  return (link ? link[1] : raw).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

export const isCode = (code: string) => /^[A-Z]{3}[2-9A-HJKMNP-Z]{4}$/.test(code);

export const withDash = (code: string) => (code.length > 3 ? `${code.slice(0, 3)}-${code.slice(3)}` : code);

export const inviteLink = (code: string) => `${INVITE_SITE}${withDash(cleanCode(code))}`;

/**
 * The email rule, shared by the forms (client) and lib/validate.ts (server). It is Zod's own default email
 * pattern (zod/v4/core regexes.email), copied here so the browser can check an address without loading Zod.
 */
export const EMAIL_PATTERN = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

/** Same steps as `email` in lib/validate.ts: trim, lower-case, at most 254 characters, then the pattern. */
export const isEmail = (v: string) => {
  const s = v.trim().toLowerCase();
  return s.length <= 254 && EMAIL_PATTERN.test(s);
};

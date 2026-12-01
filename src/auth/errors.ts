/**
 * Clerk's errors, in words a student can act on. Clerk sends a code for each kind of failure; the messages it writes
 * itself are for developers. Anything not recognised falls back to a safe general sentence, never to raw technical text.
 */

export type AuthContext = 'sign-up' | 'sign-in' | 'code';

export const GENERAL_ERROR = 'Something went wrong. Please try again.';

/** What a failed request says when the phone is offline; screens can spot it to show their "You’re offline" card instead. */
export const NETWORK_ERROR = "Can’t reach the server. Check your internet connection and try again.";

/** Signing up with an email that already has an account: the screen offers Log in instead. */
export const EMAIL_TAKEN_ERROR = 'That email already has an account. Try logging in instead.';

/** Too many tries in a row: the screen shows a short break instead of a red error. */
export const TOO_MANY_ERROR = 'Too many tries. Please wait a minute and try again.';

interface ClerkErrorShape {
  code?: unknown;
  message?: unknown;
  longMessage?: unknown;
  errors?: { code?: unknown; message?: unknown; longMessage?: unknown }[];
}

/**
 * The code Clerk attached to an error. A failed request comes back as a ClerkAPIResponseError whose own code is always the
 * generic "api_response_error"; the real reason ("form_password_incorrect", "form_identifier_exists") is on the first
 * item of its `errors` list. So the specific code wins, and the outer one is used only when there is nothing more specific.
 */
export function errorCode(error: unknown): string | null {
  const e = error as ClerkErrorShape | null;
  const inner = e?.errors?.[0]?.code;
  if (typeof inner === 'string') return inner;
  return typeof e?.code === 'string' ? e.code : null;
}

/** Everything Clerk wrote about the problem, for spotting facts in it (never shown to the student as it is). */
function clerkText(error: unknown): string {
  const e = error as ClerkErrorShape | null;
  const parts = [e?.errors?.[0]?.longMessage, e?.errors?.[0]?.message, e?.longMessage, e?.message];
  return parts.filter((p): p is string => typeof p === 'string').join(' ');
}

/** A dropped connection reaches us as a plain error ("ClerkJS: Network error at ...") with no code at all, so the wording is checked too. */
export function isNetworkError(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'network_error' || code === 'clerk_network_error' || /network (error|connection|request failed)|failed to fetch|fetch failed/i.test(clerkText(error));
}

export function friendlyAuthError(error: unknown, context: AuthContext): string {
  const code = errorCode(error);
  switch (code) {
    case 'form_identifier_exists':
      return EMAIL_TAKEN_ERROR;
    // Sign-in failures all say the same thing, so nobody can use them to find out which emails have an account.
    case 'form_password_incorrect':
    case 'form_identifier_not_found':
    case 'strategy_for_user_invalid':
    case 'form_password_validation_failed':
      return context === 'sign-up' ? 'Check your password and try again.' : "That email and password don’t match. Check them and try again.";
    case 'form_password_pwned':
      return 'That password has appeared in a data leak. Please choose a different one.';
    case 'form_password_length_too_short': {
      // The minimum is a setting in the Clerk dashboard, so take the number from Clerk's own sentence ("15 characters or more").
      const minimum = /(\d+)\s+characters/i.exec(clerkText(error))?.[1];
      return `Use at least ${minimum ?? 8} characters for your password.`;
    }
    case 'form_password_not_strong_enough':
    case 'form_password_size_in_bytes_exceeded':
      return 'Choose a stronger password: mix letters, numbers and symbols.';
    case 'form_param_format_invalid':
    case 'form_param_nil':
      return context === 'code' ? 'Enter the code from your email.' : 'Check your email address.';
    case 'form_code_incorrect':
    case 'verification_failed':
    case 'form_code_invalid':
      return "That code isn’t right. Check it and try again.";
    case 'verification_expired':
    case 'form_code_expired':
      return 'That code has expired. Tap Resend to get a new one.';
    case 'too_many_requests':
    case 'rate_limit_exceeded':
      return TOO_MANY_ERROR;
    case 'session_exists':
      return "You’re already signed in.";
    case 'network_error':
    case 'clerk_network_error':
      return NETWORK_ERROR;
    case 'user_locked':
    case 'user_banned':
      return 'This account is locked for now. Please try again later or contact support.';
    default:
      return isNetworkError(error) ? NETWORK_ERROR : GENERAL_ERROR;
  }
}

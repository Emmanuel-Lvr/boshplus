/**
 * Clerk's errors, in words a student can act on. Clerk sends a code for each kind of failure; the messages it writes
 * itself are for developers. Anything not recognised falls back to a safe general sentence, never to raw technical text.
 */

export type AuthContext = 'sign-up' | 'sign-in' | 'code';

export const GENERAL_ERROR = 'Something went wrong. Please try again.';

/** The code Clerk attached to an error, whichever shape it came in (a ClerkError, or an older API response error). */
export function errorCode(error: unknown): string | null {
  const e = error as { code?: unknown; errors?: { code?: unknown }[] } | null;
  if (typeof e?.code === 'string') return e.code;
  const first = e?.errors?.[0]?.code;
  return typeof first === 'string' ? first : null;
}

export function friendlyAuthError(error: unknown, context: AuthContext): string {
  const code = errorCode(error);
  switch (code) {
    case 'form_identifier_exists':
      return 'That email already has an account. Try logging in instead.';
    // Sign-in failures all say the same thing, so nobody can use them to find out which emails have an account.
    case 'form_password_incorrect':
    case 'form_identifier_not_found':
    case 'strategy_for_user_invalid':
    case 'form_password_validation_failed':
      return context === 'sign-up' ? 'Check your password and try again.' : "That email and password don't match. Check them and try again.";
    case 'form_password_pwned':
      return 'That password has appeared in a data leak. Please choose a different one.';
    case 'form_password_length_too_short':
      return 'Use at least 8 characters for your password.';
    case 'form_password_not_strong_enough':
    case 'form_password_size_in_bytes_exceeded':
      return 'Choose a stronger password: mix letters, numbers and symbols.';
    case 'form_param_format_invalid':
    case 'form_param_nil':
      return context === 'code' ? 'Enter the code from your email.' : 'Check your email address.';
    case 'form_code_incorrect':
    case 'verification_failed':
    case 'form_code_invalid':
      return "That code isn't right. Check it and try again.";
    case 'verification_expired':
    case 'form_code_expired':
      return 'That code has expired. Tap Resend to get a new one.';
    case 'too_many_requests':
    case 'rate_limit_exceeded':
      return 'Too many tries. Please wait a minute and try again.';
    case 'session_exists':
      return "You're already signed in.";
    case 'network_error':
    case 'clerk_network_error':
      return "Can't reach the server. Check your internet connection and try again.";
    case 'user_locked':
    case 'user_banned':
      return 'This account is locked for now. Please try again later or contact support.';
    default:
      return typeof (error as { name?: unknown } | null)?.name === 'string' && /network/i.test(String((error as { message?: unknown }).message ?? '')) ? "Can't reach the server. Check your internet connection and try again." : GENERAL_ERROR;
  }
}

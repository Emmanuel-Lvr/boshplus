/**
 * Compile-time check, nothing runs. Clerk's real sign-up and sign-in objects must fit the small descriptions in
 * flows.ts, which are what the flow tests use. If a Clerk upgrade changes a method, this file stops compiling.
 */
import type { useSignIn, useSignUp } from '@clerk/expo';

import type { SignInLike, SignUpLike } from './flows';

type RealSignUp = ReturnType<typeof useSignUp>['signUp'];
type RealSignIn = ReturnType<typeof useSignIn>['signIn'];

export const signUpFits = (real: RealSignUp): SignUpLike => real;
export const signInFits = (real: RealSignIn): SignInLike => real;

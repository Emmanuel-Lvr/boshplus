import { draftToProfile, SETUP_STEP_XP } from '@/data/onboarding';
import { useAcademicStore } from '@/store/academic';
import { getOnboardingDraft, useOnboardingStore } from '@/store/onboarding';
import { useUserStore } from '@/store/user';

/**
 * Account creation is the last step of onboarding. Once the account exists (or, without accounts, once the form is
 * filled in), this turns the wizard's answers into the student's one academic profile, saves their first name and email,
 * and pays out the setup XP once. Nothing in here depends on how the account was made. Returns the XP it paid out (0 if
 * it was paid before), for the "You’re in" screen.
 */
export function finishSignUp({ name, email }: { name: string; email: string }): number {
  const user = useUserStore.getState();
  user.setName(name.trim().split(/\s+/)[0] || 'Student');
  user.setEmail(email.trim().toLowerCase());
  const onboarding = useOnboardingStore.getState();
  if (onboarding.avatar) user.setAvatar(onboarding.avatar);
  let paid = 0;
  if (!onboarding.granted) {
    paid = onboarding.earnedSteps.length * SETUP_STEP_XP;
    user.grantXp(paid);
    onboarding.markGranted();
  }
  // The wizard's answers become the one academic profile; from here on the app reads only the profile.
  const profile = draftToProfile(getOnboardingDraft());
  if (profile) {
    useAcademicStore.getState().commit(profile);
    onboarding.clearAnswers();
  }
  return paid;
}

import { draftToProfile, SETUP_STEP_XP } from '@/data/onboarding';
import { useAcademicStore } from '@/store/academic';
import { getOnboardingDraft, useOnboardingStore } from '@/store/onboarding';
import { useUserStore } from '@/store/user';

/**
 * Account creation is the last step of onboarding. Once the account exists (or, without accounts, once the form is
 * filled in), this turns the wizard's answers into the student's one academic profile, saves their first name and email,
 * and pays out the setup XP once. Nothing in here depends on how the account was made.
 */
export function finishSignUp({ name, email }: { name: string; email: string }): void {
  const user = useUserStore.getState();
  user.setName(name.trim().split(/\s+/)[0] || 'Student');
  user.setEmail(email.trim().toLowerCase());
  const onboarding = useOnboardingStore.getState();
  if (onboarding.avatar) user.setAvatar(onboarding.avatar);
  if (!onboarding.granted) {
    user.grantXp(onboarding.earnedSteps.length * SETUP_STEP_XP);
    onboarding.markGranted();
  }
  // The wizard's answers become the one academic profile; from here on the app reads only the profile.
  const profile = draftToProfile(getOnboardingDraft());
  if (profile) {
    useAcademicStore.getState().commit(profile);
    onboarding.clearAnswers();
  }
}

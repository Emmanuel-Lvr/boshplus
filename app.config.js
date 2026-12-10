// The app's settings live in app.json; this file only adjusts them for one kind of build.
//
// A build signed with a free Apple ID (an Xcode "personal team", no paid Apple Developer membership) may not ask for push
// notifications or Sign in with Apple, or Xcode refuses to sign it. With BOSHPLUS_FREE_SIGNING=1 the build leaves both out. The
// home-screen widget (its App Group IS allowed on a free account) and the app's own reminders still work; phone alerts from the
// server and the "Sign in with Apple" button do not, in that build only. Such a build stops opening after 7 days (Apple's rule).
//
//   BOSHPLUS_FREE_SIGNING=1 APPLE_TEAM_ID=<team id> npx expo prebuild --platform ios --clean
//   BOSHPLUS_FREE_SIGNING=1 APPLE_TEAM_ID=<team id> npx expo run:ios --device
//
// Such a build also asks EAS Update for new code on the "preview" channel (BOSHPLUS_UPDATE_CHANNEL picks another), like an EAS
// preview build does: publish with `npx eas-cli@latest update --channel preview`. EAS builds take their channel from eas.json.
//
// Without the variable (EAS builds, Expo Go, `expo start`) nothing changes.
const { withEntitlementsPlist } = require('expo/config-plugins');

const PAID_ONLY = ['aps-environment', 'com.apple.developer.applesignin'];

// Listed FIRST: an entitlements change from an earlier plugin runs after those of later ones, so this one has the last word
// over expo-notifications and @clerk/expo, which add these entitlements.
const withoutPaidOnlyEntitlements = (config) =>
  withEntitlementsPlist(config, (mod) => {
    for (const key of PAID_ONLY) delete mod.modResults[key];
    return mod;
  });

module.exports = ({ config }) => {
  if (!process.env.BOSHPLUS_FREE_SIGNING) return config;
  // APPLE_TEAM_ID (the personal team's ID, shown in Xcode > Settings > Accounts) signs every target without Xcode asking.
  const ios = process.env.APPLE_TEAM_ID ? { ...config.ios, appleTeamId: process.env.APPLE_TEAM_ID } : config.ios;
  const channel = process.env.BOSHPLUS_UPDATE_CHANNEL || 'preview';
  const updates = { ...config.updates, requestHeaders: { ...config.updates?.requestHeaders, 'expo-channel-name': channel } };
  return { ...config, ios, updates, plugins: [withoutPaidOnlyEntitlements, ...config.plugins] };
};

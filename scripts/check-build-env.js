#!/usr/bin/env node
/**
 * Runs at the start of every cloud build (EAS calls the `eas-build-pre-install` script in package.json) and stops a build
 * that would produce a broken app, with a message saying what to fix, instead of finding out on a student's phone:
 *
 *  - No Clerk key: the app falls back to its old placeholder login, which does not check passwords at all.
 *  - No server address (`origin` of the expo-router plugin in app.json): the app's own calls (the tutor, the scanner,
 *    cloud sync) have nowhere to go, and every AI feature just fails.
 *  - A test Clerk key in the production build: real students would sign up on the test instance.
 *
 * Only the `preview` and `production` builds are checked; `development` builds are for programmers. Plain Node, no packages,
 * so it works before dependencies are installed.
 */

const CHECKED_PROFILES = ['preview', 'production'];

/** The `origin` given to the expo-router plugin in app.json, or null. */
function routerOrigin(appJson) {
  const plugins = (appJson && appJson.expo && appJson.expo.plugins) || [];
  for (const plugin of plugins) {
    if (Array.isArray(plugin) && plugin[0] === 'expo-router') return (plugin[1] && plugin[1].origin) || null;
  }
  return null;
}

/** What is wrong with this build, as a list of sentences. Empty means it is fine to go ahead. */
function checkBuildEnv({ profile, env, appJson }) {
  if (!CHECKED_PROFILES.includes(profile)) return [];
  const problems = [];

  const key = (env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || '').trim();
  if (!key.startsWith('pk_')) {
    problems.push(
      'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is missing. Without it the app would ship the old placeholder login, which does not check passwords. ' +
        'Add it to this profile\'s "env" in eas.json, or set it with: npx eas-cli env:set --environment preview --name EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY --visibility plaintext --value pk_...',
    );
  } else if (profile === 'production' && !key.startsWith('pk_live_')) {
    problems.push('The production build is using a Clerk test key (pk_test_...). Create a production Clerk instance and use its pk_live_... key, or build the "preview" profile instead.');
  }

  const origin = routerOrigin(appJson);
  if (!origin || !/^https:\/\/[^\s/]+/.test(origin)) {
    problems.push(
      'The server address is not set. In app.json, give the expo-router plugin the URL of your deployed server: ["expo-router", { "origin": "https://your-app.expo.app" }]. ' +
        'Deploy it first (see docs/first-test-build.md). Without it the tutor, scanner, voice and cloud sync cannot work.',
    );
  }
  return problems;
}

function main() {
  const profile = process.env.EAS_BUILD_PROFILE;
  if (!profile) return 0; // not a cloud build: nothing to check
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const appJson = require('../app.json');
  const problems = checkBuildEnv({ profile, env: process.env, appJson });
  if (problems.length === 0) {
    console.log(`[check-build-env] "${profile}" build: configuration looks complete.`);
    return 0;
  }
  console.error(`\n[check-build-env] This "${profile}" build would not work. Fix the following and build again:\n`);
  problems.forEach((p, i) => console.error(`  ${i + 1}. ${p}\n`));
  return 1;
}

module.exports = { checkBuildEnv, routerOrigin };

if (require.main === module) process.exit(main());

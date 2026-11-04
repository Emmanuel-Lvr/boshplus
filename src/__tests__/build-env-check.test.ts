import { describe, expect, it } from '@jest/globals';

// The script is plain Node (it runs before packages are installed), so it is loaded as such.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { checkBuildEnv, routerOrigin } = require('../../scripts/check-build-env.js') as {
  checkBuildEnv: (input: { profile?: string; env: Record<string, string | undefined>; appJson: unknown }) => string[];
  routerOrigin: (appJson: unknown) => string | null;
};

const withOrigin = (origin?: string) => ({ expo: { plugins: ['expo-secure-store', ['expo-router', origin ? { origin } : {}]] } });
const bare = { expo: { plugins: ['expo-router'] } };
const TEST_KEY = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_abc' };
const LIVE_KEY = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_abc' };

describe('the cloud-build check', () => {
  it('lets a complete preview build through', () => {
    expect(checkBuildEnv({ profile: 'preview', env: TEST_KEY, appJson: withOrigin('https://boshplus.expo.app') })).toEqual([]);
  });

  it('does not check development builds, or a build outside the cloud', () => {
    expect(checkBuildEnv({ profile: 'development', env: {}, appJson: bare })).toEqual([]);
    expect(checkBuildEnv({ profile: undefined, env: {}, appJson: bare })).toEqual([]);
  });

  it('stops a build with no Clerk key, because the app would ship a login that does not check passwords', () => {
    const problems = checkBuildEnv({ profile: 'preview', env: {}, appJson: withOrigin('https://x.expo.app') });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is missing/);
    expect(problems[0]).toMatch(/does not check passwords/);
    expect(checkBuildEnv({ profile: 'preview', env: { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: '   ' }, appJson: withOrigin('https://x.expo.app') })).toHaveLength(1);
    expect(checkBuildEnv({ profile: 'preview', env: { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'sk_test_secret' }, appJson: withOrigin('https://x.expo.app') })).toHaveLength(1);
  });

  it('stops a build that does not know where its server is', () => {
    for (const appJson of [bare, withOrigin(), withOrigin(''), withOrigin('http://192.168.1.5:8081'), withOrigin('not a url'), { expo: {} }, null]) {
      const problems = checkBuildEnv({ profile: 'preview', env: TEST_KEY, appJson });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/server address is not set/);
    }
  });

  it('reports every problem at once, so one failed build is enough to see them all', () => {
    expect(checkBuildEnv({ profile: 'preview', env: {}, appJson: bare })).toHaveLength(2);
  });

  it('refuses a test Clerk key in the production build, and accepts a live one', () => {
    const problems = checkBuildEnv({ profile: 'production', env: TEST_KEY, appJson: withOrigin('https://boshplus.expo.app') });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/production build is using a Clerk test key/);
    expect(checkBuildEnv({ profile: 'production', env: LIVE_KEY, appJson: withOrigin('https://boshplus.expo.app') })).toEqual([]);
  });

  it('finds the server address in the router plugin, wherever the plugin is in the list', () => {
    expect(routerOrigin(withOrigin('https://boshplus.expo.app'))).toBe('https://boshplus.expo.app');
    expect(routerOrigin(bare)).toBeNull();
    expect(routerOrigin(null)).toBeNull();
  });

  it('is the check this project\'s real app.json and eas.json are held to', () => {
    const eas = require('../../eas.json') as { build: Record<string, { env?: Record<string, string> }> };
    // The test build carries its Clerk key in eas.json; the production build must be given a live one separately.
    expect(eas.build.preview.env?.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY).toMatch(/^pk_/);
    expect(eas.build.production.env?.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY).toBeUndefined();
    const app = require('../../app.json') as { expo: { ios: { bundleIdentifier: string }; android: { package: string } } };
    expect(app.expo.ios.bundleIdentifier).toBe('com.boshplus.app');
    expect(app.expo.android.package).toBe('com.boshplus.app');
    // Builds call the server deployed on EAS Hosting (docs/deploy.md).
    expect(routerOrigin(app)).toBe('https://boshplus.expo.app');
  });
});

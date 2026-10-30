// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    // website/ is the Next.js marketing site, with its own lint setup.
    ignores: ["dist/*", "website/**"],
  }
]);

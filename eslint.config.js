// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    // website/ is the Next.js marketing site, with its own lint setup. src/lab3d/studio holds the browser scripts of the
    // 3D lab (they run inside a web view, not React Native) and studio.generated.ts is built from them.
    ignores: ["dist/*", "website/**", "src/lab3d/studio/**", "src/lab3d/studio.generated.ts"],
  }
]);

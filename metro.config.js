const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// website/ is the separate Next.js marketing site: keep it (and its node_modules) out of the app bundle.
const websiteDir = path.join(__dirname, 'website').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const blockList = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(blockList) ? blockList : blockList ? [blockList] : []),
  new RegExp(`^${websiteDir}[/\\\\].*`),
];

module.exports = withNativeWind(config, { input: './src/global.css' });

// Puts the widget's two fun fonts, Lilita One (numbers, titles, buttons) and Fredoka (everything else), inside the iOS widget
// extension. A widget runs in its own process and can only draw fonts its own bundle carries and lists under UIAppFonts; the
// expo-widgets plugin has no option for that, so this plugin does it.
//
// It must be listed BEFORE "expo-widgets" in app.json: an earlier plugin's mods run after a later one's, and expo-widgets first
// wipes and rewrites ios/ExpoWidgetsTarget (dangerous mod) and creates the widget's Xcode target (Xcode project mod).
//
// If a font is ever missing the widget still works: SwiftUI falls back to the system font.
const fs = require('fs');
const path = require('path');
const plist = require('@expo/plist').default;
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const TARGET = 'ExpoWidgetsTarget';
const FOLDER = 'Fonts';

/** [file name inside the widget, where it comes from in node_modules] */
const FONTS = [
  ['LilitaOne.ttf', '@expo-google-fonts/lilita-one/400Regular/LilitaOne_400Regular.ttf'],
  ['Fredoka-Medium.ttf', '@expo-google-fonts/fredoka/500Medium/Fredoka_500Medium.ttf'],
  ['Fredoka-SemiBold.ttf', '@expo-google-fonts/fredoka/600SemiBold/Fredoka_600SemiBold.ttf'],
  ['Fredoka-Bold.ttf', '@expo-google-fonts/fredoka/700Bold/Fredoka_700Bold.ttf'],
];

const withFontFiles = (config) =>
  withDangerousMod(config, [
    'ios',
    (mod) => {
      const targetDir = path.join(mod.modRequest.platformProjectRoot, TARGET);
      if (!fs.existsSync(targetDir)) return mod;
      const fontDir = path.join(targetDir, FOLDER);
      fs.mkdirSync(fontDir, { recursive: true });
      for (const [name, source] of FONTS) {
        fs.copyFileSync(require.resolve(source, { paths: [mod.modRequest.projectRoot] }), path.join(fontDir, name));
      }
      // Resources are copied flat into the widget's bundle, so UIAppFonts names the files without their folder.
      const infoPath = path.join(targetDir, 'Info.plist');
      if (fs.existsSync(infoPath)) {
        const info = plist.parse(fs.readFileSync(infoPath, 'utf8'));
        info.UIAppFonts = FONTS.map(([name]) => name);
        fs.writeFileSync(infoPath, plist.build(info));
      }
      return mod;
    },
  ]);

const withFontResources = (config) =>
  withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const targetUuid = project.findTargetKey(TARGET);
    const groupKey = project.findPBXGroupKey({ name: TARGET });
    if (!targetUuid || !groupKey) return mod;
    // Without its own Resources phase the helpers below would fall back to the app's, and put the fonts in the wrong bundle.
    if (!project.buildPhase('Resources', targetUuid)) project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', targetUuid);
    for (const [name] of FONTS) {
      // Null when the file is already in the project (a prebuild run again without --clean).
      const file = project.addFile(`${FOLDER}/${name}`, groupKey, { target: targetUuid, lastKnownFileType: 'file' });
      if (!file) continue;
      // The xcode library writes unset fields as the word "undefined" (`explicitFileType = undefined`), which Xcode would read as a
      // file type; leave them out.
      const ref = project.pbxFileReferenceSection()[file.fileRef];
      for (const key of Object.keys(ref)) if (ref[key] === undefined) delete ref[key];
      file.uuid = project.generateUuid();
      file.target = targetUuid;
      project.addToPbxBuildFileSection(file);
      project.addToPbxResourcesBuildPhase(file);
    }
    return mod;
  });

module.exports = (config) => withFontResources(withFontFiles(config));
module.exports.FONTS = FONTS;

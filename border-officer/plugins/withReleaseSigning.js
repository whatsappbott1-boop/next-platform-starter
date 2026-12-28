const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Signs release builds with your upload key when its details are in ~/.gradle/gradle.properties
 * (names below). Without them the release build keeps Expo's debug key: fine for a test on your
 * own phone, refused by Google Play. The key itself never enters the project.
 */
const SIGNING = `
        release {
            if (project.hasProperty('BORDER_OFFICER_STORE_FILE')) {
                storeFile file(BORDER_OFFICER_STORE_FILE)
                storePassword BORDER_OFFICER_STORE_PASSWORD
                keyAlias BORDER_OFFICER_KEY_ALIAS
                keyPassword BORDER_OFFICER_KEY_PASSWORD
            }
        }`;

function replaceOnce(text, search, replacement) {
  if (text.split(search).length !== 2) throw new Error(`withReleaseSigning: expected exactly one "${search.trim()}" in build.gradle`);
  return text.replace(search, () => replacement);
}

module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    let gradle = mod.modResults.contents;
    if (!gradle.includes('BORDER_OFFICER_STORE_FILE')) {
      gradle = replaceOnce(gradle, '    signingConfigs {', `    signingConfigs {${SIGNING}`);
      gradle = replaceOnce(
        gradle,
        `            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug`,
        `            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig project.hasProperty('BORDER_OFFICER_STORE_FILE') ? signingConfigs.release : signingConfigs.debug`,
      );
      mod.modResults.contents = gradle;
    }
    return mod;
  });

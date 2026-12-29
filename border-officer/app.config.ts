import type { ExpoConfig } from 'expo/config';

/** Permanent once the app is in the store. Change it before the first upload, not after. */
const APP_ID = 'com.cloudmere.borderofficer';

/**
 * AdMob app ids (they contain a "~"). These are Google's public TEST ids.
 * Real ids: see "Gerçek reklam kimlikleri" in README.md.
 */
const ADMOB_APP_ID = {
  android: 'ca-app-pub-3940256099942544~3347511713',
  ios: 'ca-app-pub-3940256099942544~1458002511',
};

/**
 * Release builds are shrunk by default. Without the first rule Google's consent form breaks.
 * Without the other two the app crashes at launch: the ads library brings an old WorkManager
 * that creates these classes by name, and the shrinker would remove their constructors.
 */
const SHRINKER_RULES = `-keep class com.google.android.gms.internal.consent_sdk.** { *; }
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.InputMerger { <init>(); }`;

const config: ExpoConfig = {
  name: 'Border Officer',
  slug: 'border-officer',
  scheme: 'borderofficer',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  backgroundColor: '#BFE4FF',
  icon: './assets/images/icon.png',
  locales: { en: './languages/en.json', tr: './languages/tr.json', de: './languages/de.json', es: './languages/es.json' },
  android: {
    package: APP_ID,
    versionCode: 1,
    // What is backed up, and what is not: plugins/withGameBackup.js.
    allowBackup: true,
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: '#5A45E8',
      backgroundImage: './assets/images/android-icon-background.png',
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    // Added by default, but the game neither records nor draws over other apps.
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
    ],
  },
  ios: {
    bundleIdentifier: APP_ID,
    buildNumber: '1',
    // The two-column layout for large screens is the one of Android tablets.
    supportsTablet: true,
    // The game uses no encryption of its own, so App Store Connect need not ask at every upload.
    config: { usesNonExemptEncryption: false },
    infoPlist: { CFBundleAllowMixedLocalizations: true },
  },
  web: { output: 'single', favicon: './assets/images/favicon.png' },
  plugins: [
    'expo-router',
    './plugins/withReleaseSigning',
    './plugins/withGameBackup',
    // The game plays sounds. It never records, and it is silent in the background.
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
    ['expo-localization', { supportedLocales: ['en', 'tr', 'de', 'es'], supportsRTL: false }],
    ['expo-splash-screen', { backgroundColor: '#BFE4FF', image: './assets/images/splash-icon.png', imageWidth: 180 }],
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: ADMOB_APP_ID.android,
        iosAppId: ADMOB_APP_ID.ios,
        // Nothing is measured before the player has answered the consent form.
        delayAppMeasurementInit: true,
        // iOS only. Google's own id; the full list of its partners: "iOS" in README.md.
        // No `userTrackingUsageDescription`: the game does not ask to track the player.
        skAdNetworkItems: ['cstr6suwn9.skadnetwork'],
      },
    ],
    [
      'expo-build-properties',
      { android: { extraProguardRules: SHRINKER_RULES } },
    ],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;

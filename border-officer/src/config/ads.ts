/**
 * AdMob ids. These are Google's public TEST ids. They never earn money and are safe to click.
 * https://developers.google.com/admob/android/test-ads
 *
 * To use real ads, follow "Gerçek reklam kimlikleri" in README.md: the app id lives in
 * app.config.ts, the ad unit id lives here.
 */
export const REWARDED_AD_UNIT_ID = {
  android: 'ca-app-pub-3940256099942544/5224354917',
  ios: 'ca-app-pub-3940256099942544/1712485313',
} as const;

/** How long a player waits for an ad before the game carries on without it. */
export const AD_LOAD_TIMEOUT_MS = 8_000;
/** Consent form and SDK start. Longer, because a person may be reading the form. */
export const AD_START_TIMEOUT_MS = 12_000;
/** Safety net if the "closed" event of a running ad never arrives. */
export const AD_SHOW_TIMEOUT_MS = 180_000;

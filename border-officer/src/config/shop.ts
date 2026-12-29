/**
 * The one thing the game sells: "remove ads", a one-time purchase. Create it as a non-consumable
 * product in Play Console / App Store Connect and paste its id here. While the id is empty the
 * shop stays closed on that platform and the privacy policy does not mention purchases.
 * Steps: "Reklamsız satın alımını açma" in README.md.
 */
export const REMOVE_ADS_PRODUCT_ID = {
  android: '',
  ios: '',
};

/** How long the game waits for an answer of the store before it goes on with what it knows. */
export const STORE_TIMEOUT_MS = 10_000;

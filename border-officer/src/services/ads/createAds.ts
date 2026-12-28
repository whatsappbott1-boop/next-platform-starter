import type { AdsService } from './types';
import { unavailableAds } from './unavailableAds';

/** AdMob has no web version. In development the web build pretends, so the flow can be tried. */
export function createAds(): AdsService {
  if (!__DEV__) return unavailableAds;
  return {
    ...unavailableAds,
    showRewarded: () => new Promise((resolve) => setTimeout(() => resolve('earned'), 600)),
  };
}

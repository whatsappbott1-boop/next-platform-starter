import type { AdsService } from './types';

/** Used where no ad SDK exists: the web, or a client without the native module. */
export const unavailableAds: AdsService = {
  prepare: async () => {},
  showRewarded: async () => 'unavailable',
  hasPrivacyOptions: async () => false,
  openPrivacyOptions: async () => {},
};

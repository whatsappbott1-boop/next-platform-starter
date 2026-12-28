import { Platform } from 'react-native';

import { REWARDED_AD_UNIT_ID } from '@/config/ads';

import { createRewardedAds, type AdSdk } from './rewardedAds';
import type { AdsService } from './types';
import { unavailableAds } from './unavailableAds';

type MobileAdsModule = typeof import('react-native-google-mobile-ads');

function loadModule(): MobileAdsModule | null {
  try {
    // Loaded lazily: a client without this native module (e.g. Expo Go) throws on import.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-google-mobile-ads') as MobileAdsModule;
  } catch {
    return null;
  }
}

function adMobSdk(admob: MobileAdsModule): AdSdk {
  const { AdEventType, AdsConsent, AdsConsentPrivacyOptionsRequirementStatus, MaxAdContentRating, RewardedAd, RewardedAdEventType } =
    admob;
  return {
    gatherConsent: async () => {
      // Google's User Messaging Platform decides whether a form is needed. If the update
      // fails (offline), the answer of an earlier session still counts.
      await AdsConsent.gatherConsent().catch(() => null);
      return (await AdsConsent.getConsentInfo()).canRequestAds;
    },
    initialize: async () => {
      const ads = admob.default();
      await ads.setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG });
      await ads.initialize();
    },
    createSlot: () => {
      const ad = RewardedAd.createForAdRequest(Platform.OS === 'ios' ? REWARDED_AD_UNIT_ID.ios : REWARDED_AD_UNIT_ID.android);
      return {
        load: () => ad.load(),
        show: () => ad.show(),
        subscribe: (listener) => {
          ad.addAdEventListener(RewardedAdEventType.LOADED, () => listener('loaded'));
          ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => listener('earned'));
          ad.addAdEventListener(AdEventType.CLOSED, () => listener('closed'));
          ad.addAdEventListener(AdEventType.ERROR, () => listener('error'));
        },
      };
    },
    hasPrivacyOptions: async () =>
      (await AdsConsent.getConsentInfo()).privacyOptionsRequirementStatus ===
      AdsConsentPrivacyOptionsRequirementStatus.REQUIRED,
    openPrivacyOptions: async () => {
      await AdsConsent.showPrivacyOptionsForm();
    },
  };
}

export function createAds(): AdsService {
  const admob = loadModule();
  return admob ? createRewardedAds(adMobSdk(admob)) : unavailableAds;
}

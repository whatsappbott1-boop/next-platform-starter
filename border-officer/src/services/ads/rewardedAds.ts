import { AD_LOAD_TIMEOUT_MS, AD_SHOW_TIMEOUT_MS, AD_START_TIMEOUT_MS } from '@/config/ads';

import type { AdsService, RewardOutcome } from './types';
import { withTimeout } from './withTimeout';

export type AdEvent = 'loaded' | 'earned' | 'closed' | 'error';

/** One rewarded ad slot of an ad SDK. */
export interface AdSlot {
  load(): void;
  show(): Promise<void>;
  subscribe(listener: (event: AdEvent) => void): void;
}

/** The parts of an ad SDK that the game needs. Implemented for AdMob in `createAds.native.ts`. */
export interface AdSdk {
  /** Asks for consent where the law requires it. Resolves to whether ads may be requested. */
  gatherConsent(): Promise<boolean>;
  initialize(): Promise<void>;
  createSlot(): AdSlot;
  hasPrivacyOptions(): Promise<boolean>;
  openPrivacyOptions(): Promise<void>;
}

type SlotState = 'idle' | 'loading' | 'ready';

/**
 * Consent first, then the SDK, then ads: nothing is requested before the player has answered.
 * All the "what if it never answers" logic lives here, so it can be tested without a phone.
 */
export function createRewardedAds(sdk: AdSdk): AdsService {
  let starting: Promise<AdSlot | null> | null = null;
  let slotState: SlotState = 'idle';
  let showing = false;
  const listeners = new Set<(event: AdEvent) => void>();

  const requestAd = (slot: AdSlot) => {
    if (slotState !== 'idle') return;
    slotState = 'loading';
    try {
      slot.load();
    } catch {
      slotState = 'idle';
    }
  };

  const start = (): Promise<AdSlot | null> => {
    starting ??= (async () => {
      if (!(await sdk.gatherConsent())) return null;
      await sdk.initialize();
      const slot = sdk.createSlot();
      slot.subscribe((event) => {
        if (event === 'loaded') slotState = 'ready';
        if (event === 'error' || event === 'closed') slotState = 'idle';
        for (const listener of [...listeners]) listener(event);
      });
      requestAd(slot);
      return slot;
    })()
      .catch(() => null)
      .then((slot) => {
        // Offline or refused: try again the next time an ad is wanted.
        if (!slot) starting = null;
        return slot;
      });
    return starting;
  };

  const waitUntilReady = (slot: AdSlot): Promise<boolean> => {
    if (slotState === 'ready') return Promise.resolve(true);
    let stop = () => {};
    const ready = new Promise<boolean>((resolve) => {
      const listener = (event: AdEvent) => {
        if (event === 'loaded') resolve(true);
        if (event === 'error') resolve(false);
      };
      listeners.add(listener);
      stop = () => listeners.delete(listener);
      requestAd(slot);
    });
    return withTimeout(ready, AD_LOAD_TIMEOUT_MS, false).finally(() => stop());
  };

  const play = (slot: AdSlot): Promise<RewardOutcome> => {
    let earned = false;
    let stop = () => {};
    const finished = new Promise<RewardOutcome>((resolve) => {
      const listener = (event: AdEvent) => {
        if (event === 'earned') earned = true;
        if (event === 'closed') resolve(earned ? 'earned' : 'dismissed');
        if (event === 'error') resolve(earned ? 'earned' : 'unavailable');
      };
      listeners.add(listener);
      stop = () => listeners.delete(listener);
      slot.show().catch(() => {
        slotState = 'idle';
        resolve('unavailable');
      });
    });
    return withTimeout<RewardOutcome>(finished, AD_SHOW_TIMEOUT_MS, 'unavailable').then((outcome) => {
      stop();
      return earned ? 'earned' : outcome;
    });
  };

  return {
    prepare: async () => {
      const slot = await start();
      if (slot) requestAd(slot);
    },
    showRewarded: async () => {
      if (showing) return 'unavailable';
      showing = true;
      try {
        const slot = await withTimeout(start(), AD_START_TIMEOUT_MS, null);
        if (!slot || !(await waitUntilReady(slot))) return 'unavailable';
        const outcome = await play(slot);
        requestAd(slot);
        return outcome;
      } catch {
        return 'unavailable';
      } finally {
        showing = false;
      }
    },
    hasPrivacyOptions: () => withTimeout(Promise.resolve().then(sdk.hasPrivacyOptions), 4_000, false),
    openPrivacyOptions: () => Promise.resolve().then(sdk.openPrivacyOptions).catch(() => {}),
  };
}

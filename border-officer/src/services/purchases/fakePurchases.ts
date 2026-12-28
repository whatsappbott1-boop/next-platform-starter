import type { KeyValueStorage } from '../storage';
import type { PurchaseService } from './types';

const KEY = 'border-officer/fake-remove-ads';

/** Marker that must never appear in a production bundle. Checked by `npm run verify:bundle`. */
export const FAKE_PURCHASES_MARKER = 'FAKE_PURCHASES_DEVELOPMENT_ONLY';

/** Pretends to be a store. No money, no network. Development builds only. */
export function createFakePurchases(storage: KeyValueStorage): PurchaseService {
  const owns = async () => (await storage.getItem(KEY)) === FAKE_PURCHASES_MARKER;
  return {
    getRemoveAds: async () => ({ price: 'TEST' }),
    ownsRemoveAds: owns,
    buyRemoveAds: async () => {
      await storage.setItem(KEY, FAKE_PURCHASES_MARKER);
      return 'purchased';
    },
    restore: owns,
  };
}

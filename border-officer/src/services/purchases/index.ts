import type { KeyValueStorage } from '../storage';
import { createStore } from './createStore';
import type { PurchaseService } from './types';

export type { Product, PurchaseOutcome, PurchaseService } from './types';

/** Sells nothing and owns nothing. Production uses this until a product id is set in `config/shop.ts`. */
export const closedShop: PurchaseService = {
  getRemoveAds: async () => null,
  ownsRemoveAds: async () => false,
  buyRemoveAds: async () => 'failed',
  restore: async () => false,
};

export function createPurchases(storage: KeyValueStorage): PurchaseService {
  const store = createStore(storage);
  if (store) return store;
  if (__DEV__) {
    // Required inside the `__DEV__` branch so that the bundler drops the fake from production.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createFakePurchases } = require('./fakePurchases') as typeof import('./fakePurchases');
    return createFakePurchases(storage);
  }
  return closedShop;
}

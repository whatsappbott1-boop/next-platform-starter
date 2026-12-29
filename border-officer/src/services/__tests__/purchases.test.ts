import { REMOVE_ADS_PRODUCT_ID } from '@/config/shop';

import { closedShop, createPurchases } from '../purchases';
import type { KeyValueStorage } from '../storage';

// The library as it answers for an account that owns the product. The names are checked by the compiler.
jest.mock('expo-iap', () => ({
  initConnection: async () => true,
  fetchProducts: async ({ skus }: { skus: string[] }) => skus.map((id) => ({ id, displayPrice: '$1.99' })),
  getAvailablePurchases: async () => [{ productId: 'remove_ads', purchaseState: 'purchased' }],
  finishTransaction: async () => {},
}));

const storage = (): KeyValueStorage => {
  const data = new Map<string, string>();
  return { getItem: async (key) => data.get(key) ?? null, setItem: async (key, value) => void data.set(key, value) };
};

const withDev = <T,>(dev: boolean, run: () => T): T => {
  const scope = globalThis as unknown as { __DEV__: boolean };
  const before = scope.__DEV__;
  scope.__DEV__ = dev;
  try {
    return run();
  } finally {
    scope.__DEV__ = before;
  }
};

it('uses the pretend store in development, and it remembers the purchase', async () => {
  const device = storage();
  const shop = withDev(true, () => createPurchases(device));
  expect(await shop.getRemoveAds()).toEqual({ price: 'TEST' });
  expect([await shop.ownsRemoveAds(), await shop.restore()]).toEqual([false, false]);
  expect(await shop.buyRemoveAds()).toBe('purchased');
  expect(await withDev(true, () => createPurchases(device)).ownsRemoveAds()).toBe(true);
});

it('sells and gives nothing in production', async () => {
  const device = storage();
  await withDev(true, () => createPurchases(device)).buyRemoveAds();
  const shop = withDev(false, () => createPurchases(device));
  expect(shop).toBe(closedShop);
  expect(await shop.getRemoveAds()).toBeNull();
  expect(await shop.ownsRemoveAds()).toBe(false);
  expect(await shop.buyRemoveAds()).toBe('failed');
});

it('opens the real store, and never the pretend one, as soon as a product id is set', async () => {
  const id = REMOVE_ADS_PRODUCT_ID.ios;
  REMOVE_ADS_PRODUCT_ID.ios = 'remove_ads';
  try {
    for (const dev of [true, false]) {
      const shop = withDev(dev, () => createPurchases(storage()));
      expect(shop).not.toBe(closedShop);
      expect(await shop.getRemoveAds()).toEqual({ price: '$1.99' });
      expect(await shop.ownsRemoveAds()).toBe(true);
    }
  } finally {
    REMOVE_ADS_PRODUCT_ID.ios = id;
  }
});

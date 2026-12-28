import { closedShop, createPurchases } from '../purchases';
import type { KeyValueStorage } from '../storage';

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

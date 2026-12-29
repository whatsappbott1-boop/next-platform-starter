import { createStorePurchases, OWNED_KEY, type StoreSdk } from '../purchases/storePurchases';
import type { KeyValueStorage } from '../storage';

const PRODUCT = 'remove_ads';
type Receipt = { productId: string; purchaseState: string };
const paid: Receipt = { productId: PRODUCT, purchaseState: 'purchased' };

/** A store account: what `request` leads to is decided by each test. */
function fakeStore(change: Partial<StoreSdk<Receipt>> = {}) {
  let listeners: { onReceipt: (receipt: Receipt) => void; onError: (code: string | undefined) => void }[] = [];
  const account: Receipt[] = [];
  const confirmed: Receipt[] = [];
  const sdk: StoreSdk<Receipt> = {
    connect: jest.fn(async () => true),
    price: async (id) => (id === PRODUCT ? '2,99 €' : null),
    receipts: async () => [...account],
    request: async () => {},
    confirm: async (receipt) => void confirmed.push(receipt),
    sync: jest.fn(async () => {}),
    subscribe: (onReceipt, onError) => {
      const entry = { onReceipt, onError };
      listeners.push(entry);
      return () => {
        listeners = listeners.filter((other) => other !== entry);
      };
    },
    ...change,
  };
  const pay = (receipt: Receipt) => {
    if (receipt.purchaseState === 'purchased') account.push(receipt);
    for (const { onReceipt } of listeners) onReceipt(receipt);
  };
  const refuse = (code: string) => listeners.forEach(({ onError }) => onError(code));
  return { sdk, account, confirmed, pay, refuse, listening: () => listeners.length };
}

const device = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: async (key) => data.get(key) ?? null, setItem: async (key, value) => void data.set(key, value) };
};
const never = <T,>() => new Promise<T>(() => {});
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const open = (sdk: StoreSdk<Receipt>, storage: KeyValueStorage = device()) => createStorePurchases(sdk, storage, PRODUCT, 40);

it('shows the price of the store and sells the product once', async () => {
  const store = fakeStore();
  const shop = open(store.sdk);
  expect(await shop.getRemoveAds()).toEqual({ price: '2,99 €' });
  expect(await shop.ownsRemoveAds()).toBe(false);
  const sale = shop.buyRemoveAds();
  await settle();
  store.pay(paid);
  expect(await sale).toBe('purchased');
  // Google refunds a purchase that nobody confirms.
  expect(store.confirmed).toEqual([paid]);
  expect(await shop.ownsRemoveAds()).toBe(true);
  expect([store.listening(), (store.sdk.connect as jest.Mock).mock.calls.length]).toEqual([0, 1]);
});

it.each([
  ['user-cancelled', 'cancelled'],
  ['pending', 'pending'],
  ['deferred-payment', 'pending'],
  ['network-error', 'failed'],
])('turns the store code %s into "%s" and gives nothing away', async (code, outcome) => {
  const store = fakeStore();
  const shop = open(store.sdk);
  const sale = shop.buyRemoveAds();
  await settle();
  store.refuse(code);
  expect(await sale).toBe(outcome);
  expect(await shop.ownsRemoveAds()).toBe(false);
  expect(store.listening()).toBe(0);
});

it('does not hand over a purchase that is not paid yet, but does so once it is', async () => {
  const store = fakeStore();
  const shop = open(store.sdk);
  const sale = shop.buyRemoveAds();
  await settle();
  store.pay({ ...paid, purchaseState: 'pending' });
  expect(await sale).toBe('pending');
  store.account.push({ ...paid, purchaseState: 'pending' });
  expect(await shop.ownsRemoveAds()).toBe(false);
  expect(store.confirmed).toEqual([]);
  store.account[0] = paid;
  expect(await shop.ownsRemoveAds()).toBe(true);
  expect(store.confirmed).toEqual([paid]);
});

it('finds a purchase that the account already has', async () => {
  const store = fakeStore({ request: () => Promise.reject({ code: 'already-owned' }) });
  store.account.push(paid);
  expect(await open(store.sdk).buyRemoveAds()).toBe('purchased');
});

it('ignores other products and a second tap', async () => {
  const store = fakeStore();
  const shop = open(store.sdk);
  const first = shop.buyRemoveAds();
  await settle();
  const second = shop.buyRemoveAds();
  await settle();
  expect(await first).toBe('cancelled');
  store.pay({ productId: 'something_else', purchaseState: 'purchased' });
  store.pay(paid);
  expect(await second).toBe('purchased');
});

it('restores on a new phone, and says so when there is nothing', async () => {
  const store = fakeStore();
  const shop = open(store.sdk);
  expect(await shop.restore()).toBe(false);
  store.account.push(paid);
  expect(await shop.restore()).toBe(true);
  expect(store.sdk.sync).toHaveBeenCalledTimes(2);
});

it('takes a refunded purchase back', async () => {
  const store = fakeStore();
  const storage = device();
  store.account.push(paid);
  expect(await open(store.sdk, storage).ownsRemoveAds()).toBe(true);
  store.account.length = 0;
  expect(await open(store.sdk, storage).ownsRemoveAds()).toBe(false);
  expect(storage.data.get(OWNED_KEY)).toBe('no');
});

describe.each([
  ['is offline', { connect: async () => false }],
  ['breaks', { connect: () => Promise.reject(new Error('no store')) }],
  ['answers with an error', { receipts: () => Promise.reject(new Error('busy')), price: () => Promise.reject(new Error('busy')) }],
  ['never answers', { connect: () => never<boolean>() }],
])('when the store %s', (_name, change) => {
  it('goes on with the last answer, and the shop is closed', async () => {
    const storage = device();
    const shop = open(fakeStore(change).sdk, storage);
    expect([await shop.getRemoveAds(), await shop.ownsRemoveAds()]).toEqual([null, false]);
    storage.data.set(OWNED_KEY, 'yes');
    expect(await shop.ownsRemoveAds()).toBe(true);
    expect(storage.data.get(OWNED_KEY)).toBe('yes');
  });
});

it('asks the store again after a failed connection', async () => {
  let online = false;
  const store = fakeStore({ connect: async () => online });
  store.account.push(paid);
  const shop = open(store.sdk);
  expect(await shop.ownsRemoveAds()).toBe(false);
  online = true;
  expect(await shop.ownsRemoveAds()).toBe(true);
});

import type { Purchase } from 'expo-iap';
import { Platform } from 'react-native';

import { REMOVE_ADS_PRODUCT_ID, STORE_TIMEOUT_MS } from '@/config/shop';

import type { KeyValueStorage } from '../storage';
import { createStorePurchases, type StoreSdk } from './storePurchases';
import type { PurchaseService } from './types';

type IapModule = typeof import('expo-iap');

function loadModule(): IapModule | null {
  try {
    // Loaded lazily: the module is only needed when something is for sale.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-iap') as IapModule;
  } catch {
    return null;
  }
}

const storeSdk = (iap: IapModule): StoreSdk<Purchase> => ({
  connect: () => iap.initConnection(),
  price: async (productId) => {
    const products = (await iap.fetchProducts({ skus: [productId], type: 'in-app' })) ?? [];
    return products.find(({ id }) => id === productId)?.displayPrice ?? null;
  },
  receipts: () => iap.getAvailablePurchases(),
  request: async (productId) => {
    await iap.requestPurchase({
      type: 'in-app',
      request: { apple: { sku: productId }, google: { skus: [productId] } },
    });
  },
  confirm: (purchase) => iap.finishTransaction({ purchase, isConsumable: false }),
  sync: () => iap.restorePurchases(),
  subscribe: (onReceipt, onError) => {
    const bought = iap.purchaseUpdatedListener(onReceipt);
    const failed = iap.purchaseErrorListener(({ code }) => onError(code));
    return () => {
      bought.remove();
      failed.remove();
    };
  },
});

/** `null` while no product id is set for this platform. */
export function createStore(storage: KeyValueStorage): PurchaseService | null {
  const productId = Platform.OS === 'ios' ? REMOVE_ADS_PRODUCT_ID.ios : REMOVE_ADS_PRODUCT_ID.android;
  const iap = productId ? loadModule() : null;
  return iap ? createStorePurchases(storeSdk(iap), storage, productId, STORE_TIMEOUT_MS) : null;
}

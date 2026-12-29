export interface Product {
  /** Localized price from the store, e.g. "$2.99". */
  readonly price: string;
}

/** `pending`: paid with a method that needs time, e.g. cash at a kiosk or a parent's approval. */
export type PurchaseOutcome = 'purchased' | 'pending' | 'cancelled' | 'failed';

/**
 * One product: "remove ads". Rewards then come without watching an ad.
 * No subscriptions, no currency packs, no loot boxes.
 */
export interface PurchaseService {
  /** `null` when nothing can be bought. The shop is hidden in that case. */
  getRemoveAds(): Promise<Product | null>;
  ownsRemoveAds(): Promise<boolean>;
  buyRemoveAds(): Promise<PurchaseOutcome>;
  restore(): Promise<boolean>;
}

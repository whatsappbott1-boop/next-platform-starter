import { withTimeout } from '../ads/withTimeout';
import type { KeyValueStorage } from '../storage';
import type { PurchaseOutcome, PurchaseService } from './types';

export const OWNED_KEY = 'border-officer/remove-ads';

// Codes of the store library.
const CANCELLED = 'user-cancelled';
const WAITING: readonly string[] = ['pending', 'deferred-payment'];

interface Receipt {
  readonly productId: string;
  readonly purchaseState: string;
}

/** The part of the store library that the game uses. Tests replace it. */
export interface StoreSdk<R extends Receipt = Receipt> {
  connect(): Promise<boolean>;
  /** Price of the product, or `null` when the store does not know it. */
  price(productId: string): Promise<string | null>;
  /** Everything this store account owns. Rejects when the store cannot be asked. */
  receipts(): Promise<readonly R[]>;
  /** Opens the payment sheet. The result arrives through `subscribe`. */
  request(productId: string): Promise<void>;
  /** Tells the store that the purchase was delivered. Google refunds what is not confirmed in 3 days. */
  confirm(receipt: R): Promise<void>;
  sync(): Promise<void>;
  subscribe(onReceipt: (receipt: R) => void, onError: (code: string | undefined) => void): () => void;
}

/**
 * Sells "remove ads" through Google Play or the App Store. There is no server: the store on the
 * phone is the only one that says what is owned. Its last answer is kept, so that a paid player
 * stays without ads offline.
 */
export function createStorePurchases<R extends Receipt>(
  sdk: StoreSdk<R>,
  storage: KeyValueStorage,
  productId: string,
  timeoutMs: number,
): PurchaseService {
  let connection: Promise<boolean> | null = null;
  let endLastSale = () => {};

  const connect = async () => {
    connection ??= sdk.connect();
    const connected = await connection.catch(() => false);
    // No connection is remembered only until the next question.
    if (!connected) connection = null;
    return connected;
  };

  const remember = (owned: boolean) => storage.setItem(OWNED_KEY, owned ? 'yes' : 'no').catch(() => {});
  const remembered = async () => (await storage.getItem(OWNED_KEY).catch(() => null)) === 'yes';
  const isPaid = (receipt: R) => receipt.productId === productId && receipt.purchaseState === 'purchased';

  /** Safe to repeat: what could not be confirmed now is tried again at the next start. */
  const deliver = async (receipt: R): Promise<PurchaseOutcome> => {
    await remember(true);
    await sdk.confirm(receipt).catch(() => {});
    return 'purchased';
  };

  /** `null` when the store gives no answer. */
  const askStore = async (): Promise<boolean | null> => {
    if (!(await connect())) return null;
    const receipt = (await sdk.receipts()).find(isPaid);
    if (receipt) await deliver(receipt);
    else await remember(false);
    return receipt !== undefined;
  };
  const owns = async () => (await withTimeout(askStore(), timeoutMs, null)) ?? (await remembered());

  return {
    getRemoveAds: () =>
      withTimeout(
        (async () => {
          const price = (await connect()) ? await sdk.price(productId) : null;
          return price ? { price } : null;
        })(),
        timeoutMs,
        null,
      ),
    ownsRemoveAds: owns,
    buyRemoveAds: async () => {
      if (!(await withTimeout(connect(), timeoutMs, false))) return 'failed';
      endLastSale();
      let endSale = () => {};
      const answer = await new Promise<R | string | undefined>((resolve) => {
        const unsubscribe = sdk.subscribe((receipt) => {
          if (receipt.productId === productId) resolve(receipt);
        }, resolve);
        endSale = () => {
          unsubscribe();
          resolve(CANCELLED);
        };
        endLastSale = endSale;
        // A store that is not ready may reject instead of sending an event.
        sdk.request(productId).catch((error: { code?: string } | undefined) => resolve(error?.code));
      });
      endSale();
      if (typeof answer === 'object') return isPaid(answer) ? deliver(answer) : 'pending';
      if (answer === CANCELLED) return 'cancelled';
      if (answer !== undefined && WAITING.includes(answer)) return 'pending';
      // For example "already owned": what counts is what the store account holds.
      return (await owns()) ? 'purchased' : 'failed';
    },
    restore: async () => {
      // No time limit: the App Store may be asking for a password.
      if (await withTimeout(connect(), timeoutMs, false)) await sdk.sync().catch(() => {});
      return owns();
    },
  };
}

import type { KeyValueStorage } from '../storage';
import type { PurchaseService } from './types';

/** There is no store in a browser. */
export const createStore: (storage: KeyValueStorage) => PurchaseService | null = () => null;

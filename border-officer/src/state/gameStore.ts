import {
  advanceGuide,
  buyDecoration,
  buyUpgrade,
  chargesLeft,
  currentCase,
  detectItems,
  doubleEarnings,
  hashSeed,
  newCareer,
  offersEnabled,
  reduceShift,
  settleShift,
  startShift,
  upgradeEffect,
  type ContentPack,
  type ShiftAction,
} from '@/engine';
import type { AdsService, RewardOutcome } from '@/services/ads/types';
import type { AgeGroup } from '@/services/age';
import type { AudioService } from '@/services/audio/types';
import type { Product, PurchaseService } from '@/services/purchases';
import type { KeyValueStorage } from '@/services/storage';

import { DEFAULT_SETTINGS, parseSave, serializeSave, type SaveData, type Settings } from './save';

export const SAVE_KEY = 'border-officer/save';
/** An unreadable save is moved here instead of being thrown away. */
export const BROKEN_SAVE_KEY = 'border-officer/save-broken';

export interface GameState extends SaveData {
  readonly ready: boolean;
  /** An ad is loading or running. The interface shows a waiting screen. */
  readonly adBusy: boolean;
  readonly adFree: boolean;
  readonly removeAds: Product | null;
}

/** Players without ads get the same rewards, just as often, for nothing. */
export function rewardsAreFree(state: Pick<GameState, 'adFree' | 'ageGroup'>): boolean {
  return state.adFree || state.ageGroup === 'child';
}

/** The age is asked before the first ad could be prepared, and never if there will be none. */
export function mustAskAge(pack: ContentPack, state: GameState): boolean {
  return state.ageGroup === null && !state.adFree && offersEnabled(pack, state.career.day);
}

/** Forgets a running shift. A way out if a shift ever stops the game from opening. */
export async function dropSavedShift(storage: KeyValueStorage): Promise<void> {
  const raw = await storage.getItem(SAVE_KEY);
  if (raw === null) return;
  await storage.setItem(SAVE_KEY, JSON.stringify({ ...(JSON.parse(raw) as object), shift: null, guide: [] }));
}

export interface GameServices {
  readonly storage: KeyValueStorage;
  readonly ads: AdsService;
  readonly purchases: PurchaseService;
  readonly audio: AudioService;
  /** Source of the career seed. */
  readonly entropy: () => number;
}

export type GameStore = ReturnType<typeof createGameStore>;

/** Connects the pure engine to storage, ads and purchases. Has no idea of React. */
export function createGameStore(pack: ContentPack, services: GameServices) {
  const { storage, ads, purchases } = services;
  const freshCareer = () => newCareer(pack, hashSeed('career', services.entropy()));

  let state: GameState = {
    ready: false,
    career: freshCareer(),
    shift: null,
    guide: [],
    settings: DEFAULT_SETTINGS,
    ageGroup: null,
    adBusy: false,
    adFree: false,
    removeAds: null,
  };
  const listeners = new Set<() => void>();
  let writing: Promise<void> = Promise.resolve();

  const save = () => {
    const { career, shift, guide, settings, ageGroup } = state;
    const data = serializeSave(pack, { career, shift, guide, settings, ageGroup });
    // One write after the other, so an older state can never overwrite a newer one.
    writing = writing.then(() => storage.setItem(SAVE_KEY, data)).catch(() => {});
  };

  const update = (change: Partial<GameState>) => {
    const before = state;
    state = { ...state, ...change };
    const mustSave = (['career', 'shift', 'guide', 'settings', 'ageGroup'] as const).some((key) => before[key] !== state[key]);
    if (mustSave && state.ready) save();
    for (const listener of [...listeners]) listener();
  };

  const act = (action: ShiftAction) => {
    if (state.shift) update({ shift: reduceShift(pack, state.shift, action) });
  };

  /**
   * Consent, SDK and first ad. Called where no clock is running, because it may open a form.
   * For children none of it ever starts.
   */
  const prepareAds = () => {
    if (state.ageGroup === 'adult' && !state.adFree && offersEnabled(pack, state.career.day)) void ads.prepare();
  };

  /** Runs `grant` once the player has earned it. Every other outcome leaves the game as it was. */
  const reward = async (grant: () => void): Promise<RewardOutcome> => {
    if (state.adBusy) return 'unavailable';
    if (rewardsAreFree(state)) {
      grant();
      return 'earned';
    }
    if (state.ageGroup !== 'adult') return 'unavailable';
    update({ adBusy: true });
    const outcome = await ads.showRewarded().catch((): RewardOutcome => 'unavailable');
    update({ adBusy: false });
    if (outcome === 'earned') grant();
    return outcome;
  };

  const refreshPurchases = async () => {
    const [removeAds, adFree] = await Promise.all([
      purchases.getRemoveAds().catch(() => null),
      purchases.ownsRemoveAds().catch(() => false),
    ]);
    update({ removeAds, adFree });
  };

  return {
    pack,
    ads,
    audio: services.audio,
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Resolves when everything so far has been written to the device. */
    flush: () => writing,

    load: async () => {
      if (state.ready) return;
      const raw = await storage.getItem(SAVE_KEY).catch(() => null);
      const saved = raw === null ? null : parseSave(pack, raw);
      if (raw !== null && !saved) await storage.setItem(BROKEN_SAVE_KEY, raw).catch(() => {});
      update({ ...(saved ?? {}), ready: true });
      await refreshPurchases();
      prepareAds();
    },

    prepareAds,

    /** Starts today's shift, or keeps the one that is already running. */
    beginShift: () => {
      if (state.shift) return;
      update({ shift: startShift(pack, state.career), guide: [] });
    },
    decide: (decision: string, elapsedMs: number) =>
      act({ type: 'decide', decision, elapsedMs, timed: state.settings.timer }),
    /** Moves on. Pays the shift out when it is over and reports where to go. */
    next: (): 'desk' | 'summary' => {
      if (!state.shift) return 'summary';
      const shift = reduceShift(pack, state.shift, { type: 'next' });
      if (shift.phase !== 'finished') {
        update({ shift });
        return 'desk';
      }
      const settled = settleShift(pack, state.career, shift);
      update({ career: { ...settled, guideDone: settled.guideDone || !shift.failed }, shift: null, guide: [] });
      return 'summary';
    },

    /** Lets the dog sniff the bag. Returns the items it reacts to, or `null` if it cannot. */
    sniff: (): string[] | null => {
      const { shift, career } = state;
      if (!shift) return null;
      const effect = upgradeEffect(pack, career, 'dog');
      if (!shift.chargedCases.includes(shift.index) && chargesLeft(shift, effect) <= 0) return null;
      act({ type: 'charge' });
      return detectItems(pack, currentCase(shift).evidence, effect);
    },

    watchForHint: () => {
      const index = state.shift?.index;
      return reward(() => {
        if (state.shift?.index === index) act({ type: 'hint' });
      });
    },
    watchForSecondChance: () => reward(() => act({ type: 'secondChance' })),
    watchForDoublePay: () => reward(() => update({ career: doubleEarnings(pack, state.career) })),

    setAgeGroup: (ageGroup: AgeGroup) => {
      update({ ageGroup });
      prepareAds();
    },

    decorate: (decorationId: string) => update({ career: buyDecoration(pack, state.career, decorationId) }),
    buy: (upgradeId: string) => update({ career: buyUpgrade(pack, state.career, upgradeId) }),

    guideEvent: (event: string) => {
      if (!state.shift || state.career.guideDone || state.shift.day !== 1) return;
      const guide = advanceGuide(pack, state.shift.index, state.guide, event);
      if (guide !== state.guide) update({ guide });
    },
    skipGuide: () => update({ career: { ...state.career, guideDone: true } }),

    changeSettings: (change: Partial<Settings>) => update({ settings: { ...state.settings, ...change } }),
    resetCareer: () => update({ career: freshCareer(), shift: null, guide: [] }),

    buyRemoveAds: async () => {
      const outcome = await purchases.buyRemoveAds().catch(() => 'failed' as const);
      await refreshPurchases();
      return outcome;
    },
    restorePurchases: async () => {
      const restored = await purchases.restore().catch(() => false);
      await refreshPurchases();
      return restored;
    },
  };
}

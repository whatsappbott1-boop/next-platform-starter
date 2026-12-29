import { airportOf, HOME } from '@/content/airports';
import { ambitions } from '@/content/ambitions';
import {
  advanceGuide,
  buyDecoration,
  buyUpgrade,
  chargesLeft,
  currentCase,
  detectItems,
  doubleEarnings,
  hashSeed,
  isCareerComplete,
  newCareer,
  newProfile,
  offersEnabled,
  paintOffice,
  recordShift,
  reduceShift,
  settleShift,
  startDaily,
  startShift,
  summarize,
  turnWeek,
  upgradeEffect,
  type Career,
  type ShiftAction,
  type ShiftMode,
  type ShiftState,
  type Today,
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

const SAVED = ['airport', 'career', 'careers', 'shift', 'parked', 'guide', 'settings', 'ageGroup', 'profile'] as const satisfies readonly (keyof SaveData)[];

export interface GameState extends SaveData {
  readonly ready: boolean;
  /** The player's calendar day and week. */
  readonly today: Today;
  /** What kind of shift has just ended. Decides which result is shown. */
  readonly finished: ShiftMode | null;
  /** An ad is loading or running. The interface shows a waiting screen. */
  readonly adBusy: boolean;
  readonly adFree: boolean;
  readonly removeAds: Product | null;
}

/** Players without ads get the same rewards, just as often, for nothing. */
export function rewardsAreFree(state: Pick<GameState, 'adFree' | 'ageGroup'>): boolean {
  return state.adFree || state.ageGroup === 'child';
}

/** The career at an airport, whether the player works there at the moment or not. */
export function careerAt(state: Pick<SaveData, 'airport' | 'career' | 'careers'>, airport: string): Career | null {
  return state.airport === airport ? state.career : (state.careers[airport] ?? null);
}

const allCareers = (state: Pick<SaveData, 'career' | 'careers'>) => [state.career, ...Object.values(state.careers)];

/** The age is asked before the first ad could be prepared, and never if there will be none. */
export function mustAskAge(state: Pick<GameState, 'ageGroup' | 'adFree' | 'airport' | 'career'>): boolean {
  return state.ageGroup === null && !state.adFree && offersEnabled(airportOf(state.airport), state.career.day);
}

/** The daily shift opens once all of its rules have been learned. */
export function isDailyOpen(state: Pick<SaveData, 'airport' | 'career' | 'careers'>): boolean {
  const home = airportOf(HOME);
  return (careerAt(state, HOME)?.day ?? 1) >= home.daily.day;
}

export type DailyStatus = 'open' | 'running' | 'done';

export function dailyStatus(state: Pick<GameState, 'shift' | 'parked' | 'today' | 'profile'>): DailyStatus {
  if (unfinished(state, 'daily')) return 'running';
  return state.profile.daily?.date === state.today.date ? 'done' : 'open';
}

/** A shift of the career and one of the day can be open at the same time. One of them is on the desk. */
export function unfinished({ shift, parked }: Pick<SaveData, 'shift' | 'parked'>, mode: ShiftMode): ShiftState | null {
  return [shift, parked].find((entry) => entry?.mode === mode) ?? null;
}

/** Where a player may work: at home, and everywhere else after the last written day there. */
export function isAirportOpen(state: Pick<SaveData, 'airport' | 'career' | 'careers'>, airport: string): boolean {
  if (airport === HOME) return true;
  const home = careerAt(state, HOME);
  return home !== null && isCareerComplete(airportOf(HOME), home);
}

/** Forgets a running shift. A way out if a shift ever stops the game from opening. */
export async function dropSavedShift(storage: KeyValueStorage): Promise<void> {
  const raw = await storage.getItem(SAVE_KEY);
  if (raw === null) return;
  await storage.setItem(SAVE_KEY, JSON.stringify({ ...(JSON.parse(raw) as object), shift: null, parked: null, guide: [] }));
}

export interface GameServices {
  readonly storage: KeyValueStorage;
  readonly ads: AdsService;
  readonly purchases: PurchaseService;
  readonly audio: AudioService;
  /** Source of the career seed. */
  readonly entropy: () => number;
  readonly today: () => Today;
}

export type GameStore = ReturnType<typeof createGameStore>;

/** Connects the pure engine to storage, ads and purchases. Has no idea of React. */
export function createGameStore(services: GameServices) {
  const { storage, ads, purchases } = services;
  const freshCareer = (airport: string) => {
    const pack = airportOf(airport);
    return { ...newCareer(pack, hashSeed('career', airport, services.entropy())), guideDone: pack.guide.length === 0 };
  };

  let state: GameState = {
    ready: false,
    airport: HOME,
    career: freshCareer(HOME),
    careers: {},
    shift: null,
    parked: null,
    guide: [],
    settings: DEFAULT_SETTINGS,
    ageGroup: null,
    profile: newProfile(),
    today: services.today(),
    finished: null,
    adBusy: false,
    adFree: false,
    removeAds: null,
  };
  const listeners = new Set<() => void>();
  let writing: Promise<void> = Promise.resolve();

  const save = () => {
    const { airport, career, careers, shift, parked, guide, settings, ageGroup, profile } = state;
    const data = serializeSave({ airport, career, careers, shift, parked, guide, settings, ageGroup, profile });
    // One write after the other, so an older state can never overwrite a newer one.
    writing = writing.then(() => storage.setItem(SAVE_KEY, data)).catch(() => {});
  };

  const update = (change: Partial<GameState>) => {
    const before = state;
    state = { ...state, ...change };
    const mustSave = SAVED.some((key) => before[key] !== state[key]);
    if (mustSave && state.ready) save();
    for (const listener of [...listeners]) listener();
  };

  const airport = () => airportOf(state.airport);
  const act = (action: ShiftAction) => {
    if (state.shift) update({ shift: reduceShift(airportOf(state.shift.packId), state.shift, action) });
  };

  /** Looks at the calendar again: a new day brings a new daily shift, a new week a new goal. */
  const refreshDay = () => {
    const today = services.today();
    if (today.date === state.today.date && state.profile.week?.key === today.week) return;
    const furthest = Math.max(...allCareers(state).map(({ day }) => day));
    update({ today, profile: turnWeek(state.profile, ambitions, today, furthest) });
  };

  /** Pays a finished shift out and enters it into the album, the goal and the achievements. */
  const finish = (shift: ShiftState) => {
    const pack = airportOf(shift.packId);
    const settled = settleShift(pack, state.career, shift);
    const career = { ...settled, guideDone: settled.guideDone || (shift.mode === 'career' && !shift.failed) };
    const others = Object.values(state.careers);
    const { profile, money } = recordShift(
      pack,
      ambitions,
      state.profile,
      shift,
      { before: [state.career, ...others], after: [career, ...others] },
      services.today(),
    );
    const daily = shift.mode === 'daily' && shift.date !== null ? { date: shift.date, summary: summarize(pack, shift) } : null;
    update({
      career: { ...career, money: career.money + money + (daily?.summary.earnings ?? 0) },
      profile: daily ? { ...profile, daily } : profile,
      shift: null,
      guide: [],
      finished: shift.mode,
    });
  };

  /**
   * Consent, SDK and first ad. Called where no clock is running, because it may open a form.
   * For children none of it ever starts.
   */
  const prepareAds = () => {
    if (state.ageGroup === 'adult' && !state.adFree && offersEnabled(airport(), state.career.day)) void ads.prepare();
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
      const saved = raw === null ? null : parseSave(raw);
      if (raw !== null && !saved) await storage.setItem(BROKEN_SAVE_KEY, raw).catch(() => {});
      update({ ...(saved ?? {}), ready: true });
      refreshDay();
      await refreshPurchases();
      prepareAds();
    },

    prepareAds,
    refreshDay,

    /** Starts today's shift, or goes on with the one that is already running. */
    beginShift: () => {
      if (state.shift?.mode === 'career') return;
      const waiting = unfinished(state, 'career');
      update({
        shift: waiting ?? startShift(airport(), state.career, state.settings.difficulty),
        parked: unfinished(state, 'daily'),
        guide: waiting ? state.guide : [],
        finished: null,
      });
    },
    /** Opens the shift of the day, once a day, or goes on with it. */
    beginDaily: () => {
      refreshDay();
      if (state.shift?.mode === 'daily' || !isDailyOpen(state) || dailyStatus(state) === 'done') return;
      update({
        shift: unfinished(state, 'daily') ?? startDaily(airportOf(HOME), state.today.date),
        parked: unfinished(state, 'career'),
        finished: null,
      });
    },
    /** Goes to work at another airport. Not in the middle of a shift. */
    travel: (id: string) => {
      const target = airportOf(id).id;
      if (unfinished(state, 'career') || target === state.airport || !isAirportOpen(state, target)) return;
      const { [target]: waiting, ...others } = state.careers;
      update({ airport: target, career: waiting ?? freshCareer(target), careers: { ...others, [state.airport]: state.career } });
    },
    decide: (decision: string, elapsedMs: number) =>
      act({ type: 'decide', decision, elapsedMs, timed: state.settings.timer }),
    /** Asks "are you sure?" and reports whether that was a good idea. `null` if it cannot be asked. */
    press: (question: string): boolean | null => {
      const count = state.shift?.presses.length ?? 0;
      act({ type: 'press', question });
      return state.shift?.presses[count]?.caught ?? null;
    },
    /** Moves on. Pays the shift out when it is over and reports where to go. */
    next: (): 'desk' | 'summary' => {
      if (!state.shift) return 'summary';
      const shift = reduceShift(airportOf(state.shift.packId), state.shift, { type: 'next' });
      if (shift.phase !== 'finished') {
        update({ shift });
        return 'desk';
      }
      finish(shift);
      return 'summary';
    },

    /** Lets the dog sniff the bag. Returns the items it reacts to, or `null` if it cannot. */
    sniff: (): string[] | null => {
      const { shift } = state;
      const career = shift && careerAt(state, shift.packId);
      if (!shift || !career) return null;
      const pack = airportOf(shift.packId);
      const effect = upgradeEffect(pack, career, 'dog');
      if (!shift.chargedCases.includes(shift.index) && chargesLeft(shift, effect) <= 0) return null;
      act({ type: 'charge' });
      return detectItems(pack, currentCase(shift), effect);
    },

    watchForHint: () => {
      const index = state.shift?.index;
      return reward(() => {
        if (state.shift?.index === index) act({ type: 'hint' });
      });
    },
    watchForSecondChance: () => reward(() => act({ type: 'secondChance' })),
    watchForDoublePay: () => reward(() => update({ career: doubleEarnings(airport(), state.career) })),

    setAgeGroup: (ageGroup: AgeGroup) => {
      update({ ageGroup });
      prepareAds();
    },

    decorate: (decorationId: string) => update({ career: buyDecoration(airport(), state.career, decorationId) }),
    paint: (paintId: string) => update({ career: paintOffice(airport(), state.career, paintId) }),
    buy: (upgradeId: string) => update({ career: buyUpgrade(airport(), state.career, upgradeId) }),

    guideEvent: (event: string) => {
      if (!state.shift || state.career.guideDone || state.shift.day !== 1) return;
      const guide = advanceGuide(airport(), state.shift.index, state.guide, event);
      if (guide !== state.guide) update({ guide });
    },
    skipGuide: () => update({ career: { ...state.career, guideDone: true } }),

    changeSettings: (change: Partial<Settings>) => update({ settings: { ...state.settings, ...change } }),
    /** Back to the first day. The album and everything won stay. */
    resetCareer: () =>
      update({ airport: HOME, career: freshCareer(HOME), careers: {}, shift: null, parked: null, guide: [], finished: null }),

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

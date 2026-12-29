import { pack } from '@/content';
import { currentCase, newCareer, startShift } from '@/engine';
import type { AdsService, RewardOutcome } from '@/services/ads/types';
import type { AgeGroup } from '@/services/age';
import type { AudioService } from '@/services/audio/types';
import { unavailableAds } from '@/services/ads/unavailableAds';
import { closedShop, type PurchaseService } from '@/services/purchases';
import type { KeyValueStorage } from '@/services/storage';

import { BROKEN_SAVE_KEY, createGameStore, dropSavedShift, mustAskAge, rewardsAreFree, SAVE_KEY, type GameStore } from '../gameStore';
import { DEFAULT_SETTINGS, parseSave, serializeSave } from '../save';

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: KeyValueStorage = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => void data.set(key, value),
  };
  return { data, storage };
}

const adsThat = (outcome: RewardOutcome) => {
  const calls = { prepare: 0, show: 0 };
  const ads: AdsService = {
    ...unavailableAds,
    prepare: async () => void (calls.prepare += 1),
    showRewarded: async () => {
      calls.show += 1;
      return outcome;
    },
  };
  return { ads, calls };
};

const silence: AudioService = { play: () => {}, setMusic: () => {} };

async function open(storage: KeyValueStorage, ads: AdsService = unavailableAds, purchases: PurchaseService = closedShop) {
  const store = createGameStore(pack, { storage, ads, purchases, audio: silence, entropy: () => 42 });
  await store.load();
  return store;
}

const saveOn = (day: number, extra = {}, ageGroup: AgeGroup | null = 'adult') =>
  serializeSave(pack, { career: { ...newCareer(pack, 3), day, ...extra }, shift: null, guide: [], settings: DEFAULT_SETTINGS, ageGroup });

const right = (store: GameStore) => {
  const { shift } = store.getState();
  if (!shift) throw new Error('No shift');
  return currentCase(shift).truth.decision;
};
const wrong = (store: GameStore) => (right(store) === 'pass' ? 'fine' : 'pass');

function finishShift(store: GameStore) {
  store.beginShift();
  do store.decide(right(store), 25_000);
  while (store.next() === 'desk');
}

describe('progress', () => {
  it('survives closing the app at every single step of a day', async () => {
    const { storage } = memory();
    let store = await open(storage);
    const reopen = async () => {
      await store.flush();
      const before = store.getState();
      store = await open(storage);
      const after = store.getState();
      expect({ career: after.career, shift: after.shift, guide: after.guide, settings: after.settings }).toEqual({
        career: before.career,
        shift: before.shift,
        guide: before.guide,
        settings: before.settings,
      });
    };
    store.beginShift();
    store.guideEvent('tab:rules');
    await reopen();
    for (let more = true; more; ) {
      store.decide(right(store), 21_000);
      await reopen();
      more = store.next() === 'desk';
      await reopen();
    }
    expect(store.getState()).toMatchObject({ shift: null, career: { day: 2, guideDone: true } });
  });

  it('runs through all fifteen days', async () => {
    const { storage } = memory();
    const store = await open(storage);
    for (let day = 1; day <= 15; day++) {
      expect(store.getState().career.day).toBe(day);
      finishShift(store);
    }
    expect(store.getState().career).toMatchObject({ day: 16, totals: { correct: 120, judged: 120, shifts: 15 } });
  });

  it('is kept aside, not lost, when a save cannot be read', async () => {
    const { data, storage } = memory({ [SAVE_KEY]: '{"schema":1,"career":' });
    const store = await open(storage);
    expect(store.getState()).toMatchObject({ ready: true, career: { day: 1 } });
    expect(data.get(BROKEN_SAVE_KEY)).toContain('career');
  });

  it('does not stop the game when the storage fails', async () => {
    const broken: KeyValueStorage = {
      getItem: () => Promise.reject(new Error('disk')),
      setItem: () => Promise.reject(new Error('disk')),
    };
    const store = await open(broken);
    finishShift(store);
    await store.flush();
    expect(store.getState().career.day).toBe(2);
  });

  it('can be erased without touching the settings', async () => {
    const { storage } = memory({ [SAVE_KEY]: saveOn(9, { money: 700 }) });
    const store = await open(storage);
    store.changeSettings({ language: 'en', timer: false });
    store.beginShift();
    store.resetCareer();
    expect(store.getState()).toMatchObject({ career: { day: 1, money: 0 }, shift: null, settings: { language: 'en', timer: false } });
  });
});

describe('a shift that breaks the game', () => {
  it('can be dropped without losing the career', async () => {
    const { data, storage } = memory({ [SAVE_KEY]: saveOn(9, { money: 700 }) });
    const store = await open(storage);
    store.beginShift();
    await store.flush();
    await dropSavedShift(storage);
    expect((await open(storage)).getState()).toMatchObject({ career: { day: 9, money: 700 }, shift: null, ageGroup: 'adult' });
    data.clear();
    await dropSavedShift(storage);
    expect(data.size).toBe(0);
  });
});

describe('save files', () => {
  const career = { ...newCareer(pack, 3), day: 5, money: 120 };
  const base = { career, shift: null, guide: [], settings: DEFAULT_SETTINGS, ageGroup: null };

  it('stay small and rebuild the same people', () => {
    const shift = startShift(pack, career);
    const raw = serializeSave(pack, { ...base, shift });
    expect(raw.length).toBeLessThan(2_000);
    expect(parseSave(pack, raw)?.shift).toEqual(shift);
  });

  it('of the first version still open, with everything new at its start', () => {
    const old = JSON.parse(serializeSave(pack, { ...base, career: { ...career, decorations: ['mug'] } }));
    delete old.career.decorations;
    delete old.ageGroup;
    old.settings = { language: 'en', haptics: false, timer: true };
    old.career.lastSummary = { day: 4, correct: 7, total: 8, failed: false, earnings: 200, speedBonus: 20, reputationChange: 5, averageMs: 21_000, doubled: false };
    const save = parseSave(pack, JSON.stringify(old));
    expect(save).toMatchObject({ career: { day: 5, money: 120, decorations: [] }, ageGroup: null });
    expect(save?.settings).toEqual({ ...DEFAULT_SETTINGS, language: 'en', haptics: false });
  });

  it('drop a running shift when the content has changed', () => {
    const raw = serializeSave({ ...pack, version: pack.version + 1 }, { ...base, shift: startShift(pack, career) });
    expect(parseSave(pack, raw)).toMatchObject({ career: { day: 5, money: 120 }, shift: null });
  });

  it('are refused or repaired when they make no sense', () => {
    const edit = (change: (save: Record<string, Record<string, unknown>>) => void) => {
      const save = JSON.parse(serializeSave(pack, { ...base, shift: startShift(pack, career) }));
      change(save);
      return parseSave(pack, JSON.stringify(save));
    };
    for (const raw of ['', 'null', '[]', '{}', '{"schema":2}']) expect(parseSave(pack, raw)).toBeNull();
    expect(edit((save) => (save['career'] = { ...save['career'], day: 'x' }))).toBeNull();
    expect(edit((save) => (save['career'] = { ...save['career'], money: -5 }))).toBeNull();
    expect(edit((save) => (save['career'] = { ...save['career'], reputation: 900, upgrades: { xray: 77, rocket: 1 } }))?.career).toMatchObject({
      reputation: 100,
      upgrades: { xray: 3 },
    });
    expect(edit((save) => (save['shift'] = { ...save['shift'], index: 6 }))?.shift).toBeNull();
    expect(edit((save) => (save['shift'] = { ...save['shift'], day: 4 }))?.shift).toBeNull();
    expect(edit((save) => (save['settings'] = { language: 'de', haptics: 1 }))?.settings).toEqual(DEFAULT_SETTINGS);
  });
});

describe('ads', () => {
  it('are not even prepared on the first two days', async () => {
    const { ads, calls } = adsThat('earned');
    const store = await open(memory().storage, ads);
    for (const day of [1, 2]) {
      expect(store.getState().career.day).toBe(day);
      store.prepareAds();
      finishShift(store);
    }
    // Day 3, but nobody has said how old they are.
    store.prepareAds();
    expect(calls).toEqual({ prepare: 0, show: 0 });
    store.setAgeGroup('adult');
    expect(calls).toEqual({ prepare: 1, show: 0 });
  });

  it('need the age first, which is asked once and only where ads are near', async () => {
    const { storage } = memory({ [SAVE_KEY]: saveOn(2, {}, null) });
    const store = await open(storage);
    expect(mustAskAge(pack, store.getState())).toBe(false);
    finishShift(store);
    expect(mustAskAge(pack, store.getState())).toBe(true);
    store.setAgeGroup('child');
    store.resetCareer();
    await store.flush();
    const again = await open(storage);
    expect(again.getState()).toMatchObject({ ageGroup: 'child', career: { day: 1 } });
    expect(mustAskAge(pack, { ...again.getState(), career: { ...newCareer(pack, 1), day: 5 } })).toBe(false);
  });

  it('never start for children, who get the rewards without them', async () => {
    const { ads, calls } = adsThat('dismissed');
    const store = await open(memory({ [SAVE_KEY]: saveOn(4, {}, 'child') }).storage, ads);
    expect(rewardsAreFree(store.getState())).toBe(true);
    store.prepareAds();
    store.beginShift();
    expect(await store.watchForHint()).toBe('earned');
    expect(store.getState().shift?.hintedCases).toEqual([0]);
    expect(calls).toEqual({ prepare: 0, show: 0 });
  });

  it('never start without an answer', async () => {
    const { ads, calls } = adsThat('earned');
    const store = await open(memory({ [SAVE_KEY]: saveOn(4, {}, null) }).storage, ads);
    store.prepareAds();
    store.beginShift();
    expect(await store.watchForHint()).toBe('unavailable');
    expect(calls).toEqual({ prepare: 0, show: 0 });
  });

  it.each(['dismissed', 'unavailable'] as const)('give nothing and block nothing when %s', async (outcome) => {
    const { ads } = adsThat(outcome);
    const store = await open(memory({ [SAVE_KEY]: saveOn(4) }).storage, ads);
    store.beginShift();
    expect(await store.watchForHint()).toBe(outcome);
    store.decide(wrong(store), 20_000);
    const { shift } = store.getState();
    expect(await store.watchForSecondChance()).toBe(outcome);
    expect(store.getState()).toMatchObject({ shift, adBusy: false });
    expect(store.next()).toBe('desk');
  });

  it('carry on when the ad service itself crashes', async () => {
    const ads = { ...unavailableAds, showRewarded: () => Promise.reject(new Error('boom')) };
    const store = await open(memory({ [SAVE_KEY]: saveOn(4) }).storage, ads);
    store.beginShift();
    expect(await store.watchForHint()).toBe('unavailable');
    expect(store.getState().adBusy).toBe(false);
  });

  it('grant hint, second chance and double pay when earned', async () => {
    const { ads, calls } = adsThat('earned');
    const store = await open(memory({ [SAVE_KEY]: saveOn(4) }).storage, ads);
    store.beginShift();
    await store.watchForHint();
    expect(store.getState().shift?.hintedCases).toEqual([0]);
    store.decide(wrong(store), 20_000);
    await store.watchForSecondChance();
    expect(store.getState().shift).toMatchObject({ phase: 'inspecting', secondChancesUsed: 1 });
    do store.decide(right(store), 25_000);
    while (store.next() === 'desk');
    const { money } = store.getState().career;
    await store.watchForDoublePay();
    expect(store.getState().career.money).toBe(money * 2);
    await store.watchForDoublePay();
    expect(store.getState().career.money).toBe(money * 2);
    expect(calls.show).toBe(4);
  });

  it('run one at a time', async () => {
    let finish = (_: RewardOutcome) => {};
    const ads = { ...unavailableAds, showRewarded: () => new Promise<RewardOutcome>((resolve) => (finish = resolve)) };
    const store = await open(memory({ [SAVE_KEY]: saveOn(4) }).storage, ads);
    store.beginShift();
    const first = store.watchForHint();
    expect(store.getState().adBusy).toBe(true);
    expect(await store.watchForHint()).toBe('unavailable');
    finish('earned');
    expect(await first).toBe('earned');
  });

  it('are never shown to owners of the ad-free version, who still get the rewards', async () => {
    const { ads, calls } = adsThat('earned');
    const owned: PurchaseService = { ...closedShop, ownsRemoveAds: async () => true };
    const store = await open(memory({ [SAVE_KEY]: saveOn(4) }).storage, ads, owned);
    store.beginShift();
    expect(await store.watchForHint()).toBe('earned');
    expect(store.getState().shift?.hintedCases).toEqual([0]);
    expect(calls).toEqual({ prepare: 0, show: 0 });
  });
});

describe('the tutorial', () => {
  it('advances step by step, can be skipped and never comes back', async () => {
    const { storage } = memory();
    const store = await open(storage);
    store.beginShift();
    store.guideEvent('tab:bag');
    expect(store.getState().guide).toEqual([]);
    for (const event of ['tab:rules', 'tab:bag', 'item:fireworks', 'tab:talk', 'ask:contents', 'decide:seize']) store.guideEvent(event);
    expect(store.getState().guide).toEqual(['rules', 'bag', 'inspect', 'talk', 'ask', 'seize']);
    store.skipGuide();
    await store.flush();
    expect((await open(storage)).getState().career.guideDone).toBe(true);
  });

  it('teaches the right decisions', async () => {
    const store = await open(memory().storage);
    store.beginShift();
    expect(right(store)).toBe('seize');
    store.decide('seize', 20_000);
    store.next();
    expect(right(store)).toBe('pass');
  });
});

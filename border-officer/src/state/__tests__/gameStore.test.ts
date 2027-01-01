import { pack } from '@/content';
import { currentCase, newCareer, newProfile, reduceShift, startShift } from '@/engine';
import type { AdsService, RewardOutcome } from '@/services/ads/types';
import type { AgeGroup } from '@/services/age';
import type { AudioService } from '@/services/audio/types';
import { unavailableAds } from '@/services/ads/unavailableAds';
import { closedShop, type PurchaseService } from '@/services/purchases';
import type { KeyValueStorage } from '@/services/storage';

import {
  BROKEN_SAVE_KEY,
  createGameStore,
  dailyStatus,
  dropSavedShift,
  isDailyOpen,
  mustAskAge,
  rewardsAreFree,
  SAVE_KEY,
  type GameStore,
} from '../gameStore';
import { DEFAULT_SETTINGS, newSave, parseSave, serializeSave, type SaveData } from '../save';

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

const calendar = { date: '2027-01-05', week: '2027-W01' };
const silence: AudioService = { play: () => {}, setMusic: () => {} };

async function open(storage: KeyValueStorage, ads: AdsService = unavailableAds, purchases: PurchaseService = closedShop) {
  const store = createGameStore({ storage, ads, purchases, audio: silence, entropy: () => 42, today: () => calendar });
  await store.load();
  return store;
}

const fresh: SaveData = { ...newSave(3), career: { ...newCareer(pack, 3), day: 5, money: 120 } };
const saveOn = (day: number, extra = {}, ageGroup: AgeGroup | null = 'adult') =>
  serializeSave({ ...fresh, career: { ...newCareer(pack, 3), day, ...extra }, ageGroup });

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
    expect(store.getState()).toMatchObject({ career: { day: 1, money: 0 }, careers: {}, shift: null, settings: { language: 'en', timer: false } });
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
  const { career } = fresh;

  it('stay small and rebuild the same people', () => {
    const shift = startShift(pack, career);
    const raw = serializeSave({ ...fresh, shift });
    expect(raw.length).toBeLessThan(2_000);
    expect(parseSave(raw)?.shift).toEqual(shift);
  });

  it('of the first version still open, with everything new at its start', () => {
    const old = JSON.parse(serializeSave({ ...fresh, career: { ...career, decorations: ['mug'] } }));
    for (const key of ['decorations', 'paints', 'wall', 'floor', 'orders']) delete old.career[key];
    for (const key of ['ageGroup', 'versions', 'airport', 'careers', 'parked', 'profile']) delete old[key];
    old.packVersion = 1;
    old.settings = { language: 'en', haptics: false, timer: true };
    old.career.lastSummary = { day: 4, correct: 7, total: 8, failed: false, earnings: 200, speedBonus: 20, reputationChange: 5, averageMs: 21_000, doubled: false };
    const save = parseSave(JSON.stringify(old));
    expect(save).toMatchObject({
      airport: 'border-officer',
      career: { day: 5, money: 120, decorations: [], wall: 'lilac', floor: 'oak', orders: {}, lastSummary: null },
      ageGroup: null,
      profile: newProfile(),
    });
    expect(save?.settings).toEqual({ ...DEFAULT_SETTINGS, language: 'en', haptics: false });
  });

  it('from before streaks and voices go on without them, and a running shift starts to count', () => {
    let shift = startShift(pack, career);
    for (let count = 0; count < 3; count += 1) {
      shift = reduceShift(pack, shift, { type: 'decide', decision: currentCase(shift).truth.decision, elapsedMs: 30_000 });
      shift = reduceShift(pack, shift, { type: 'next' });
    }
    const old = JSON.parse(serializeSave({ ...fresh, shift, settings: { ...DEFAULT_SETTINGS, sound: false } }));
    delete old.career.streak;
    delete old.shift.startStreak;
    delete old.settings.voices;
    for (const verdict of old.shift.verdicts) {
      delete verdict.streak;
      delete verdict.streakBonus;
    }
    const save = parseSave(JSON.stringify(old));
    expect(save?.career.streak).toBe(0);
    expect(save?.shift?.startStreak).toBe(0);
    expect(save?.shift?.verdicts.map(({ streak, streakBonus }) => [streak, streakBonus])).toEqual([[1, 0], [2, 0], [3, 0]]);
    // Who wanted silence gets silence.
    expect(save?.settings).toMatchObject({ sound: false, voices: false });
  });

  it('drop a running shift when the content has changed', () => {
    const save = JSON.parse(serializeSave({ ...fresh, shift: startShift(pack, career) }));
    save.versions[pack.id] -= 1;
    expect(parseSave(JSON.stringify(save))).toMatchObject({ career: { day: 5, money: 120 }, shift: null });
  });

  it('are refused or repaired when they make no sense', () => {
    const edit = (change: (save: Record<string, Record<string, unknown>>) => void) => {
      const save = JSON.parse(serializeSave({ ...fresh, shift: startShift(pack, career) }));
      change(save);
      return parseSave(JSON.stringify(save));
    };
    for (const raw of ['', 'null', '[]', '{}', '{"schema":2}']) expect(parseSave(raw)).toBeNull();
    expect(edit((save) => (save['career'] = { ...save['career'], day: 'x' }))).toBeNull();
    expect(edit((save) => (save['career'] = { ...save['career'], money: -5 }))).toBeNull();
    expect(edit((save) => (save['career'] = { ...save['career'], reputation: 900, upgrades: { xray: 77, rocket: 1 } }))?.career).toMatchObject({
      reputation: 100,
      upgrades: { xray: 3 },
    });
    expect(edit((save) => (save['shift'] = { ...save['shift'], index: 6 }))?.shift).toBeNull();
    expect(edit((save) => (save['shift'] = { ...save['shift'], day: 4 }))?.shift).toBeNull();
    expect(edit((save) => (save['settings'] = { language: 'xx', haptics: 1, difficulty: 'nightmare' }))?.settings).toEqual(DEFAULT_SETTINGS);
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
    expect(mustAskAge(store.getState())).toBe(false);
    finishShift(store);
    expect(mustAskAge(store.getState())).toBe(true);
    store.setAgeGroup('child');
    store.resetCareer();
    await store.flush();
    const again = await open(storage);
    expect(again.getState()).toMatchObject({ ageGroup: 'child', career: { day: 1 } });
    expect(mustAskAge({ ...again.getState(), career: { ...newCareer(pack, 1), day: 5 } })).toBe(false);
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

describe('the daily shift', () => {
  const finishDaily = (store: GameStore) => {
    store.beginDaily();
    do store.decide(right(store), 25_000);
    while (store.next() === 'desk');
  };

  it('opens on day eight, can be played once a date and survives closing the app', async () => {
    const { storage } = memory({ [SAVE_KEY]: saveOn(7) });
    const early = await open(storage);
    early.beginDaily();
    expect(early.getState().shift).toBeNull();
    expect(isDailyOpen(early.getState())).toBe(false);

    const later = memory({ [SAVE_KEY]: saveOn(9, { money: 100 }) }).storage;
    let store = await open(later);
    store.beginDaily();
    store.decide(right(store), 20_000);
    store.next();
    await store.flush();
    const { shift } = store.getState();
    store = await open(later);
    expect(store.getState().shift).toEqual(shift);
    expect(dailyStatus(store.getState())).toBe('running');
    do store.decide(right(store), 25_000);
    while (store.next() === 'desk');
    expect(store.getState()).toMatchObject({
      shift: null,
      finished: 'daily',
      career: { day: 9, money: 100 + 8 * pack.daily.pay },
      profile: { daily: { date: calendar.date, summary: { correct: 8 } }, counters: { dailies: 1 } },
    });
    expect(dailyStatus(store.getState())).toBe('done');
    store.beginDaily();
    expect(store.getState().shift).toBeNull();
    await store.flush();
    expect(dailyStatus((await open(later)).getState())).toBe('done');
  });

  it('and the career shift wait for each other', async () => {
    const { storage } = memory({ [SAVE_KEY]: saveOn(9) });
    let store = await open(storage);
    store.beginShift();
    store.decide(right(store), 20_000);
    const career = store.getState().shift;
    store.beginDaily();
    expect(store.getState()).toMatchObject({ shift: { mode: 'daily' }, parked: { mode: 'career' } });
    await store.flush();
    store = await open(storage);
    expect(store.getState().parked).toEqual(career);
    store.beginShift();
    expect(store.getState()).toMatchObject({ shift: career, parked: { mode: 'daily', index: 0 } });
    finishDaily(store);
    expect(store.getState()).toMatchObject({ shift: null, parked: career });
    store.beginShift();
    expect(store.getState()).toMatchObject({ shift: career, parked: null });
  });

  it('comes back on the next day', async () => {
    let date = '2027-01-05';
    const { storage } = memory({ [SAVE_KEY]: saveOn(9) });
    const store = createGameStore({
      storage, ads: unavailableAds, purchases: closedShop, audio: silence, entropy: () => 1, today: () => ({ date, week: 'w' }),
    });
    await store.load();
    finishDaily(store);
    date = '2027-01-06';
    store.refreshDay();
    expect(dailyStatus(store.getState())).toBe('open');
  });
});

describe('goals and albums', () => {
  it('are kept in the save and survive a new career', async () => {
    const { storage } = memory({ [SAVE_KEY]: saveOn(9) });
    const store = await open(storage);
    expect(store.getState().profile.week).toMatchObject({ key: calendar.week, from: 0, done: false });
    finishShift(store);
    const { profile } = store.getState();
    expect(profile.album.items.length).toBeGreaterThan(5);
    expect(profile.news?.items.length).toBeGreaterThan(5);
    store.resetCareer();
    await store.flush();
    const again = (await open(storage)).getState();
    expect(again).toMatchObject({ career: { day: 1 }, profile: { ...profile, news: null } });
  });
});

describe('"are you sure?"', () => {
  it('reports whether it was a good idea', async () => {
    const store = await open(memory({ [SAVE_KEY]: saveOn(7) }).storage);
    store.beginShift();
    expect(typeof store.press('stay')).toBe('boolean');
    expect(store.press('origin')).toBeNull();
    expect(store.getState().shift?.presses).toHaveLength(1);
  });
});

import { AD_LOAD_TIMEOUT_MS, AD_SHOW_TIMEOUT_MS, AD_START_TIMEOUT_MS } from '@/config/ads';

import { createRewardedAds, type AdEvent, type AdSdk } from '../ads/rewardedAds';

/** An ad SDK whose every step the test controls. */
function fakeSdk(options: { consent?: () => Promise<boolean>; initialize?: () => Promise<void>; onLoad?: (emit: (event: AdEvent) => void) => void } = {}) {
  const log: string[] = [];
  let listener: (event: AdEvent) => void = () => {};
  const emit = (event: AdEvent) => listener(event);
  const sdk: AdSdk = {
    gatherConsent: () => {
      log.push('consent');
      return options.consent ? options.consent() : Promise.resolve(true);
    },
    initialize: () => {
      log.push('initialize');
      return options.initialize ? options.initialize() : Promise.resolve();
    },
    createSlot: () => ({
      load: () => {
        log.push('load');
        options.onLoad?.(emit);
      },
      show: async () => void log.push('show'),
      subscribe: (next) => {
        listener = next;
      },
    }),
    hasPrivacyOptions: async () => true,
    openPrivacyOptions: async () => {},
  };
  return { sdk, log, emit };
}

const answers = (event: AdEvent) => (emit: (event: AdEvent) => void) => void Promise.resolve().then(() => emit(event));
const loadsAtOnce = answers('loaded');
const settle = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('asks for consent before anything else and loads the ad ahead of time', async () => {
  const { sdk, log } = fakeSdk({ onLoad: loadsAtOnce });
  await createRewardedAds(sdk).prepare();
  expect(log).toEqual(['consent', 'initialize', 'load']);
});

it('requests nothing without consent, and asks again the next time', async () => {
  const { sdk, log } = fakeSdk({ consent: async () => false });
  const ads = createRewardedAds(sdk);
  await ads.prepare();
  expect(await ads.showRewarded()).toBe('unavailable');
  expect(log).toEqual(['consent', 'consent']);
});

it('pays only when the ad was watched to the end, then loads the next one', async () => {
  const { sdk, log, emit } = fakeSdk({ onLoad: loadsAtOnce });
  const ads = createRewardedAds(sdk);
  const watched = ads.showRewarded();
  await settle();
  emit('earned');
  emit('closed');
  expect(await watched).toBe('earned');
  const closed = ads.showRewarded();
  await settle();
  emit('closed');
  expect(await closed).toBe('dismissed');
  expect(log.filter((entry) => entry === 'load')).toHaveLength(3);
});

it('gives up quickly when there is no ad', async () => {
  const { sdk } = fakeSdk({ onLoad: answers('error') });
  expect(await createRewardedAds(sdk).showRewarded()).toBe('unavailable');
});

it('gives up when the ad never loads', async () => {
  const result = createRewardedAds(fakeSdk().sdk).showRewarded();
  await jest.advanceTimersByTimeAsync(AD_LOAD_TIMEOUT_MS + 1);
  expect(await result).toBe('unavailable');
});

it('gives up when consent or the SDK never answers', async () => {
  for (const options of [{ consent: () => new Promise<boolean>(() => {}) }, { initialize: () => new Promise<void>(() => {}) }]) {
    const result = createRewardedAds(fakeSdk(options).sdk).showRewarded();
    await jest.advanceTimersByTimeAsync(AD_START_TIMEOUT_MS + 1);
    expect(await result).toBe('unavailable');
  }
});

it('does not hang when a running ad never reports that it was closed', async () => {
  const { sdk, emit } = fakeSdk({ onLoad: loadsAtOnce });
  const result = createRewardedAds(sdk).showRewarded();
  await settle();
  emit('earned');
  await jest.advanceTimersByTimeAsync(AD_SHOW_TIMEOUT_MS + 1);
  expect(await result).toBe('earned');
});

it('recovers after being offline', async () => {
  let online = false;
  const { sdk } = fakeSdk({ consent: async () => (online ? true : Promise.reject(new Error('offline'))), onLoad: loadsAtOnce });
  const ads = createRewardedAds(sdk);
  expect(await ads.showRewarded()).toBe('unavailable');
  online = true;
  const result = ads.showRewarded();
  await settle();
  expect(await Promise.race([result, Promise.resolve('showing')])).toBe('showing');
});

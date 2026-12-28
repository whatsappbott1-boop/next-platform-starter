import { pack } from '@/content';

import { guideTarget } from '../desk/guideTarget';
import { createStopwatch } from '../desk/stopwatch';

it('counts only running time', () => {
  let now = 1_000;
  const watch = createStopwatch(() => now);
  now = 5_000;
  expect(watch.read()).toBe(0);
  watch.start();
  now = 8_000;
  watch.start();
  expect(watch.read()).toBe(3_000);
  watch.stop();
  watch.stop();
  now = 60_000;
  expect(watch.read()).toBe(3_000);
  watch.start();
  now = 61_000;
  expect(watch.read()).toBe(4_000);
});

it('always points the tutorial at something that is on the screen', () => {
  const step = (id: string) => {
    const found = pack.guide.find((entry) => entry.id === id);
    if (!found) throw new Error(id);
    return found;
  };
  expect(guideTarget(step('rules'), 'docs')).toBe('tab:rules');
  expect(guideTarget(step('inspect'), 'bag')).toBe('item:fireworks');
  expect(guideTarget(step('inspect'), 'docs')).toBe('tab:bag');
  expect(guideTarget(step('ask'), 'rules')).toBe('tab:talk');
  expect(guideTarget(step('nerves'), 'docs')).toBe('tab:talk');
  expect(guideTarget(step('nerves'), 'talk')).toBe('ask:nerves');
  expect(guideTarget(step('seize'), 'docs')).toBe('decide:seize');
});

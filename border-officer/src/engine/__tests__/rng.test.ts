import { createRng, hashSeed } from '../rng';

describe('rng', () => {
  it('repeats itself for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect(Array.from({ length: 50 }, a.next)).toEqual(Array.from({ length: 50 }, b.next));
  });

  it('keeps integers inside the requested range and reaches both ends', () => {
    const rng = createRng(7);
    const seen = new Set(Array.from({ length: 500 }, () => rng.int(3, 6)));
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
  });

  it('gives forks their own stream', () => {
    const a = createRng(1);
    const b = createRng(1);
    const fork = a.fork('x');
    for (let i = 0; i < 20; i++) fork.next();
    expect(a.next()).toBe(b.next());
  });

  it('shuffles without losing or repeating entries', () => {
    const list = [1, 2, 3, 4, 5, 6, 7];
    expect(createRng(3).shuffle(list).sort()).toEqual(list);
  });

  it('respects weights', () => {
    const rng = createRng(5);
    const picks = Array.from({ length: 2000 }, () => rng.weighted(['a', 'b'], (entry) => (entry === 'a' ? 3 : 1)));
    const share = picks.filter((entry) => entry === 'a').length / picks.length;
    expect(share).toBeGreaterThan(0.7);
    expect(share).toBeLessThan(0.8);
  });

  it('separates neighbouring seeds', () => {
    const seeds = new Set(Array.from({ length: 5000 }, (_, i) => hashSeed('case', i)));
    expect(seeds.size).toBe(5000);
  });
});

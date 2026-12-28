import type { SealId } from '@/content/world';

import { box, circle, type Shape } from './shapes';

/** Country seals on a 48 × 48 grid. Each has a clearly different outline, also without color. */
export const sealShapes: Readonly<Record<SealId, Shape>> = {
  sun: {
    body: [circle(24, 24, 9)],
    strokes: [
      ['M24 4v7', 4], ['M24 37v7', 4], ['M4 24h7', 4], ['M37 24h7', 4],
      ['M10 10l5 5', 4], ['M33 33l5 5', 4], ['M38 10l-5 5', 4], ['M15 33l-5 5', 4],
    ],
  },
  leaf: { body: ['M8 40Q4 10 42 6q-1 38-34 34Z'], lines: [['M12 37L30 18', 3]], strokes: [['M4 46l8-9', 3]] },
  feather: { body: ['M12 38Q8 18 26 8 38 2 42 6q2 6-6 18-8 12-20 14Z'], strokes: [['M4 46l8-8', 3]], lines: [['M12 38L32 16', 3], 'M20 28l-6-2', 'M25 23l-6-3', 'M22 31l8 1', 'M27 26l9 0'] },
  moon: { body: ['M31 5A20 20 0 1 0 43 33 17 17 0 0 1 31 5Z'] },
  wave: { body: [], strokes: [['M4 15q7-9 13 0t14 0 13 0', 5], ['M4 27q7-9 13 0t14 0 13 0', 5], ['M4 39q7-9 13 0t14 0 13 0', 5]] },
  star: { body: ['M24 3l6.2 13.5L45 18 34 28l3.2 15L24 35.5 10.8 43 14 28 3 18l14.8-1.5Z'] },
  key: { body: [circle(14, 24, 10), box(22, 21, 23, 6, 1), box(34, 26, 4, 8), box(41, 26, 4, 6)], cut: [circle(14, 24, 4)] },
  anchor: {
    body: [circle(24, 9, 5.5), box(21.5, 13, 5, 30), box(13, 18, 22, 5, 2)],
    cut: [circle(24, 9, 2)],
    strokes: [['M6 29q2 14 18 14t18-14', 5]],
  },
};

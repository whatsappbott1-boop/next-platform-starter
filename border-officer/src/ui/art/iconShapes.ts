import { box, circle, type Shape } from './shapes';

/** Interface icons on a 48 × 48 grid. */
export const iconShapes = {
  coin: { body: [circle(24, 24, 20)], cut: [circle(24, 24, 15)], strokes: [['M24 15.5l8.5 8.5-8.5 8.5-8.5-8.5Z', 4]] },
  shield: { body: ['M24 3l18 6v14q0 15-18 22Q6 38 6 23V9Z'], lines: [['M15 24l7 7 12-14', 4]] },
  clock: { body: [circle(24, 24, 20)], lines: [['M24 12v13l8 5', 4]] },
  gear: {
    body: [circle(24, 24, 14), box(20, 3, 8, 42, 2), box(3, 20, 42, 8, 2), 'M12 6l30 30-6 6L6 12Z', 'M42 12L12 42l-6-6L36 6Z'],
    cut: [circle(24, 24, 7)],
  },
  back: { body: [], strokes: [['M30 9L15 24l15 15', 6]] },
  docs: { body: [box(8, 4, 32, 40, 4)], lines: [['M15 15h18', 3.5], ['M15 24h18', 3.5], ['M15 33h10', 3.5]] },
  bag: { body: [box(4, 15, 40, 27, 5)], strokes: [['M17 14V8q0-2 2-2h10q2 0 2 2v6', 4]], lines: [['M14 16v25', 3], ['M34 16v25', 3]] },
  talk: { body: ['M8 6h32q4 0 4 4v20q0 4-4 4H24L12 44V34H8q-4 0-4-4V10q0-4 4-4Z'], cut: [circle(15, 20, 3), circle(24, 20, 3), circle(33, 20, 3)] },
  rules: { body: ['M24 11Q14 5 4 9v30q10-4 20 2 10-6 20-2V9q-10-4-20 2Z'], lines: [['M24 11v30', 3]] },
  lock: { body: [box(8, 21, 32, 23, 5)], strokes: [['M15 21v-6q0-9 9-9t9 9v6', 5]] },
  check: { body: [], strokes: [['M8 25l11 11 21-24', 7]] },
  cross: { body: [], strokes: [['M11 11l26 26', 7], ['M37 11L11 37', 7]] },
  paw: { body: ['M24 22q11 0 13 11 1 9-7 9-3 0-6-2-3 2-6 2-8 0-7-9 2-11 13-11Z', circle(9, 21, 5), circle(18, 11, 5.5), circle(30, 11, 5.5), circle(39, 21, 5)] },
  play: { body: [box(3, 8, 42, 32, 6)], cut: ['M19 16l14 8-14 8Z'] },
  bulb: { body: ['M24 4q15 1 15 15 0 7-7 13v5H16v-5q-7-6-7-13Q9 5 24 4Z', box(17, 39, 14, 5, 2)] },
  plane: { body: ['M44 8q-4-4-9 1l-7 7L8 10l-4 4 16 10-8 8-6-1-3 3 8 4 4 8 3-3-1-6 8-8 10 16 4-4-6-20 7-7q6-5 4-9Z'] },
  pause: { body: [box(11, 8, 9, 32, 2), box(28, 8, 9, 32, 2)] },
  mail: { body: [box(4, 9, 40, 30, 4)], lines: [['M6 13l18 14 18-14', 4]] },
  up: { body: ['M24 4l18 19H31v21H17V23H6Z'] },
  eye: { body: ['M3 24Q24 2 45 24 24 46 3 24Z'], cut: [circle(24, 24, 9)], strokes: [['M24 24h.1', 9]] },
  alert: { body: ['M24 3L46 43H2Z'], lines: [['M24 17v12', 5], ['M24 36.5h.1', 5.5]] },
  star: { body: ['M24 3l6.4 13.6L45 18.4 34.4 28.6 37 43.5 24 36.2 11 43.5l2.6-14.9L3 18.4l14.6-1.8Z'] },
  calendar: { body: [box(5, 9, 38, 34, 5), box(13, 4, 5, 9, 2), box(30, 4, 5, 9, 2)], cut: [box(10, 19, 28, 19, 2)], strokes: [['M17 29l5 5 10-10', 4]] },
  album: { body: [box(7, 4, 34, 40, 4)], cut: [circle(24, 19, 7), 'M13 36q2-9 11-9t11 9Z'] },
  share: { body: [circle(12, 24, 6.5), circle(36, 10, 6.5), circle(36, 38, 6.5)], strokes: [['M12 24L36 10', 4], ['M12 24l24 14', 4]] },
  globe: { body: [circle(24, 24, 20)], lines: [['M4 24h40', 3], ['M24 4q-18 20 0 40', 3], ['M24 4q18 20 0 40', 3]] },
  chief: { body: ['M6 24q0-14 18-14t18 14l-3 7H9Z', box(9, 32, 30, 7, 3)], cut: ['M24 14l2.4 5 5.4.6-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.6Z'] },
  retry: { body: ['M36 3v16H20Z'], strokes: [['M34 13a16 16 0 1 0 5 15', 6]] },
} satisfies Record<string, Shape>;

export type IconName = keyof typeof iconShapes;

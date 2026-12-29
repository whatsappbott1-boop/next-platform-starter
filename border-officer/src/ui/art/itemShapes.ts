import { box, circle, type Shape } from './shapes';

/** Silhouettes of all 40 items on a 48 × 48 grid. Drawn for this game. */
export const itemShapes: Readonly<Record<string, Shape>> = {
  tshirt: { body: ['M16 8L5 14l4 9 5-2v20h20V21l5 2 4-9-11-6q-8 7-16 0Z'], lines: ['M16 8q8 9 16 0'] },
  sneakers: {
    body: ['M5 17q7 5 12 0l8 9q6 4 14 4 5 2 4 9H5Z'],
    lines: ['M5 34h38', 'M20 20l-4 4', 'M24 24l-4 4'],
  },
  hat: { body: ['M14 29q-1-18 10-18t10 18Z', 'M3 30q21-9 42 0-21 10-42 0Z'], lines: ['M14 25q10 5 20 0'] },
  sunglasses: {
    body: ['M4 18h17q1 13-8 13-8 0-9-13Z', 'M27 18h17q-1 13-9 13-9 0-8-13Z'],
    strokes: [['M21 20q3-3 6 0', 3], ['M4 18l-2-5', 3], ['M44 18l2-5', 3]],
  },
  toothbrush: { body: [box(3, 27, 42, 5, 2.5), box(29, 14, 14, 11, 2)], lines: ['M33 14v11', 'M36 14v11', 'M39 14v11'] },
  book: {
    body: ['M24 12Q14 7 4 11v27q10-4 20 1 10-5 20-1V11q-10-4-20 1Z'],
    lines: ['M24 12v27', 'M9 18q6-2 11 1', 'M9 25q6-2 11 1', 'M28 19q5-3 11-1', 'M28 26q5-3 11-1'],
  },
  umbrella: {
    body: ['M4 24Q6 7 24 7t20 17q-5-4-10 0-5-4-10 0-5-4-10 0-5-4-10 0Z'],
    strokes: [['M24 22v16q0 5-4 5t-4-5', 3], ['M24 7V3', 3]],
  },
  headphones: { body: [box(5, 25, 10, 16, 4), box(33, 25, 10, 16, 4)], strokes: [['M10 27v-4q0-15 14-15t14 15v4', 4]] },
  laptop: { body: [box(9, 9, 30, 21, 2), 'M5 32h38l3 6H2Z'], cut: [box(12, 12, 24, 15, 1)] },
  teddy: {
    body: [circle(13, 10, 5), circle(35, 10, 5), circle(24, 17, 12), circle(24, 36, 10), circle(12, 33, 4), circle(36, 33, 4)],
    cut: [circle(20, 15, 1.7), circle(28, 15, 1.7), circle(24, 20, 2.2)],
  },
  snow_globe: { body: [circle(24, 19, 15), 'M11 35h26l4 9H7Z'], cut: ['M24 8l7 17H17Z', circle(14, 15, 1.4), circle(34, 14, 1.4), circle(33, 22, 1.4)] },
  hair_dryer: { body: ['M6 11h25q10 1 10 9t-10 9H6Z', 'M22 28h11l-3 16h-8Z'], lines: ['M12 11v18', 'M9 15v10'] },
  ukulele: {
    body: [circle(15, 34, 10), circle(21, 25, 7), 'M22 21L36 7l5 5-14 14Z', 'M34 5l3-3 9 9-3 3Z'],
    cut: [circle(18, 30, 3.2)],
  },
  teapot: {
    body: ['M12 20q12-10 24 0 4 16-6 20H18Q8 36 12 20Z', circle(24, 11, 3)],
    lines: ['M13 21h22'],
    strokes: [['M36 27q6-2 8-10', 4], ['M12 23q-9-1-8 6 2 6 10 5', 3]],
  },
  chocolate: { body: [box(10, 5, 28, 38, 3)], lines: ['M24 5v38', 'M10 14.5h28', 'M10 24h28', 'M10 33.5h28'] },
  magnet: {
    body: ['M7 7h11v18q0 7 6 7t6-7V7h11v18q0 18-17 18T7 25Z'],
    cut: [box(7, 7, 11, 7), box(30, 7, 11, 7)],
  },
  yoga_mat: { body: [box(3, 16, 34, 17, 6), circle(37, 24.5, 8.5)], lines: ['M13 16v17', 'M24 16v17', 'M37 24.5a2 2 0 1 1 3 2 4.5 4.5 0 1 1 1-5'] },
  chess_set: {
    body: [
      circle(15, 16, 7),
      'M5 43h20l-3-6q-3-4-3-13h-8q0 9-3 13Z',
      'M28 43h17v-4h-3V27h3v-9h-4v3h-2v-3h-5v3h-2v-3h-4v9h3v12h-3Z',
    ],
  },
  fireworks: {
    body: ['M24 2l9 12H15Z', box(17, 14, 14, 20, 1)],
    lines: ['M17 21l14-4', 'M17 28l14-4'],
    strokes: [['M24 34v12', 3], 'M9 9l-4-4', 'M8 16H2', 'M39 9l4-4', 'M40 16h6', 'M10 23l-5 4', 'M38 23l5 4'],
  },
  stink_bomb: {
    body: [circle(24, 31, 14), box(20, 13, 8, 6, 1)],
    cut: [circle(19, 29, 2.4), circle(29, 29, 2.4)],
    lines: ['M18 38q3-3 6 0t6 0'],
    strokes: ['M14 12q-4-4 0-8', 'M24 9q-3-3 0-7', 'M34 12q4-4 0-8'],
  },
  signal_jammer: {
    body: [box(9, 20, 30, 24, 3)],
    cut: [box(13, 25, 13, 8, 1), circle(32, 28, 2.6), circle(32, 37, 2.6)],
    lines: ['M13 38h12'],
    strokes: [['M15 20V7', 3], ['M24 20V3', 3], ['M33 20V7', 3]],
  },
  sword: { body: ['M44 3l1 1-2 9-23 23-8-8L35 5Z', 'M8 24l16 16-3 3L5 27Z', 'M10 33l5 5-7 7-5-5Z'], lines: ['M40 8L17 31'] },
  gas_canister: { body: ['M13 19q0-7 11-7t11 7v25H13Z', box(20, 5, 8, 8, 1)], cut: [box(13, 25, 22, 8)], strokes: [['M15 5h18', 3]] },
  fake_stamps: {
    body: [
      'M12 30V20q-5-4-2-10 6-6 12 0 3 6-2 10v10Z', box(6, 30, 20, 7, 1),
      'M32 34v-7q-4-3-2-8 5-5 10 0 2 5-2 8v7Z', box(28, 34, 16, 6, 1),
    ],
    strokes: [['M6 42h20', 2.5], ['M28 44h16', 2.5]],
  },
  gold_bar: { body: ['M4 38l6-19h28l6 19Z', 'M11 17l4-7h18l4 7Z'], cut: ['M17 25h14l1 6H16Z'] },
  tiara: {
    body: ['M6 38L3 15l12 9L24 7l9 17 12-9-3 23Z', circle(3, 13, 2.6), circle(24, 5, 2.6), circle(45, 13, 2.6)],
    cut: [circle(24, 27, 3.4), circle(14, 31, 2.2), circle(34, 31, 2.2)],
  },
  necklace: {
    body: [
      circle(8, 7, 2.6), circle(8, 14, 2.6), circle(10, 21, 2.6), circle(15, 27, 2.6), circle(33, 27, 2.6), circle(38, 21, 2.6),
      circle(40, 14, 2.6), circle(40, 7, 2.6), 'M17 31h14l5 6-12 10-12-10Z',
    ],
    lines: ['M12 37h24', 'M20 31l4 6 4-6'],
  },
  vase: {
    body: ['M16 4h16l-4 9q12 6 9 19-2 9-7 12H18q-5-3-7-12-3-13 9-19Z'],
    lines: ['M11 24h26', 'M11 33h26', 'M12 31l4-5 4 5 4-5 4 5 4-5 4 5'],
  },
  watch: { body: [box(17, 2, 14, 13, 2), box(17, 33, 14, 13, 2), circle(24, 24, 13)], cut: [circle(24, 24, 9)], strokes: [['M24 18v6l5 3', 2.5]] },
  cheese: { body: ['M3 27L36 10q9 7 9 17Z', box(3, 28, 42, 12, 1)], cut: [circle(13, 34, 3), circle(29, 35, 3.6), circle(35, 20, 3), circle(39, 32, 1.8)] },
  sausage: { body: [], strokes: [['M15 10Q3 22 12 34q12 11 25 1 9-12-3-24', 9], ['M15 10l-3-5', 3], ['M34 11l3-5', 3]] },
  fish: { body: ['M3 24q13-16 30-4l12-9v26l-12-9Q16 40 3 24Z'], cut: [circle(12, 22, 2)], lines: ['M19 16q5 8 0 16', 'M37 20l5-3', 'M37 28l5 3'] },
  eggs: {
    body: ['M14 43Q4 43 4 32q1-13 10-15 9 2 10 15 0 11-10 11Z', 'M35 43q-9 0-9-10 1-12 9-14 8 2 9 14 0 10-9 10Z', 'M25 20q-7 0-7-7 0-8 7-10 7 2 7 10 0 7-7 7Z'],
  },
  pills: { body: [box(13, 4, 22, 9, 2), box(11, 15, 26, 29, 4)], cut: [box(11, 22, 26, 15)], strokes: [['M24 25v9', 3], ['M19.5 29.5h9', 3]] },
  syrup: { body: ['M19 3h10v9q8 3 8 11v21H11V23q0-8 8-11Z'], cut: [box(11, 26, 26, 12)], lines: ['M19 8h10'], strokes: ['M24 28q4 4 0 8-4-4 0-8Z'] },
  ampoules: {
    body: ['M4 43V21l3-6V5h4v10l3 6v22Z', 'M19 43V21l3-6V5h4v10l3 6v22Z', 'M34 43V21l3-6V5h4v10l3 6v22Z'],
    lines: ['M4 29h10', 'M19 27h10', 'M34 31h10'],
  },
  cactus: { body: [box(19, 5, 10, 31, 5), 'M20 29h-6q-7 0-7-7v-6h6v7h7Z', 'M28 25h6v-9h6v9q0 6-6 6h-6Z', 'M13 35h22l-3 11H16Z'], lines: ['M24 10v20'] },
  turtle: { body: ['M6 32Q7 11 23 11t17 21Z', circle(42, 28, 5), box(10, 33, 8, 7, 2), box(28, 33, 8, 7, 2), 'M7 30l-5 4 6 1Z'], cut: [circle(43, 27, 1.3)], lines: ['M14 31l5-12h9l5 12', 'M19 19l-4-5', 'M28 19l4-5'] },
  rabbit: {
    body: [circle(20, 33, 12), circle(32, 21, 9), 'M27 14Q21 1 26 1q6 2 5 13Z', 'M33 13q-1-12 5-11 4 4-1 13Z', circle(7, 33, 4.5), box(24, 39, 12, 6, 3)],
    cut: [circle(35, 19, 1.8)],
  },
  parrot: {
    body: ['M16 9q3-6 10-6 8 1 9 12 2 15-10 24l-7 8-1-10Q9 27 12 16Z', 'M33 9q10 2 6 12l-6-4Z'],
    cut: [circle(27, 11, 2)],
    lines: ['M15 20q11 4 8 16'],
    strokes: ['M12 42h22'],
  },
  golden_stamp: {
    body: ['M19 30q1-6-2-10a9.5 9.5 0 1 1 14 0q-3 4-2 10Z', box(9, 30, 30, 8, 2), box(6, 40, 36, 5, 1)],
    cut: ['M24 7l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6Z'],
  },
};

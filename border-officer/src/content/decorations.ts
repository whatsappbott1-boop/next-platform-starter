import type { ContentPack, PaintDef } from '@/engine';

/**
 * Things for the office. They look nice and do nothing else, so nobody has to buy them to play
 * well. Texts: `decor.<id>.name|text`, pictures: `ui/art/Office.tsx`.
 */
export const decorations: ContentPack['decorations'] = [
  { id: 'plant', cost: 300 },
  { id: 'mug', cost: 450 },
  { id: 'lamp', cost: 700 },
  { id: 'poster', cost: 1000 },
  { id: 'gramophone', cost: 1400 },
  { id: 'aquarium', cost: 1900 },
  { id: 'dog_bed', cost: 2500 },
  { id: 'chandelier', cost: 3500 },
];

const wall = (id: string, color: string, cost = 350): PaintDef => ({ id, part: 'wall', color, cost });
const floor = (id: string, color: string, cost = 350): PaintDef => ({ id, part: 'floor', color, cost });

/** Colors for the office. Texts: `paint.<id>`. */
export const paints: readonly PaintDef[] = [
  wall('lilac', '#E3DCFF', 0),
  wall('mint', '#CDF3E4'),
  wall('sky', '#CBE9FF'),
  wall('peach', '#FFDFCB'),
  wall('butter', '#FFF0BF'),
  wall('night', '#8E86C9', 900),
  floor('oak', '#F6D9A8', 0),
  floor('slate', '#B9BED6'),
  floor('brick', '#E9A98C'),
  floor('lawn', '#A9DDA0'),
  floor('sea', '#8FCFE8', 900),
];

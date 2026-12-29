import type { ContentPack } from '@/engine';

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

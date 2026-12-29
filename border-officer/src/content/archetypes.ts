import type { ArchetypeDef } from '@/engine';

/**
 * 12 traveller types. A type decides what people wear, pack and say. It has no say in
 * guilt: scenarios are drawn from a separate random stream (see `buildCase`).
 */
const type = (
  id: string,
  minDay: number,
  purposes: readonly string[],
  items: readonly string[],
  look: ArchetypeDef['look'],
): ArchetypeDef => ({
  id,
  minDay,
  purposes,
  items,
  greetings: Array.from({ length: 5 }, (_, index) => `say.hello.${id}.${index + 1}`),
  look,
});

export const archetypes: readonly ArchetypeDef[] = [
  type('executive', 1, ['business', 'holiday'],
    ['laptop', 'book', 'umbrella', 'headphones', 'tshirt', 'toothbrush', 'chess_set', 'chocolate'],
    { outfit: 'suit', prop: 'glasses' }),
  type('backpacker', 1, ['holiday', 'family'],
    ['tshirt', 'sneakers', 'book', 'hat', 'toothbrush', 'yoga_mat', 'ukulele', 'sunglasses'],
    { outfit: 'hoodie', prop: 'backpack' }),
  type('cruiser', 1, ['holiday', 'family'],
    ['hat', 'sunglasses', 'snow_globe', 'magnet', 'umbrella', 'book', 'teapot', 'chess_set'],
    { outfit: 'floral', prop: 'sunhat' }),
  type('student', 1, ['study', 'family'],
    ['laptop', 'book', 'headphones', 'tshirt', 'sneakers', 'chocolate', 'toothbrush', 'magnet'],
    { outfit: 'hoodie', prop: 'headphones' }),
  type('chef', 1, ['business', 'competition'],
    ['teapot', 'book', 'tshirt', 'sneakers', 'chocolate', 'magnet', 'toothbrush', 'umbrella'],
    { outfit: 'chef', prop: 'toque' }),
  type('musician', 1, ['performance', 'holiday'],
    ['ukulele', 'headphones', 'sunglasses', 'tshirt', 'hat', 'hair_dryer', 'book', 'toothbrush'],
    { outfit: 'stripes', prop: 'beret' }),
  type('gamer', 1, ['competition', 'holiday'],
    ['headphones', 'laptop', 'tshirt', 'chocolate', 'teddy', 'sneakers', 'chess_set', 'toothbrush'],
    { outfit: 'jersey', prop: 'headphones' }),
  type('scientist', 1, ['business', 'study'],
    ['laptop', 'book', 'teapot', 'umbrella', 'chess_set', 'toothbrush', 'tshirt', 'snow_globe'],
    { outfit: 'labcoat', prop: 'goggles' }),
  type('influencer', 2, ['holiday', 'business'],
    ['hair_dryer', 'sunglasses', 'hat', 'laptop', 'sneakers', 'tshirt', 'teddy', 'yoga_mat'],
    { outfit: 'stripes', prop: 'sunglasses' }),
  type('athlete', 3, ['competition', 'family'],
    ['sneakers', 'yoga_mat', 'tshirt', 'headphones', 'toothbrush', 'hat', 'chocolate', 'umbrella'],
    { outfit: 'jersey', prop: 'headband' }),
  type('gardener', 5, ['holiday', 'family'],
    ['hat', 'teapot', 'book', 'umbrella', 'sneakers', 'magnet', 'tshirt', 'teddy'],
    { outfit: 'overalls', prop: 'sunhat' }),
  type('collector', 7, ['business', 'holiday'],
    ['snow_globe', 'chess_set', 'teapot', 'magnet', 'book', 'teddy', 'hat', 'umbrella'],
    { outfit: 'suit', prop: 'monocle' }),
];

import type { ItemDef } from '@/engine';

export type Material = 'organic' | 'plastic' | 'metal';

/** Texts: `item.<id>.name|inline`, and `item.<id>.say.1|2` for what the owner may say about it. */
export const item = (id: string, tag: string, material: Material, value: number): ItemDef => ({
  id,
  tags: [tag],
  material,
  value,
  remarks: [1, 2].map((number) => `item.${id}.say.${number}`),
});

/** 40 items and one that is missing. Every item has exactly one tag, so no item can break two rules by accident. */
export const items: readonly ItemDef[] = [
  // Always legal
  item('tshirt', 'everyday', 'organic', 15),
  item('sneakers', 'everyday', 'organic', 60),
  item('hat', 'everyday', 'organic', 20),
  item('sunglasses', 'everyday', 'plastic', 25),
  item('toothbrush', 'everyday', 'plastic', 3),
  item('book', 'everyday', 'organic', 12),
  item('umbrella', 'everyday', 'metal', 18),
  item('headphones', 'everyday', 'plastic', 80),
  item('laptop', 'everyday', 'metal', 600),
  item('teddy', 'everyday', 'organic', 20),
  item('snow_globe', 'everyday', 'plastic', 10),
  item('hair_dryer', 'everyday', 'plastic', 35),
  item('ukulele', 'everyday', 'organic', 90),
  item('teapot', 'everyday', 'metal', 30),
  item('chocolate', 'everyday', 'organic', 5),
  item('magnet', 'everyday', 'metal', 4),
  item('yoga_mat', 'everyday', 'plastic', 25),
  item('chess_set', 'everyday', 'organic', 40),
  // Prohibited
  item('fireworks', 'prohibited', 'organic', 45),
  item('stink_bomb', 'prohibited', 'plastic', 8),
  item('signal_jammer', 'prohibited', 'metal', 220),
  item('sword', 'prohibited', 'metal', 350),
  item('gas_canister', 'prohibited', 'metal', 30),
  item('fake_stamps', 'prohibited', 'plastic', 150),
  // Valuables
  item('gold_bar', 'valuable', 'metal', 9000),
  item('tiara', 'valuable', 'metal', 7500),
  item('necklace', 'valuable', 'metal', 4200),
  item('vase', 'valuable', 'plastic', 5600),
  item('watch', 'valuable', 'metal', 3800),
  // Fresh food
  item('cheese', 'food', 'organic', 22),
  item('sausage', 'food', 'organic', 14),
  item('fish', 'food', 'organic', 18),
  item('eggs', 'food', 'organic', 6),
  // Medicine
  item('pills', 'medicine', 'plastic', 28),
  item('syrup', 'medicine', 'plastic', 16),
  item('ampoules', 'medicine', 'plastic', 75),
  // Living things
  item('cactus', 'living', 'organic', 12),
  item('turtle', 'living', 'organic', 50),
  item('rabbit', 'living', 'organic', 40),
  item('parrot', 'living', 'organic', 180),
  // Only in the finale. No rule is about it, because nobody would write "do not steal our stamp".
  item('golden_stamp', 'stolen', 'metal', 12000),
];

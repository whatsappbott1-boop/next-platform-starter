import { readFileSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

const slotSchema = z
  .object({ default: z.string(), options: z.array(z.string().min(1)).min(1) })
  .refine((slot) => slot.options.includes(slot.default), { error: 'default must be one of options' });

const catalogSchema = z.strictObject({
  bodyType: slotSchema,
  skinTone: slotSchema,
  hairStyle: slotSchema,
  outfit: slotSchema,
});

type Catalog = z.infer<typeof catalogSchema>;
export type CharacterSlot = keyof Catalog;
export type CharacterAppearance = Record<CharacterSlot, string>;
export const CHARACTER_SLOTS = Object.keys(catalogSchema.shape) as CharacterSlot[];

/** Appearance options players may choose from. Read once; a malformed file stops startup. */
@Injectable()
export class CharacterCatalog {
  readonly slots: Catalog;
  readonly defaults: CharacterAppearance;

  constructor() {
    const file = new URL('../../config/character-catalog.json', import.meta.url);
    this.slots = catalogSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
    this.defaults = Object.fromEntries(
      CHARACTER_SLOTS.map((slot) => [slot, this.slots[slot].default]),
    ) as CharacterAppearance;
  }

  invalidSlots(appearance: Partial<CharacterAppearance>): CharacterSlot[] {
    return CHARACTER_SLOTS.filter((slot) => {
      const choice = appearance[slot];
      return choice !== undefined && !this.slots[slot].options.includes(choice);
    });
  }
}

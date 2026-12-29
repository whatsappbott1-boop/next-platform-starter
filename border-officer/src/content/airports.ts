import type { ContentPack } from '@/engine';

import { pack } from '.';

/** Every airport is a content pack of its own. The first one is where everybody starts. */
export const airports: readonly ContentPack[] = [pack];

export const HOME = pack.id;

export function airportOf(id: string): ContentPack {
  return airports.find((entry) => entry.id === id) ?? pack;
}

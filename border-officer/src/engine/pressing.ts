import { holds } from './evaluate';
import { createRng, hashSeed } from './rng';
import type { ContentPack, GameCase, Line } from './types';

/**
 * What comes of "are you sure?". The papers and the bag already prove every lie, so this tells
 * a careful player nothing new. It saves a look, or costs some reputation.
 */
export function pressReply(pack: ContentPack, person: GameCase, question: string): { readonly caught: boolean; readonly line: Line } {
  const lie = pack.tells.lies[question];
  const caught = lie !== undefined && holds(pack, lie, person.evidence, person.rules);
  const lines = caught ? (pack.pressing.slips[question] ?? []) : pack.pressing.honest;
  return { caught, line: { text: createRng(hashSeed(person.id, 'press', question)).pick(lines), params: {} } };
}

import type { ContentPack } from '@/engine';

import { archetypes } from './archetypes';
import { afterLastDay, days } from './days';
import { mood, questions } from './dialogue';
import { economy, upgrades } from './economy';
import { guide } from './guide';
import { items } from './items';
import { deception, decisions, rules } from './rules';
import { scenarios } from './scenarios';
import { lessons, specials } from './stories';
import { baseline, documents, pools, seals, world } from './world';

/** Everything that makes the generic engine into "Border Officer". */
export const pack: ContentPack = {
  id: 'border-officer',
  version: 1,
  decisions,
  documents,
  items,
  questions,
  rules,
  archetypes,
  scenarios,
  stories: [...lessons, ...specials],
  days,
  afterLastDay,
  upgrades,
  economy,
  mood,
  guide,
  pools,
  tables: { seals },
  world,
  baseline,
  deception,
};

import type { ContentPack } from '@/engine';

import { archetypes } from './archetypes';
import { afterLastDay, circulars, days, visits } from './days';
import { decorations } from './decorations';
import { mood, questions } from './dialogue';
import { economy, upgrades } from './economy';
import { guide } from './guide';
import { items } from './items';
import { deception, decisions, rules, tells } from './rules';
import { scenarios } from './scenarios';
import { lessons, sequels, specials } from './stories';
import { baseline, documents, pools, seals, world } from './world';

/** Everything that makes the generic engine into "Border Officer". */
export const pack: ContentPack = {
  id: 'border-officer',
  version: 2,
  decisions,
  documents,
  items,
  questions,
  rules,
  archetypes,
  scenarios,
  stories: [...lessons, ...specials, ...sequels],
  days,
  afterLastDay,
  circulars,
  visits,
  decorations,
  upgrades,
  economy,
  mood,
  tells,
  guide,
  pools,
  tables: { seals },
  world,
  baseline,
  deception,
};

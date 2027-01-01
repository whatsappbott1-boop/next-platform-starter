import type { ContentPack } from '@/engine';

import { archetypes } from './archetypes';
import { afterLastDay, circulars, days, events, finale, news, orders, visits } from './days';
import { decorations, paints } from './decorations';
import { mood, questions, reactions, remarks } from './dialogue';
import { daily, difficulties, economy, upgrades } from './economy';
import { guide } from './guide';
import { items } from './items';
import { deception, decisions, pressing, rules, tells } from './rules';
import { scenarios } from './scenarios';
import { finales, lessons, sequels, specials } from './stories';
import { baseline, company, documents, pools, seals, world } from './world';

/** Everything that makes the generic engine into "Border Officer". */
export const pack: ContentPack = {
  id: 'border-officer',
  version: 3,
  decisions,
  documents,
  items,
  questions,
  rules,
  archetypes,
  scenarios,
  stories: [...lessons, ...specials, ...sequels, ...finales],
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
  company,
  pressing,
  reactions,
  remarks,
  events,
  orders,
  difficulties,
  daily,
  paints,
  finale,
  news,
  pools,
  tables: { seals },
  world,
  baseline,
  deception,
};

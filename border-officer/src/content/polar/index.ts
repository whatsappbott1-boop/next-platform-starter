import type { ContentPack, UpgradeDef } from '@/engine';

import { decorations, paints } from '../decorations';
import { mood, questions as homeQuestions, reactions, remarks } from '../dialogue';
import { daily, difficulties, economy, upgrades as homeUpgrades } from '../economy';
import { decisions } from '../rules';
import { seals } from '../world';
import { afterLastDay, circulars, days, events, news } from './days';
import { archetypes, stories } from './people';
import { deception, pressing, rules, scenarios, tells } from './rules';
import { baseline, documents, items, pools, world } from './world';

const checks = ['short_validity', 'name_mismatch', 'forged_seal'];
const detects = ['hot', 'living', 'sample'];

/** Nobody comes in pairs here, and the country is asked for the ticket, which has no seal. */
const questions = homeQuestions.flatMap(({ roundabout, ...question }) => {
  if (question.id === 'companion') return [];
  return [roundabout && question.id === 'stay' ? { ...question, roundabout: { ...roundabout, fromDay: 4 } } : question];
});

/** The same three tools, bought again. They look for other things here. */
const upgrades: readonly UpgradeDef[] = homeUpgrades.map(({ id, levels }) => ({
  id,
  levels: levels.map(({ cost, effect }, index) => ({
    cost,
    effect: {
      ...effect,
      ...(effect.checks ? { checks: checks.slice(0, index + 1) } : {}),
      ...(effect.detects ? { detects } : {}),
    },
  })),
}));

/**
 * The second airport: an engine for decisions, other papers, other rules, other people.
 * Texts are looked up as `polar.<key>` first, so words can be shared or replaced.
 */
export const polar: ContentPack = {
  id: 'polar',
  version: 1,
  decisions,
  documents,
  items,
  questions,
  rules,
  archetypes,
  scenarios,
  stories,
  days,
  afterLastDay,
  circulars,
  visits: [],
  decorations,
  upgrades,
  economy,
  mood,
  tells,
  // Nobody comes here without fifteen days of practice.
  guide: [],
  company: null,
  pressing,
  reactions,
  remarks,
  events,
  orders: { list: [], obeyed: { money: 0, reputation: 0 }, refused: { money: 0, reputation: 0 } },
  difficulties,
  daily,
  paints,
  finale: null,
  news,
  pools,
  tables: { seals },
  world,
  baseline,
  deception,
};

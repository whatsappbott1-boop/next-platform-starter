import type { MoodDef, QuestionDef, ReactionsDef, RemarksDef } from '@/engine';

import { pools } from './world';

const variants = (stem: string, count: number) => Array.from({ length: count }, (_, i) => `${stem}.${i + 1}`);

export const questions: readonly QuestionDef[] = [
  {
    id: 'origin',
    param: 'country',
    lines: { '*': variants('say.origin', 14) },
    // The official seal of a country is shown by the seal check, which opens one day earlier.
    roundabout: {
      fromDay: 12,
      chance: 0.25,
      param: 'seal',
      value: { lookup: 'seals', key: { var: 'claim' } },
      lines: variants('say.origin.seal', 6),
    },
  },
  {
    id: 'purpose',
    lines: Object.fromEntries((pools['purposes'] ?? []).map((id) => [id, variants(`say.purpose.${id}`, 5)])),
  },
  {
    id: 'stay',
    lines: { '*': variants('say.stay', 14) },
    roundabout: {
      fromDay: 6,
      chance: 0.35,
      param: 'until',
      value: { sum: [{ world: 'today' }, { var: 'claim' }] },
      sameMonth: true,
      lines: variants('say.stay.until', 8),
    },
  },
  // Only for two people traveling together.
  { id: 'companion', lines: { '*': variants('say.companion', 8) } },
  { id: 'contents', lines: { deny: variants('say.deny', 14), admit: variants('say.admit', 10) } },
  { id: 'nerves', lines: {} },
];

export const mood: MoodDef = {
  // The overlap is wide on purpose: nerves are a reason to look closer, never proof.
  innocent: [44, 28, 18, 10],
  guilty: [24, 25, 26, 25],
  question: 'nerves',
  calmLines: variants('say.calm', 8),
  nervousLines: variants('say.nervous', 16),
};

/** The last word belongs to the traveler. */
export const reactions: ReactionsDef = {
  right: {
    pass: variants('react.pass', 10),
    fine: variants('react.fine', 7),
    seize: variants('react.seize', 7),
    detain: variants('react.detain', 9),
  },
  wronged: variants('react.wronged', 10),
  slipped: variants('react.slipped', 8),
  lenient: variants('react.lenient', 5),
  harsh: variants('react.harsh', 5),
};

export const remarks: RemarksDef = {
  many: { from: 3, lines: variants('say.many', 6) },
  hidden: variants('say.hidden', 6),
};

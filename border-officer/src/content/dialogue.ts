import type { MoodDef, QuestionDef } from '@/engine';

import { pools } from './world';

const variants = (stem: string, count: number) => Array.from({ length: count }, (_, i) => `${stem}.${i + 1}`);

export const questions: readonly QuestionDef[] = [
  {
    id: 'purpose',
    lines: Object.fromEntries((pools['purposes'] ?? []).map((id) => [id, variants(`say.purpose.${id}`, 2)])),
  },
  { id: 'stay', lines: { '*': variants('say.stay', 4) } },
  { id: 'contents', lines: { deny: variants('say.deny', 6), admit: variants('say.admit', 5) } },
  { id: 'nerves', lines: {} },
];

export const mood: MoodDef = {
  // The overlap is wide on purpose: nerves are a reason to look closer, never proof.
  innocent: [40, 28, 20, 12],
  guilty: [32, 26, 24, 18],
  question: 'nerves',
  calmLines: variants('say.calm', 4),
  nervousLines: variants('say.nervous', 10),
};

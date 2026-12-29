import type { MoodDef, QuestionDef } from '@/engine';

import { pools } from './world';

const variants = (stem: string, count: number) => Array.from({ length: count }, (_, i) => `${stem}.${i + 1}`);

export const questions: readonly QuestionDef[] = [
  { id: 'origin', param: 'country', lines: { '*': variants('say.origin', 14) } },
  {
    id: 'purpose',
    lines: Object.fromEntries((pools['purposes'] ?? []).map((id) => [id, variants(`say.purpose.${id}`, 5)])),
  },
  { id: 'stay', lines: { '*': variants('say.stay', 14) } },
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

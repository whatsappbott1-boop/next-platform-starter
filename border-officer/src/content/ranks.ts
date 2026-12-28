/** Title at the end of the career, by percentage of right decisions. Texts: `rank.<id>`. */
const ranks = [
  { id: 'legend', from: 95 },
  { id: 'expert', from: 85 },
  { id: 'solid', from: 70 },
  { id: 'rookie', from: 0 },
] as const;

export type RankId = (typeof ranks)[number]['id'];

export function rankFor(correct: number, judged: number): { readonly percent: number; readonly rank: RankId } {
  const percent = judged > 0 ? Math.round((correct / judged) * 100) : 0;
  return { percent, rank: ranks.find((entry) => percent >= entry.from)?.id ?? 'rookie' };
}

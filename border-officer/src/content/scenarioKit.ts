import type { Mutation, ScenarioDef } from '@/engine';

/** Short ways to write scenarios. Shared by all airports. */

type Options = Partial<Pick<ScenarioDef, 'needs' | 'unless' | 'minDay' | 'weight' | 'company'>>;

export const violation = (
  id: string,
  group: string,
  breaks: readonly string[],
  ops: readonly Mutation[],
  options: Options = {},
): ScenarioDef => ({
  id,
  kind: 'violation',
  about: breaks[0] ?? null,
  breaks,
  needs: breaks.slice(0, 1),
  unless: [],
  group,
  minDay: 1,
  weight: 1,
  ops,
  ...options,
});

/** Something forbidden in the bag: the owner either admits it or denies it when asked. */
export const inBag = (
  id: string,
  breaks: readonly string[],
  ops: readonly Mutation[],
  options: Options = {},
  admission?: string,
): ScenarioDef[] => [
  violation(
    `${id}_admitted`,
    'bag',
    breaks,
    [...ops, { setAnswer: 'contents', to: { value: 'admit' }, ...(admission ? { line: admission } : {}) }],
    options,
  ),
  violation(`${id}_denied`, 'bag', [...breaks, 'denied_bag'], [...ops, { setAnswer: 'contents', to: { value: 'deny' } }], {
    ...options,
    weight: (options.weight ?? 1) * 1.3,
  }),
];

export const decoy = (
  id: string,
  group: string,
  about: string | null,
  ops: readonly Mutation[],
  options: Options = {},
): ScenarioDef => ({
  id,
  kind: 'decoy',
  about,
  breaks: [],
  needs: about ? [about] : [],
  unless: [],
  group,
  minDay: 1,
  weight: 1,
  ops,
  ...options,
});

/** Goods that a later rule will regulate, but that are perfectly legal today. */
export const notYet = (ruleId: string, ops: readonly Mutation[]): ScenarioDef =>
  decoy(`legal_before_${ruleId}`, 'bagDecoy', null, ops, { unless: [ruleId], minDay: 2, weight: 0.35 });

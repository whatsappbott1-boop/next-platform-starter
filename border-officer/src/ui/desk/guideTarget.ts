import type { GuideStep } from '@/engine';

export type DeskTab = 'docs' | 'bag' | 'talk' | 'rules';

const homes: Readonly<Record<string, DeskTab>> = { item: 'bag', ask: 'talk' };

/** What to point at right now. Leads back to the right tab when the player has wandered off. */
export function guideTarget(step: GuideStep, tab: DeskTab): string {
  const wanted = step.target === `tab:${tab}` ? step.until : step.target;
  const home = homes[wanted.split(':')[0] ?? ''] ?? tab;
  return home === tab ? wanted : `tab:${home}`;
}

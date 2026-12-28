import type { GuideStep } from '@/engine';

/** The first shift teaches the desk while it is being played. Texts: `guide.<id>`. */
export const guide: readonly GuideStep[] = [
  { id: 'rules', caseIndex: 0, target: 'tab:rules', until: 'tab:rules' },
  { id: 'bag', caseIndex: 0, target: 'tab:bag', until: 'tab:bag' },
  { id: 'inspect', caseIndex: 0, target: 'item:fireworks', until: 'item:fireworks' },
  { id: 'talk', caseIndex: 0, target: 'tab:talk', until: 'tab:talk' },
  { id: 'ask', caseIndex: 0, target: 'ask:contents', until: 'ask:contents' },
  { id: 'seize', caseIndex: 0, target: 'decide:seize', until: 'decide:seize' },
  { id: 'nerves', caseIndex: 1, target: 'tab:talk', until: 'ask:nerves' },
  { id: 'proof', caseIndex: 1, target: 'tab:bag', until: 'tab:bag' },
  { id: 'pass', caseIndex: 1, target: 'decide:pass', until: 'decide:pass' },
];

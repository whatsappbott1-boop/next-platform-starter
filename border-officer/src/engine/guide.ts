import type { ContentPack, GuideStep } from './types';

/** Current step of the playable tutorial for the case on the desk, if any. */
export function currentStep(pack: ContentPack, caseIndex: number, completed: readonly string[]): GuideStep | null {
  return pack.guide.find((step) => step.caseIndex === caseIndex && !completed.includes(step.id)) ?? null;
}

/** Marks the current step done when the player performs the event it waits for. */
export function advanceGuide(
  pack: ContentPack,
  caseIndex: number,
  completed: readonly string[],
  event: string,
): readonly string[] {
  const step = currentStep(pack, caseIndex, completed);
  return step && step.until === event ? [...completed, step.id] : completed;
}

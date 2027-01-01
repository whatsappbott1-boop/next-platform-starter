import { createRng, hashSeed } from './rng';
import type { CaseItem, ContentPack, GameCase, Line, ShiftState } from './types';

/** How somebody takes it. `right.<decision>`, or what went wrong. */
export type ReactionKind = `right.${string}` | 'wronged' | 'slipped' | 'lenient' | 'harsh';

function reactionKind(pack: ContentPack, decision: string, correctDecision: string, mistake: string | null): ReactionKind {
  if (mistake === null) return `right.${decision}`;
  if (mistake === 'accusedInnocent') return 'wronged';
  if (mistake === 'missed') return 'slipped';
  const weight = (id: string) => pack.decisions.find((entry) => entry.id === id)?.severity ?? 0;
  return weight(decision) < weight(correctDecision) ? 'lenient' : 'harsh';
}

/** What the person on the desk says about the last verdict. The words come from a deck, like all others. */
export function reactionTo(pack: ContentPack, shift: ShiftState): { readonly kind: ReactionKind; readonly line: Line } | null {
  const kinds = shift.verdicts.map(({ decision, correctDecision, mistake }) => reactionKind(pack, decision, correctDecision, mistake));
  const kind = kinds.at(-1);
  if (kind === undefined) return null;
  const { right, ...wrong } = pack.reactions;
  const lines = kind in wrong ? wrong[kind as keyof typeof wrong] : (right[kind.slice('right.'.length)] ?? []);
  const { deckSeed, turn } = shift.context;
  const order = createRng(hashSeed('reaction', deckSeed, kind)).shuffle(lines);
  const before = kinds.filter((entry) => entry === kind).length - 1;
  const text = order[(turn * Math.ceil(lines.length / 2) + before) % lines.length];
  return text === undefined ? null : { kind, line: { text, params: {} } };
}

/**
 * What the owner says when a thing in the bag is looked at. Anything that a rule could be about is
 * worth a word. Of the ordinary things one is, so that the jokes stay rare.
 */
export function remarkOn(pack: ContentPack, person: GameCase, itemId: string, turn: number): Line | null {
  const { many, hidden } = pack.remarks;
  const plainTags = [pack.baseline.safeTag, ...(pack.baseline.packs ?? [])];
  const defOf = (id: string) => pack.items.find((item) => item.id === id);
  const isPlain = (entry: CaseItem) =>
    !entry.hidden && entry.qty < many.from && (defOf(entry.itemId)?.tags.every((tag) => plainTags.includes(tag)) ?? true);

  const { items } = person.evidence;
  const entry = items.find((candidate) => candidate.itemId === itemId);
  if (!entry) return null;
  if (isPlain(entry) && createRng(hashSeed(person.id, 'chatty')).pick(items.filter(isPlain)).itemId !== itemId) return null;
  const lines = entry.hidden ? hidden : entry.qty >= many.from ? many.lines : (defOf(itemId)?.remarks ?? []);
  const text = lines[(turn + hashSeed(person.id, 'remark')) % lines.length];
  return text === undefined ? null : { text, params: {} };
}

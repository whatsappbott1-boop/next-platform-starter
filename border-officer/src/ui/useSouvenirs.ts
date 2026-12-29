import { storySolved } from '@/engine';
import { specials } from '@/content/stories';
import { useGame, useStore } from '@/state/GameProvider';

/** What the special travelers leave behind. Earned on their first visit or on their second. */
export function useSouvenirs(): readonly { readonly id: string; readonly earned: boolean }[] {
  const { pack } = useStore();
  const career = useGame((state) => state.career);
  return specials.map(({ id }) => ({ id, earned: storySolved(pack, career, id) }));
}

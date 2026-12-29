import { isLesson } from '@/content/stories';
import { storySolved } from '@/engine';
import { useGame, usePack } from '@/state/GameProvider';

/** What the special travelers leave behind. Earned on their first visit or on a later one. */
export function useSouvenirs(): readonly { readonly id: string; readonly earned: boolean }[] {
  const pack = usePack();
  const career = useGame((state) => state.career);
  return pack.stories
    .filter(({ id, sequel }) => !sequel && !isLesson(id))
    .map(({ id }) => ({ id, earned: storySolved(pack, career, id) }));
}

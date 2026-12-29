import { Redirect } from 'expo-router';

import { useGame, useStore } from '@/state/GameProvider';
import { mustAskAge } from '@/state/gameStore';
import { AgeGate } from '@/ui/AgeGate';
import { Backdrop } from '@/ui/art/Backdrop';
import { Desk } from '@/ui/desk/Desk';

export default function DeskScreen() {
  const { pack } = useStore();
  const shift = useGame((state) => state.shift);
  const askAge = useGame((state) => mustAskAge(pack, state));
  if (shift && askAge) return <AgeGate />;
  if (shift?.phase === 'inspecting') return <Desk key={shift.index} shift={shift} />;
  return (
    <>
      <Backdrop />
      <Redirect href={shift ? '/result' : '/'} />
    </>
  );
}

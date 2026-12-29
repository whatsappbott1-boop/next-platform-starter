import { Redirect } from 'expo-router';

import { AtShift, useGame } from '@/state/GameProvider';
import { mustAskAge } from '@/state/gameStore';
import { AgeGate } from '@/ui/AgeGate';
import { Backdrop } from '@/ui/art/Backdrop';
import { Desk } from '@/ui/desk/Desk';

export default function DeskScreen() {
  const shift = useGame((state) => state.shift);
  const askAge = useGame((state) => mustAskAge(state));
  if (shift && askAge) return <AgeGate />;
  if (shift?.phase === 'inspecting') {
    return (
      <AtShift>
        <Desk key={shift.index} shift={shift} />
      </AtShift>
    );
  }
  return (
    <>
      <Backdrop />
      <Redirect href={shift ? '/result' : '/'} />
    </>
  );
}

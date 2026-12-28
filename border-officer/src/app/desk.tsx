import { Redirect } from 'expo-router';

import { useGame } from '@/state/GameProvider';
import { Backdrop } from '@/ui/art/Backdrop';
import { Desk } from '@/ui/desk/Desk';

export default function DeskScreen() {
  const shift = useGame((state) => state.shift);
  if (shift?.phase === 'inspecting') return <Desk key={shift.index} shift={shift} />;
  return (
    <>
      <Backdrop />
      <Redirect href={shift ? '/result' : '/'} />
    </>
  );
}

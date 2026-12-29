import { useWindowDimensions } from 'react-native';

/** From this width on (in dp) there is room for two columns: tablets and unfolded phones. */
export const WIDE = 720;

export function useWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}

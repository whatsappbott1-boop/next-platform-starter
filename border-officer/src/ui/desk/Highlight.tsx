import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../theme';
import { useReducedMotion } from '../useReducedMotion';

/** Id of the element the tutorial points at, or `null`. */
export const HighlightContext = createContext<string | null>(null);

/** Wraps a control and draws a pulsing frame while the tutorial points at it. */
export function Highlight({ id, children, style }: { readonly id: string; readonly children: ReactNode; readonly style?: StyleProp<ViewStyle> }) {
  const active = useContext(HighlightContext) === id;
  const reducedMotion = useReducedMotion();
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!active || reducedMotion) return;
    const step = (toValue: number) => Animated.timing(pulse, { toValue, duration: 480, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(0.4), step(1)]));
    loop.start();
    return () => loop.stop();
  }, [active, pulse, reducedMotion]);

  return (
    <View style={style}>
      {children}
      {active && <Animated.View style={[styles.frame, { opacity: pulse }]} testID={`highlight-${id}`} />}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    ...StyleSheet.absoluteFill,
    borderWidth: 4,
    borderColor: colors.sun,
    borderRadius: 16,
    boxShadow: '0px 0px 0px 2px #221C52',
    pointerEvents: 'none',
  },
});

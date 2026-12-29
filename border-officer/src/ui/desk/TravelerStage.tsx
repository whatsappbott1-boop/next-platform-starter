import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { GameCase, Line } from '@/engine';
import { useTranslator } from '@/state/GameProvider';

import { Traveler } from '../art/Traveler';
import { Text } from '../Text';
import { colors } from '../theme';
import { useReducedMotion } from '../useReducedMotion';

interface TravelerStageProps {
  readonly person: GameCase;
  readonly line: Line;
  readonly size: number;
  /** Speech above the traveler instead of next to them. For wide screens. */
  readonly tall?: boolean;
}

/** The traveler at the counter, what they just said, and how they look saying it. */
export function TravelerStage({ person, line, size, tall = false }: TravelerStageProps) {
  const { say, content } = useTranslator();
  const reducedMotion = useReducedMotion();
  const [entrance] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(entrance, {
      toValue: 1,
      duration: reducedMotion ? 0 : 420,
      easing: Easing.out(Easing.back(1.2)),
      useNativeDriver: true,
    }).start();
  }, [entrance, reducedMotion]);

  useEffect(() => {
    if (person.mood < 2 || reducedMotion) return;
    const step = (toValue: number) => Animated.timing(shake, { toValue, duration: person.mood === 3 ? 70 : 140, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(-1), step(0), Animated.delay(person.mood === 3 ? 500 : 1400)]));
    loop.start();
    return () => loop.stop();
  }, [person.mood, reducedMotion, shake]);

  return (
    <View style={[styles.stage, tall && styles.tallStage]}>
      <Animated.View
        style={{
          transform: [
            { translateX: entrance.interpolate({ inputRange: [0, 1], outputRange: [-size, 0] }) },
            { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-2, 2] }) },
          ],
        }}
      >
        <Traveler seed={person.lookSeed} look={person.look} mood={person.mood} size={size} />
      </Animated.View>
      <View style={[styles.side, tall && styles.tallSide]}>
        <View style={styles.bubble} accessibilityLiveRegion="polite" testID="speech">
          <View style={[styles.tail, tall && styles.tallTail]} />
          <Text variant={tall ? 'body' : 'small'}>{say(line)}</Text>
        </View>
        <View style={styles.tags}>
          <Text variant="label" style={styles.tag} testID="mood">
            {content(`mood.${person.mood}`)}
          </Text>
          <Text variant="label" style={styles.tag}>
            {content(`type.${person.archetypeId}`)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 10, overflow: 'hidden' },
  tallStage: { flex: 1, flexDirection: 'column-reverse', alignItems: 'center', justifyContent: 'flex-start', gap: 14 },
  tallSide: { flex: 0, flexDirection: 'column-reverse', alignSelf: 'stretch', paddingLeft: 0 },
  tallTail: { left: '50%', bottom: -6 },
  side: { flex: 1, gap: 6, alignSelf: 'center', paddingLeft: 4 },
  bubble: { backgroundColor: colors.paper, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 },
  tail: {
    position: 'absolute',
    left: -5,
    bottom: 14,
    width: 14,
    height: 14,
    backgroundColor: colors.paper,
    transform: [{ rotate: '45deg' }],
    borderRadius: 3,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { backgroundColor: 'rgba(255, 255, 255, 0.75)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, overflow: 'hidden' },
});

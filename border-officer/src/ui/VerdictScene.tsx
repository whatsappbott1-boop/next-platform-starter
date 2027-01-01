import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { GameCase, ReactionKind } from '@/engine';
import { useTranslator, useVoice } from '@/state/GameProvider';

import { Traveler, type Expression } from './art/Traveler';
import { SpeechBubble } from './SpeechBubble';
import { Text } from './Text';
import { colors, decisionInks } from './theme';
import { useReducedMotion } from './useReducedMotion';

const FACES: Readonly<Record<string, Expression>> = {
  'right.pass': 'happy',
  'right.fine': 'sulky',
  'right.seize': 'sulky',
  'right.detain': 'shocked',
  wronged: 'angry',
  slipped: 'smug',
  lenient: 'smug',
  harsh: 'angry',
};
const MOVES: Readonly<Partial<Record<Expression, 'hop' | 'shake' | 'sink'>>> = { happy: 'hop', smug: 'hop', angry: 'shake', sulky: 'sink' };
/** A gap in the middle: the face is the point of all this. */
const BARS = [0.07, 0.28, 0.675, 0.885] as const;
/** The stamp lands first, then there is something to say about it. */
const PAUSE = 320;

interface VerdictSceneProps {
  readonly person: GameCase;
  readonly decision: string;
  /** What they say about it. Null while the decision can still be taken back: their face would give the answer away. */
  readonly reaction: { readonly kind: ReactionKind; readonly words: string } | null;
}

/** The moment of truth: the stamp comes down, and somebody has an opinion about it. */
export function VerdictScene({ person, decision, reaction }: VerdictSceneProps) {
  const { content } = useTranslator();
  const voice = useVoice();
  const reducedMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const size = height < 620 ? 112 : height < 740 ? 136 : 164;
  const [stamp] = useState(() => new Animated.Value(0));
  const [answer] = useState(() => new Animated.Value(0));
  const [move] = useState(() => new Animated.Value(0));
  const expression = reaction ? (FACES[reaction.kind] ?? null) : null;
  const jailed = reaction !== null && decision === 'detain';
  const words = reaction?.words ?? '';
  const way = expression ? MOVES[expression] : undefined;

  useEffect(() => {
    if (reducedMotion) {
      stamp.setValue(1);
      return;
    }
    const slam = Animated.timing(stamp, { toValue: 1, duration: 190, easing: Easing.in(Easing.quad), useNativeDriver: true });
    slam.start();
    return () => slam.stop();
  }, [reducedMotion, stamp]);

  useEffect(() => {
    if (words === '') return;
    const speech = setTimeout(() => voice(person.lookSeed, words), PAUSE);
    if (reducedMotion) {
      answer.setValue(1);
      return () => clearTimeout(speech);
    }
    const step = (toValue: number, duration: number) => Animated.timing(move, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const moves = {
      hop: [step(1, 130), step(0, 130), step(0.6, 110), step(0, 110)],
      shake: [1, -1, 1, -1, 0.5, 0].map((to) => step(to, 65)),
      sink: [step(1, 420)],
    };
    const scene = Animated.sequence([
      Animated.delay(PAUSE),
      Animated.parallel([
        Animated.timing(answer, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
        Animated.sequence(way ? moves[way] : []),
      ]),
    ]);
    scene.start();
    return () => {
      clearTimeout(speech);
      scene.stop();
    };
    // Once for every reaction, not again when a sound setting changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, reducedMotion]);

  const offset = {
    hop: { translateY: move.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.12] }) },
    shake: { translateX: move.interpolate({ inputRange: [-1, 1], outputRange: [-size * 0.05, size * 0.05] }) },
    sink: { translateY: move.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.045] }) },
  };

  return (
    <View style={styles.scene}>
      <View style={{ width: size, height: size }}>
        <View style={styles.window}>
          <Animated.View style={way && { transform: [offset[way]] }}>
            <Traveler seed={person.lookSeed} look={person.look} mood={person.mood} size={size} expression={expression} alive words={words} />
          </Animated.View>
          {jailed && (
            <Animated.View
              testID="bars"
              style={[StyleSheet.absoluteFill, { transform: [{ translateY: answer.interpolate({ inputRange: [0, 1], outputRange: [-size, 0] }) }] }]}
            >
              {BARS.map((left) => (
                <View key={left} style={[styles.bar, { left: size * left, width: size * 0.045 }]} />
              ))}
              <View style={[styles.beam, { height: size * 0.05 }]} />
            </Animated.View>
          )}
        </View>
        <Animated.View
          style={[
            styles.stamp,
            { borderColor: decisionInks[decision] ?? colors.ink },
            {
              opacity: stamp.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
              transform: [{ rotate: '-9deg' }, { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [2.6, 1] }) }],
            },
          ]}
        >
          <Text variant="heading" center color={decisionInks[decision] ?? colors.ink} testID="stamp">
            {content(`decision.${decision}`)}
          </Text>
        </Animated.View>
      </View>
      <View style={styles.side}>
        {reaction && (
          <Animated.View
            style={[styles.answer, { opacity: answer, transform: [{ scale: answer.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}
          >
            <SpeechBubble testID="reaction">
              <Text variant="strong">{words}</Text>
            </SpeechBubble>
          </Animated.View>
        )}
        <Text variant="small" style={styles.name}>
          {person.name}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8 },
  window: { ...StyleSheet.absoluteFill, overflow: 'hidden', borderRadius: 20 },
  bar: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#4C4591' },
  beam: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#39336F' },
  stamp: {
    position: 'absolute',
    bottom: -8,
    alignSelf: 'center',
    borderWidth: 4,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
  },
  side: { flex: 1, gap: 6 },
  answer: { alignSelf: 'flex-start' },
  name: { paddingLeft: 6 },
});

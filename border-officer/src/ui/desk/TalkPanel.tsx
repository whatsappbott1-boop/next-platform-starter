import { Pressable, StyleSheet, View } from 'react-native';

import type { GameCase } from '@/engine';
import { useBuzz, useStore, useTranslator } from '@/state/GameProvider';

import { iconShapes } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { Text } from '../Text';
import { colors, TOUCH } from '../theme';
import { Highlight } from './Highlight';

interface TalkPanelProps {
  readonly person: GameCase;
  readonly asked: ReadonlySet<string>;
  readonly onAsk: (questionId: string) => void;
}

export function TalkPanel({ person, asked, onAsk }: TalkPanelProps) {
  const { pack } = useStore();
  const { content, say } = useTranslator();
  const buzz = useBuzz();
  return (
    <View style={styles.panel}>
      {pack.questions.map(({ id }) => {
        const answer = person.answers[id];
        const known = asked.has(id) && answer !== undefined;
        return (
          <Highlight key={id} id={`ask:${id}`}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={content(`question.${id}`)}
              testID={`ask-${id}`}
              onPress={() => {
                buzz('tap');
                onAsk(id);
              }}
              style={({ pressed }) => [styles.question, known && styles.known, pressed && styles.pressed]}
            >
              <Glyph shape={iconShapes.talk} size={18} color={known ? colors.inkSoft : colors.violet} contrast="#FFFFFF" />
              <View style={styles.words}>
                <Text variant={known ? 'label' : 'strong'} color={known ? colors.inkSoft : colors.ink}>
                  {content(`question.${id}`)}
                </Text>
                {known && (
                  <Text variant="strong" testID={`answer-${id}`}>
                    {say(answer)}
                  </Text>
                )}
              </View>
            </Pressable>
          </Highlight>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 7 },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: TOUCH,
    backgroundColor: colors.paper,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  known: { backgroundColor: colors.paperTint, borderColor: colors.paperTint },
  pressed: { borderColor: colors.violet },
  words: { flex: 1 },
});

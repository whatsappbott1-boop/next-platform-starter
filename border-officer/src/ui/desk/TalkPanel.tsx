import { Pressable, StyleSheet, View } from 'react-native';

import type { Clue, GameCase, Line } from '@/engine';
import { useFeedback, usePack, useTranslator } from '@/state/GameProvider';

import { iconShapes } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { Text } from '../Text';
import { colors, TOUCH } from '../theme';
import { Highlight } from './Highlight';

export interface PressedAnswer {
  readonly question: string;
  readonly caught: boolean;
  readonly line: Line;
  /** What came of it, e.g. "+10 credits". */
  readonly outcome: string;
}

interface TalkPanelProps {
  readonly person: GameCase;
  readonly asked: ReadonlySet<string>;
  readonly onAsk?: (questionId: string) => void;
  /** Whether "are you sure?" can be asked about this answer. */
  readonly canPress?: (questionId: string) => boolean;
  readonly onPress?: (questionId: string) => void;
  readonly pressed?: PressedAnswer | null;
  /** Evidence to point at when an old case is opened again. */
  readonly proof?: readonly Clue[];
}

export function TalkPanel({ person, asked, onAsk, canPress, onPress, pressed = null, proof = [] }: TalkPanelProps) {
  const pack = usePack();
  const { t, content, say } = useTranslator();
  const feedback = useFeedback();
  return (
    <View style={styles.panel}>
      {pack.questions.map(({ id }) => {
        const answer = person.answers[id];
        if (!answer) return null;
        const known = asked.has(id);
        const tell = known ? person.tells[id] : undefined;
        const proven = proof.some((clue) => clue.kind === 'answer' && clue.question === id);
        const reply = pressed?.question === id ? pressed : null;
        return (
          <Highlight key={id} id={`ask:${id}`}>
            <View style={[styles.question, known && styles.known, proven && styles.proof]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={content(`question.${id}`)}
                disabled={!onAsk}
                testID={`ask-${id}`}
                onPress={() => {
                  feedback('tap');
                  onAsk?.(id);
                }}
                style={({ pressed: down }) => [styles.ask, down && styles.down]}
              >
                <Glyph
                  shape={iconShapes[proven ? 'alert' : 'talk']}
                  size={18}
                  color={proven ? colors.bad : known ? colors.inkSoft : colors.violet}
                  contrast="#FFFFFF"
                />
                <View style={styles.words}>
                  <Text variant={known ? 'label' : 'strong'} color={known ? colors.inkSoft : colors.ink}>
                    {content(`question.${id}`)}
                  </Text>
                  {known && (
                    <Text variant="strong" color={proven ? colors.bad : colors.ink} testID={`answer-${id}`}>
                      {say(answer)}
                    </Text>
                  )}
                  {tell !== undefined && (
                    <View style={styles.tell}>
                      <Glyph shape={iconShapes.eye} size={14} color={colors.bad} contrast="#FFFFFF" />
                      <Text variant="small" color={colors.bad} style={styles.words} testID={`tell-${id}`}>
                        {content(tell)}
                      </Text>
                    </View>
                  )}
                </View>
              </Pressable>
              {known && canPress?.(id) && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('desk.press.a11y')}
                  onPress={() => onPress?.(id)}
                  testID={`press-${id}`}
                  style={({ pressed: down }) => [styles.press, down && styles.pressDown]}
                >
                  <Text variant="label" center>
                    {t('desk.press')}
                  </Text>
                </Pressable>
              )}
            </View>
            {reply && (
              <View style={[styles.reply, { backgroundColor: reply.caught ? colors.goodTint : colors.badTint }]} accessibilityLiveRegion="polite" testID="press-reply">
                <Text variant="strong">{say(reply.line)}</Text>
                <Text variant="small" color={reply.caught ? colors.good : colors.bad} testID={reply.caught ? 'press-caught' : 'press-offended'}>
                  {reply.outcome}
                </Text>
              </View>
            )}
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
    gap: 4,
    backgroundColor: colors.paper,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.line,
    paddingRight: 4,
  },
  known: { backgroundColor: colors.paperTint, borderColor: colors.paperTint },
  proof: { borderColor: colors.bad },
  ask: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH, paddingLeft: 12, paddingRight: 6, paddingVertical: 6 },
  down: { opacity: 0.6 },
  words: { flex: 1 },
  tell: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  press: { width: 72, minHeight: TOUCH, borderRadius: 12, backgroundColor: colors.sun, alignItems: 'center', justifyContent: 'center', padding: 4 },
  pressDown: { opacity: 0.7 },
  reply: { borderRadius: 14, marginTop: 4, marginLeft: 24, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
});

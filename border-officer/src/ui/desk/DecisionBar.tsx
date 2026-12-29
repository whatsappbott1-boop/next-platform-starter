import { Pressable, StyleSheet, View } from 'react-native';

import { availableDecisions } from '@/engine';
import { usePack, useTranslator } from '@/state/GameProvider';

import { iconShapes, type IconName } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { Text } from '../Text';
import { colors, decisionColors } from '../theme';
import { Highlight } from './Highlight';

const icons: Readonly<Record<string, IconName>> = { pass: 'check', fine: 'coin', seize: 'bag', detain: 'lock' };

interface DecisionBarProps {
  readonly day: number;
  /** The decision that the chief would like to see. */
  readonly wanted: string | null;
  readonly onDecide: (decision: string) => void;
}

export function DecisionBar({ day, wanted, onDecide }: DecisionBarProps) {
  const pack = usePack();
  const { t, content } = useTranslator();
  const open = availableDecisions(pack, day);
  return (
    <View style={styles.bar}>
      {pack.decisions.map(({ id }) => {
        const locked = !open.includes(id);
        const name = content(`decision.${id}`);
        const face = decisionColors[id] ?? colors.line;
        return (
          <Highlight key={id} id={`decide:${id}`} style={styles.slot}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={locked ? `${name}. ${t('desk.locked')}` : id === wanted ? `${name}. ${t('desk.order.wish')}` : name}
              accessibilityState={{ disabled: locked }}
              disabled={locked}
              onPress={() => onDecide(id)}
              testID={`decide-${id}`}
              style={({ pressed }) => [styles.button, { backgroundColor: face }, locked && styles.locked, pressed && styles.pressed]}
            >
              <Glyph shape={iconShapes[icons[id] ?? 'check']} size={20} color={colors.ink} contrast={face} />
              <Text variant="label" center numberOfLines={2} maxFontSizeMultiplier={1.1} style={styles.label}>
                {name}
              </Text>
              {id === wanted && (
                <View style={styles.wish} testID="wish">
                  <Glyph shape={iconShapes.chief} size={18} color={colors.violetDark} contrast="#FFFFFF" />
                </View>
              )}
            </Pressable>
          </Highlight>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 6, paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8 },
  slot: { flex: 1 },
  button: {
    flexGrow: 1,
    minHeight: 62,
    borderRadius: 16,
    borderBottomWidth: 4,
    borderBottomColor: 'rgba(34, 28, 82, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
    paddingVertical: 4,
  },
  label: { fontSize: 12 },
  wish: { position: 'absolute', top: 3, right: 5 },
  locked: { opacity: 0.32 },
  pressed: { transform: [{ translateY: 2 }] },
});

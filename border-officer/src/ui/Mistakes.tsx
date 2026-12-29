import { StyleSheet, View } from 'react-native';

import type { MistakeNote } from '@/engine';
import { usePack, useTranslator } from '@/state/GameProvider';

import { Traveler } from './art/Traveler';
import { Button } from './Button';
import { Card } from './Card';
import { DecisionChip } from './RuleRow';
import { Text } from './Text';
import { colors } from './theme';

/** Everybody the player misjudged, with the reason and what to look at next time. */
interface MistakesProps {
  readonly mistakes: readonly MistakeNote[];
  /** Opens the case again. Missing when the people cannot be found any more. */
  readonly onOpen?: ((index: number) => void) | undefined;
}

export function Mistakes({ mistakes, onOpen }: MistakesProps) {
  const pack = usePack();
  const { t, content } = useTranslator();
  const lookOf = ({ storyId, archetypeId }: MistakeNote) =>
    (pack.stories.find(({ id }) => id === storyId) ?? pack.archetypes.find(({ id }) => id === archetypeId))?.look ?? {};
  return (
    <Card style={styles.card}>
      <Text variant="heading" accessibilityRole="header">
        {t('summary.mistakes')}
      </Text>
      {mistakes.map((mistake, index) => (
        <View key={index} style={styles.row} testID="mistake">
          <Traveler seed={mistake.lookSeed} look={lookOf(mistake)} mood={0} size={52} />
          <View style={styles.words}>
            <Text variant="strong">{mistake.name}</Text>
            <View style={styles.chips}>
              <Text variant="small" color={colors.inkSoft}>
                {t('result.chosen')}
              </Text>
              <DecisionChip decision={mistake.decision} />
              <Text variant="small" color={colors.inkSoft}>
                {t('result.expected')}
              </Text>
              <DecisionChip decision={mistake.correctDecision} />
            </View>
            <Text variant="small">{mistake.ruleId ? content(`rule.${mistake.ruleId}.why`) : t('result.clean')}</Text>
            <Text variant="small" color={colors.violet}>
              {mistake.ruleId ? content(`rule.${mistake.ruleId}.hint`) : t('summary.mistakes.innocent')}
            </Text>
            {onOpen && (
              <Button small tone="secondary" icon="eye" label={t('summary.replay')} onPress={() => onOpen(mistake.index)} testID={`replay-${mistake.index}`} />
            )}
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  words: { flex: 1, gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
});

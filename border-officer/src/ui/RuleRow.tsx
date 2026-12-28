import { StyleSheet, View } from 'react-native';

import type { RuleDef } from '@/engine';
import { useTranslator } from '@/state/GameProvider';

import { Text } from './Text';
import { colors, decisionColors } from './theme';

export function DecisionChip({ decision }: { readonly decision: string }) {
  const { content } = useTranslator();
  return (
    <View style={[styles.chip, { backgroundColor: decisionColors[decision] ?? colors.line }]}>
      <Text variant="label">{content(`decision.${decision}`)}</Text>
    </View>
  );
}

export function RuleRow({ rule }: { readonly rule: RuleDef }) {
  const { content } = useTranslator();
  return (
    <View style={styles.row} accessible>
      <View style={styles.head}>
        <Text variant="strong" style={styles.name}>
          {content(`rule.${rule.id}.name`)}
        </Text>
        <DecisionChip decision={rule.decision} />
      </View>
      <Text variant="small" color={colors.inkSoft}>
        {content(`rule.${rule.id}.text`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 3 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  name: { flexGrow: 1, flexShrink: 1 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});

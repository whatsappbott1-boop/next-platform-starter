import { StyleSheet, View } from 'react-native';

import { circularOn } from '@/engine';
import { useStore, useTranslator } from '@/state/GameProvider';

import { Text } from './Text';
import { colors } from './theme';

/** The temporary order of an overtime day, with the rules that it switches off. */
export function CircularNote({ day }: { readonly day: number }) {
  const { pack } = useStore();
  const { t, content } = useTranslator();
  const circular = circularOn(pack, day);
  if (!circular) return null;
  return (
    <View style={styles.note} testID="circular">
      <Text variant="label" color="#FFE9AE">
        {t('briefing.circular')}
      </Text>
      <Text variant="heading" color="#FFFFFF">
        {content(`circular.${circular.id}.title`)}
      </Text>
      <Text color="#FFFFFF">{content(`circular.${circular.id}.text`)}</Text>
      {circular.suspends?.map((ruleId) => (
        <View key={ruleId} style={styles.off} accessible>
          <Text variant="strong" color="#FFFFFF" style={styles.struck}>
            {content(`rule.${ruleId}.name`)}
          </Text>
          <Text variant="label" color="#FFE9AE">
            {t('briefing.suspended')}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { backgroundColor: colors.violet, borderRadius: 20, padding: 14, gap: 6 },
  off: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  struck: { textDecorationLine: 'line-through' },
});

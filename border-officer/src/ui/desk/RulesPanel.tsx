import { StyleSheet, View } from 'react-native';

import { activeRules, findRule } from '@/engine';
import { useStore, useTranslator } from '@/state/GameProvider';

import { CircularNote } from '../CircularNote';
import { RuleRow } from '../RuleRow';
import { Text } from '../Text';
import { colors } from '../theme';

/** Today's rules, newest first: the newest one is the easiest to forget. */
export function RulesPanel({ day }: { readonly day: number }) {
  const { pack } = useStore();
  const { t } = useTranslator();
  const rules = [...activeRules(pack, day)].reverse().map((ruleId) => findRule(pack, ruleId));
  return (
    <View style={styles.panel}>
      <CircularNote day={day} />
      {rules.map((rule) => (
        <RuleRow key={rule.id} rule={rule} />
      ))}
      <Text variant="small" color={colors.violet}>
        {rules.length > 1 ? `${t('briefing.order')} ` : ''}
        {t('briefing.innocent')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ panel: { gap: 12 } });

import { StyleSheet, View } from 'react-native';

import { findRule, type GameCase } from '@/engine';
import { usePack, useTranslator } from '@/state/GameProvider';

import { CircularNote } from '../CircularNote';
import { RuleRow } from '../RuleRow';
import { Text } from '../Text';
import { colors } from '../theme';

/** The rules for this traveler, newest first: the newest one is the easiest to forget. */
export function RulesPanel({ person, ordinary }: { readonly person: GameCase; readonly ordinary: boolean }) {
  const pack = usePack();
  const { t } = useTranslator();
  const rules = [...person.rules].reverse().map((ruleId) => findRule(pack, ruleId));
  return (
    <View style={styles.panel}>
      {ordinary && <CircularNote day={person.day} />}
      {person.companion && (
        <Text variant="small" testID="company-note">
          {t('desk.company')}
        </Text>
      )}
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

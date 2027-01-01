import { StyleSheet, View } from 'react-native';

import { eventOf, isRoundabout, solve, type Clue, type GameCase } from '@/engine';
import { fieldOf, formatValue } from '@/i18n/formatValue';
import { usePack, useTranslator } from '@/state/GameProvider';

import { Card } from './Card';
import { DecisionChip } from './RuleRow';
import { Text } from './Text';
import { colors } from './theme';

/** Shows which rules were broken, with the evidence for each, and which suspicions were wrong. */
export function Explanation({ person }: { readonly person: GameCase }) {
  const pack = usePack();
  const translator = useTranslator();
  const { t, content, say, date } = translator;
  const { findings, decision, lied } = solve(pack, person.evidence, person.rules);

  const rowsFor = (clue: Clue): readonly (readonly [label: string, value: string])[] => {
    switch (clue.kind) {
      case 'field':
        return [
          [
            `${content(`doc.${clue.doc}`)} · ${content(`doc.${clue.doc}.${clue.field}`)}`,
            formatValue(translator, fieldOf(pack, clue.doc, clue.field), clue.value),
          ],
        ];
      case 'answer': {
        const line = person.answers[clue.question];
        if (!line) return [];
        const said = [t(clue.question === 'companion' ? 'clue.said.companion' : 'clue.said'), say(line)] as const;
        if (!isRoundabout(pack, clue.question, line)) return [said];
        const { country, claim } = line.params;
        return [said, [t('clue.means'), country === undefined ? t('desk.days', { n: Number(claim) }) : content(`country.${String(country)}`)]];
      }
      case 'world':
        return [[content(`world.${clue.key}`), date(Number(clue.value))]];
      case 'lookup':
        return [[content(`table.${clue.table}`), content(`seal.${String(clue.value)}`)]];
      case 'pieces':
        return [[t('clue.pieces'), t('desk.item.qty', { n: clue.value })]];
      case 'absent':
        return [[t('clue.bag'), content(`absent.${clue.tag}`)]];
      case 'item': {
        const { missingFrom } = clue;
        const name = `${content(`item.${clue.itemId}.name`)}${clue.qty > 1 ? ` ×${clue.qty}` : ''}`;
        const found = [t(clue.hidden ? 'clue.bag.hidden' : 'clue.bag'), name] as const;
        return missingFrom
          ? [found, [`${content(`doc.${missingFrom.doc}`)} · ${content(`doc.${missingFrom.doc}.${missingFrom.field}`)}`, t('clue.missing')]]
          : [found];
      }
    }
  };

  const sanctions = new Set(findings.map((finding) => finding.decision));
  const decoys = new Set(person.truth.scenarios.filter((id) => pack.scenarios.some((entry) => entry.id === id && entry.kind === 'decoy')));
  if (person.mood === 3) decoys.add('nervous_wreck');
  if (!lied && Object.keys(person.tells).length > 0) decoys.add('honest_tell');
  if (person.order) decoys.add(person.order.right ? 'order_right' : 'order_wrong');
  const notes = [...decoys].map((id) => content(`note.${id}`));
  // An honest riddle is worth a line too: that is how the next one gets solved.
  const explained = new Set(findings.flatMap(({ clues }) => clues.flatMap((clue) => (clue.kind === 'answer' ? [clue.question] : []))));
  for (const [question, line] of Object.entries(person.answers)) {
    if (isRoundabout(pack, question, line) && !explained.has(question)) notes.push(say({ text: `note.roundabout.${question}`, params: line.params }));
  }
  // What could not be seen did not count.
  if ((eventOf(pack, person)?.suspends.length ?? 0) > 0) notes.push(content(`event.${String(person.event)}.short`));

  return (
    <Card style={styles.card}>
      <View style={styles.lie}>
        <Text variant="label" color={colors.inkSoft}>
          {t('result.question')}
        </Text>
        <Text variant="heading" color={lied ? colors.bad : colors.good} testID="lied">
          {t(lied ? 'result.lied' : 'result.honest')}
        </Text>
      </View>

      <Text variant="heading" accessibilityRole="header">
        {t('result.why')}
      </Text>
      {findings.length === 0 && <Text testID="why">{t('result.clean')}</Text>}
      {findings.map(({ ruleId, decision: sanction, clues }) => {
        const rows = new Map(clues.flatMap(rowsFor).map((row) => [row.join('|'), row]));
        return (
          <View key={ruleId} style={styles.finding}>
            <View style={styles.head}>
              <Text variant="strong" style={styles.grow} testID="why">
                {content(`rule.${ruleId}.why`)}
              </Text>
              <DecisionChip decision={sanction} />
            </View>
            {[...rows.values()].map(([label, value]) => (
              <View key={`${label}|${value}`} style={styles.row} accessible>
                <Text variant="small" color={colors.inkSoft} style={styles.label}>
                  {label}
                </Text>
                <Text variant="small" style={styles.grow}>
                  {value}
                </Text>
              </View>
            ))}
          </View>
        );
      })}
      {sanctions.size > 1 && (
        <View style={styles.head}>
          <Text variant="small" style={styles.grow}>
            {t('result.heaviest')}
          </Text>
          <DecisionChip decision={decision} />
        </View>
      )}

      {notes.length > 0 && (
        <View style={styles.finding}>
          <Text variant="strong">{t('result.noticed')}</Text>
          {notes.map((note) => (
            <Text key={note} variant="small" color={colors.inkSoft}>
              {note}
            </Text>
          ))}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  lie: { gap: 1 },
  finding: { backgroundColor: colors.paperTint, borderRadius: 14, padding: 10, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 120 },
  row: { flexDirection: 'row', gap: 8 },
  label: { width: '42%' },
});

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { seals, type SealId } from '@/content/world';
import {
  runChecks,
  upgradeEffect,
  type Clue,
  type GameCase,
} from '@/engine';
import { formatValue } from '@/i18n/formatValue';
import { useGame, useStore, useTranslator } from '@/state/GameProvider';

import { iconShapes } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { sealShapes } from '../art/sealShapes';
import { Text } from '../Text';
import { colors, TOUCH } from '../theme';

const accents: Readonly<Record<string, string>> = {
  passport: '#5A45E8',
  form: '#1E8FD6',
  prescription: '#14A37F',
  health: '#D96A12',
};

export function DocsPanel({ person }: { readonly person: GameCase }) {
  const { pack } = useStore();
  const translator = useTranslator();
  const { t, content, date } = translator;
  const career = useGame((state) => state.career);
  const [sealShown, setSealShown] = useState(false);

  const checks = runChecks(pack, person.evidence, person.day, upgradeEffect(pack, career, 'scanner'));
  const flagged = (doc: string, field: string) =>
    checks.some(({ finding }) => finding?.clues.some((clue: Clue) => clue.kind === 'field' && clue.doc === doc && clue.field === field));

  const country = String(person.evidence.documents['passport']?.['country'] ?? '');
  const official = seals[country as keyof typeof seals];

  return (
    <View style={styles.panel}>
      <View style={styles.today}>
        <Text variant="strong" testID="today">
          {t('desk.today', { date: date(Number(person.evidence.world['today'])) })}
        </Text>
        {checks.map(({ ruleId, passed }) => (
          <View
            key={ruleId}
            style={[styles.check, { backgroundColor: passed ? colors.goodTint : colors.badTint }]}
            accessible
            accessibilityLabel={`${content(`desk.scan.${ruleId}`)}. ${t(passed ? 'desk.scan.ok' : 'desk.scan.bad')}`}
          >
            <Glyph shape={iconShapes[passed ? 'check' : 'cross']} size={13} color={passed ? colors.good : colors.bad} contrast="#FFFFFF" />
            <Text variant="label" color={passed ? colors.good : colors.bad}>
              {content(`desk.scan.${ruleId}`)}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.documents}>
        {pack.documents
          .filter((doc) => doc.id in person.evidence.documents)
          .map((doc) => (
            <View key={doc.id} style={[styles.document, { borderTopColor: accents[doc.id] ?? colors.violet }]} testID={`doc-${doc.id}`}>
              <Text variant="label" color={accents[doc.id] ?? colors.violet}>
                {content(`doc.${doc.id}`)}
              </Text>
              {doc.fields.map(({ id, format }) => {
                const value = person.evidence.documents[doc.id]?.[id] ?? '';
                const text = formatValue(translator, format, id, value);
                const words = (
                  <View style={styles.words}>
                    <Text variant="label" color={colors.inkSoft}>
                      {content(`doc.${doc.id}.${id}`)}
                    </Text>
                    <Text variant="strong" color={flagged(doc.id, id) ? colors.bad : colors.ink} testID={`field-${doc.id}-${id}`}>
                      {text}
                    </Text>
                  </View>
                );
                if (format !== 'seal') {
                  return (
                    <View key={id} accessible>
                      {words}
                    </View>
                  );
                }
                return (
                  <Pressable
                    key={id}
                    onPress={() => setSealShown((shown) => !shown)}
                    accessibilityRole="button"
                    accessibilityLabel={`${content(`doc.${doc.id}.${id}`)}: ${text}. ${t('desk.seal.show')}`}
                    testID="seal"
                    style={styles.seal}
                  >
                    {words}
                    <Glyph shape={sealShapes[value as SealId]} size={34} color={flagged(doc.id, id) ? colors.bad : colors.violet} contrast="#FFFFFF" />
                  </Pressable>
                );
              })}
              {doc.id === 'passport' && sealShown && (
                <View style={styles.official} accessibilityLiveRegion="polite">
                  <Glyph shape={sealShapes[official]} size={30} color={colors.good} contrast={colors.goodTint} />
                  <Text variant="small" color={colors.good} style={styles.words}>
                    {t('desk.seal.official', { seal: content(`seal.${official}`) })}
                  </Text>
                </View>
              )}
            </View>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 8 },
  today: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  documents: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  document: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: '46%',
    backgroundColor: colors.paperTint,
    borderRadius: 14,
    borderTopWidth: 5,
    padding: 10,
    gap: 6,
  },
  words: { flexShrink: 1, flexGrow: 1 },
  seal: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: TOUCH, borderRadius: 10 },
  official: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.goodTint, borderRadius: 10, padding: 6 },
});

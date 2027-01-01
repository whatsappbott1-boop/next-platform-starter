import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { SealId } from '@/content/world';
import { asksForWorld, findRule, runChecks, type Clue, type GameCase, type UpgradeEffect } from '@/engine';
import { formatValue } from '@/i18n/formatValue';
import { usePack, useTranslator } from '@/state/GameProvider';

import { iconShapes } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { sealShapes } from '../art/sealShapes';
import { Text } from '../Text';
import { colors, TOUCH } from '../theme';

const accents: Readonly<Record<string, string>> = {
  passport: '#5A45E8',
  form: '#1E8FD6',
  companion: '#5A45E8',
  ticket: '#C2447E',
  prescription: '#14A37F',
  health: '#D96A12',
  permit: '#0E8C8C',
};

interface DocsPanelProps {
  readonly person: GameCase;
  /** What the document scanner can check. */
  readonly scanner?: UpgradeEffect;
  /** Evidence to point at when an old case is opened again. */
  readonly proof?: readonly Clue[];
  /** What was said so far, to be compared with the documents. */
  readonly answers?: readonly { readonly id: string; readonly text: string }[];
}

export function DocsPanel({ person, scanner = {}, proof = [], answers = [] }: DocsPanelProps) {
  const pack = usePack();
  const translator = useTranslator();
  const { t, content, date } = translator;
  const [sealShown, setSealShown] = useState<string | null>(null);

  // Dates that a rule of today asks for, so that nobody has to count days.
  const limits = Object.keys(pack.world).filter((key) => key !== 'today' && person.rules.some((id) => asksForWorld(findRule(pack, id).brokenWhen, key)));
  const checks = runChecks(pack, person, scanner);
  const suspicious = [...proof, ...checks.flatMap(({ finding }) => finding?.clues ?? [])];
  const flagged = (doc: string, field: string) => suspicious.some((clue) => clue.kind === 'field' && clue.doc === doc && clue.field === field);

  return (
    <View style={styles.panel}>
      <View style={styles.today}>
        <Text variant="strong" testID="today">
          {t('desk.today', { date: date(Number(person.evidence.world['today'])) })}
        </Text>
        {limits.map((key) => (
          <Text key={key} variant="small" color={colors.inkSoft} testID={`world-${key}`}>
            {content(`world.${key}`)}: {date(Number(person.evidence.world[key]))}
          </Text>
        ))}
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
          .map((doc) => {
            const values = person.evidence.documents[doc.id] ?? {};
            const official = pack.tables['seals']?.[String(values['country'] ?? '')] as SealId | undefined;
            return (
              <View key={doc.id} style={[styles.document, { borderTopColor: accents[doc.id] ?? colors.violet }]} testID={`doc-${doc.id}`}>
                <Text variant="label" color={accents[doc.id] ?? colors.violet}>
                  {content(`doc.${doc.id}`)}
                </Text>
                {doc.fields.map((field) => {
                  const { id, format } = field;
                  const value = values[id];
                  // Not everybody has everything, e.g. somebody to travel with.
                  if (value === undefined) return null;
                  const text = formatValue(translator, field, value);
                  const wrong = flagged(doc.id, id);
                  const words = (
                    <View style={styles.words}>
                      <Text variant="label" color={colors.inkSoft}>
                        {content(`doc.${doc.id}.${id}`)}
                      </Text>
                      <View style={styles.value}>
                        {wrong && <Glyph shape={iconShapes.alert} size={14} color={colors.bad} contrast="#FFFFFF" />}
                        <Text variant="strong" color={wrong ? colors.bad : colors.ink} style={styles.shrink} testID={`field-${doc.id}-${id}`}>
                          {text}
                        </Text>
                      </View>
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
                      onPress={() => setSealShown((shown) => (shown === doc.id ? null : doc.id))}
                      accessibilityRole="button"
                      accessibilityLabel={`${content(`doc.${doc.id}.${id}`)}: ${text}. ${t('desk.seal.show')}`}
                      testID={doc.id === 'passport' ? 'seal' : `seal-${doc.id}`}
                      style={styles.seal}
                    >
                      {words}
                      <Glyph shape={sealShapes[value as SealId]} size={34} color={wrong ? colors.bad : colors.violet} contrast="#FFFFFF" />
                    </Pressable>
                  );
                })}
                {official && sealShown === doc.id && (
                  <View style={styles.official} accessibilityLiveRegion="polite">
                    <Glyph shape={sealShapes[official]} size={30} color={colors.good} contrast={colors.goodTint} />
                    <Text variant="small" color={colors.good} style={styles.words}>
                      {t('desk.seal.official', { seal: content(`seal.${official}`) })}
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
      </View>
      {answers.length > 0 && (
        <View style={styles.said} testID="said">
          <Text variant="label" color={colors.inkSoft}>
            {t('desk.said')}
          </Text>
          {answers.map(({ id, text }) => (
            <View key={id} style={styles.quote}>
              <Glyph shape={iconShapes.talk} size={14} color={colors.violet} contrast="#FFFFFF" />
              <Text variant="small" style={styles.words} testID={`said-${id}`}>
                {text}
              </Text>
            </View>
          ))}
        </View>
      )}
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
  value: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  seal: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: TOUCH, borderRadius: 10 },
  said: { borderRadius: 14, borderWidth: 2, borderColor: colors.line, paddingHorizontal: 10, paddingVertical: 8, gap: 5 },
  quote: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  official: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.goodTint, borderRadius: 10, padding: 6 },
});

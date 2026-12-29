import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ageGroupOf, isPossibleBirthYear } from '@/services/age';
import { useFeedback, useStore, useTranslator } from '@/state/GameProvider';

import { Button } from './Button';
import { Card } from './Card';
import { Screen } from './Screen';
import { Text } from './Text';
import { colors, TOUCH } from './theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'delete'] as const;

/**
 * Asks for the year of birth before anything that has to do with ads. Neutral on purpose: no
 * suggested year, and no word about what the answer changes. Only the age group is kept.
 */
export function AgeGate({ currentYear = new Date().getFullYear() }: { readonly currentYear?: number }) {
  const store = useStore();
  const { t } = useTranslator();
  const feedback = useFeedback();
  const [digits, setDigits] = useState('');
  const complete = digits.length === 4;
  const possible = complete && isPossibleBirthYear(Number(digits), currentYear);

  return (
    <Screen
      testID="age"
      footer={
        <Button
          label={t('common.next')}
          disabled={!possible}
          onPress={() => store.setAgeGroup(ageGroupOf(Number(digits), currentYear))}
          testID="age-next"
        />
      }
    >
      <View style={styles.middle}>
        <Card style={styles.card}>
          <Text variant="title" center accessibilityRole="header">
            {t('age.title')}
          </Text>
          <Text variant="small" center>
            {t('age.text')}
          </Text>
          <View style={styles.year} accessible accessibilityLabel={digits} accessibilityLiveRegion="polite" testID="age-year">
            {Array.from({ length: 4 }, (_, index) => (
              <View key={index} style={styles.digit}>
                <Text variant="title">{digits[index] ?? ''}</Text>
              </View>
            ))}
          </View>
          <Text variant="small" color={colors.bad} center>
            {complete && !possible ? t('age.invalid') : ''}
          </Text>
          <View style={styles.keys}>
            {KEYS.map((key) =>
              key === '' ? (
                <View key="gap" style={styles.key} />
              ) : (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={key === 'delete' ? t('age.delete') : key}
                  testID={`age-${key}`}
                  onPress={() => {
                    feedback('tap');
                    setDigits((typed) => (key === 'delete' ? typed.slice(0, -1) : (typed + key).slice(0, 4)));
                  }}
                  style={({ pressed }) => [styles.key, styles.face, pressed && styles.pressed]}
                >
                  <Text variant={key === 'delete' ? 'strong' : 'title'}>{key === 'delete' ? t('age.delete') : key}</Text>
                </Pressable>
              ),
            )}
          </View>
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { width: '100%', maxWidth: 380, gap: 10 },
  year: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  digit: { width: 48, height: 54, borderRadius: 12, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  key: { width: '30%', minHeight: TOUCH + 4, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  face: { backgroundColor: colors.paperTint },
  pressed: { backgroundColor: colors.line },
});

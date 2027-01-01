import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { canTakeSecondChance, currentCase, reactionTo } from '@/engine';
import { AtShift, useFeedback, useGame, usePack, useStore, useTranslator } from '@/state/GameProvider';
import { Backdrop } from '@/ui/art/Backdrop';
import { Glyph } from '@/ui/art/Glyph';
import { iconShapes } from '@/ui/art/iconShapes';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Explanation } from '@/ui/Explanation';
import { RewardOffer } from '@/ui/RewardOffer';
import { DecisionChip } from '@/ui/RuleRow';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useBack } from '@/ui/useBack';
import { VerdictScene } from '@/ui/VerdictScene';

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0');

export default function ResultScreen() {
  return (
    <AtShift>
      <Result />
    </AtShift>
  );
}

function Result() {
  const store = useStore();
  const pack = usePack();
  const { t, say } = useTranslator();
  const router = useRouter();
  const feedback = useFeedback();
  const shift = useGame((state) => state.shift);
  const finished = useGame((state) => state.finished);
  const [accepted, setAccepted] = useState(false);
  useBack(() => router.dismissTo('/'));

  const verdict = shift?.phase === 'verdict' ? shift.verdicts.at(-1) : undefined;
  const correct = verdict?.correct;
  useEffect(() => {
    if (correct !== undefined) feedback(correct ? 'correct' : 'wrong');
  }, [feedback, correct]);

  if (!shift || !verdict) {
    return (
      <>
        <Backdrop />
        <Redirect href={shift ? '/desk' : finished === 'daily' ? '/daily' : finished === 'career' ? '/summary' : '/'} />
      </>
    );
  }

  const person = currentCase(shift);
  // The explanation would give the answer away, so the offer comes first.
  const offering = !accepted && canTakeSecondChance(pack, shift);
  const daily = shift.mode === 'daily';
  const reaction = offering ? null : reactionTo(pack, shift);
  const streakBefore = shift.verdicts.at(-2)?.streak ?? shift.startStreak;
  const last = (!daily && shift.reputation <= 0) || shift.index + 1 >= shift.cases.length;

  return (
    <Screen
      testID="result"
      footer={
        offering ? (
          <Button tone="secondary" label={t('offer.second.skip')} onPress={() => setAccepted(true)} testID="accept" />
        ) : (
          <Button label={t(last ? 'result.finish' : 'result.next')} onPress={() => void store.next()} testID="next" />
        )
      }
    >
      <View style={[styles.verdict, { backgroundColor: correct ? colors.goodTint : colors.badTint }]}>
        <Glyph shape={iconShapes[correct ? 'check' : 'cross']} size={26} color={correct ? colors.good : colors.bad} contrast="#FFFFFF" />
        <Text variant="title" color={correct ? colors.good : colors.bad} accessibilityRole="header" testID="verdict" style={styles.grow}>
          {t(correct ? 'result.correct' : 'result.wrong')}
        </Text>
        {verdict.streak >= pack.economy.streak.from && (
          <View style={styles.streak}>
            <Glyph shape={iconShapes.star} size={15} color={colors.ink} contrast={colors.sun} />
            <Text variant="label" testID="streak">
              {t('result.streak.count', { n: verdict.streak })}
            </Text>
          </View>
        )}
      </View>
      <VerdictScene person={person} decision={verdict.decision} reaction={reaction && { kind: reaction.kind, words: say(reaction.line) }} />

      {offering ? (
        <RewardOffer title={t('offer.second.title')} text={t('offer.second.text')} onWatch={store.watchForSecondChance} testID="watch-second" />
      ) : (
        <>
          <Card>
            {verdict.mistake && <Text variant="strong">{t(`result.mistake.${verdict.mistake}`)}</Text>}
            {!verdict.correct && streakBefore >= pack.economy.streak.from && (
              <Text variant="small" color={colors.inkSoft} testID="streak-lost">
                {t('result.streak.lost', { n: streakBefore })}
              </Text>
            )}
            <View style={styles.row}>
              <Text variant="small" color={colors.inkSoft} style={styles.grow}>
                {t('result.chosen')}
              </Text>
              <DecisionChip decision={verdict.decision} />
            </View>
            {!verdict.correct && (
              <View style={styles.row}>
                <Text variant="small" color={colors.inkSoft} style={styles.grow}>
                  {t('result.expected')}
                </Text>
                <DecisionChip decision={verdict.correctDecision} />
              </View>
            )}
            <View style={styles.row}>
              <View style={styles.gain} accessible accessibilityLabel={t('status.money', { n: signed(verdict.money + verdict.speedBonus + verdict.streakBonus) })}>
                <Glyph shape={iconShapes.coin} size={18} color="#E0A21B" contrast="#FFE9AE" />
                <Text variant="strong" color={verdict.money < 0 ? colors.bad : colors.good}>
                  {signed(verdict.money)}
                </Text>
                {verdict.speedBonus > 0 && (
                  <Text variant="small" color={colors.good}>
                    {`${signed(verdict.speedBonus)} ${t('result.speed')}`}
                  </Text>
                )}
                {verdict.streakBonus > 0 && (
                  <Text variant="small" color={colors.good} testID="streak-bonus">
                    {`${signed(verdict.streakBonus)} ${t('result.streak')}`}
                  </Text>
                )}
              </View>
              {!daily && (
                <View style={styles.gain} accessible accessibilityLabel={`${t('status.reputation')}: ${signed(verdict.reputation)}`}>
                  <Glyph shape={iconShapes.shield} size={18} color={verdict.reputation < 0 ? '#D93562' : '#1FAF82'} contrast="#FFFFFF" />
                  <Text variant="strong" color={verdict.reputation < 0 ? colors.bad : colors.good}>
                    {signed(verdict.reputation)}
                  </Text>
                </View>
              )}
            </View>
          </Card>
          <Explanation person={person} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  verdict: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.sun, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  grow: { flex: 1 },
  gain: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 2, flexShrink: 1 },
});

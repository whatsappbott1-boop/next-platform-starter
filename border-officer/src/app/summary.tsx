import { Redirect, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { rankFor } from '@/content/ranks';
import { canDoubleEarnings, lastDay } from '@/engine';
import { useFeedback, useGame, useStore, useTranslator } from '@/state/GameProvider';
import { Glyph } from '@/ui/art/Glyph';
import { iconShapes, type IconName } from '@/ui/art/iconShapes';
import { Button, ButtonRow } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Columns } from '@/ui/Columns';
import { Mistakes } from '@/ui/Mistakes';
import { RewardOffer } from '@/ui/RewardOffer';
import { Screen } from '@/ui/Screen';
import { Money } from '@/ui/Status';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { useBack } from '@/ui/useBack';

export default function SummaryScreen() {
  const store = useStore();
  const { pack } = store;
  const { t, number, duration } = useTranslator();
  const router = useRouter();
  const career = useGame((state) => state.career);
  const home = () => router.dismissTo('/');
  useBack(home);
  const feedback = useFeedback();

  const summary = career.lastSummary;
  const failed = summary?.failed;
  useEffect(() => {
    if (failed !== undefined) feedback(failed ? 'wrong' : 'finish');
    // Once per visit, not again when a sound setting changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed]);
  if (!summary) return <Redirect href="/" />;

  const { trust } = pack.economy;
  const perfect = summary.correct === summary.total;
  const graduated = !summary.failed && summary.day === lastDay(pack);
  const { percent, rank } = rankFor(career.totals.correct, career.totals.judged);
  const pay = summary.doubled ? summary.earnings * 2 : summary.earnings;

  const rows: readonly (readonly [icon: IconName, label: string, value: string, id: string])[] = [
    ['check', t('summary.correct'), `${summary.correct} / ${summary.total}`, 'summary-correct'],
    ['coin', t('summary.earnings'), number(pay), 'summary-pay'],
    ...(summary.speedBonus > 0
      ? [['up', t('summary.speed'), number(summary.speedBonus), 'summary-speed'] as const]
      : []),
    ...(summary.trustBonus > 0
      ? [['shield', t('summary.trust'), number(summary.trustBonus), 'summary-trust'] as const]
      : []),
    ['shield', t('summary.reputation'), `${summary.reputationBefore} → ${summary.reputationAfter}`, 'summary-reputation'],
    ['clock', t('summary.time'), duration(summary.elapsedMs), 'summary-time'],
  ];

  return (
    <Screen
      testID="summary"
      footer={
        <>
          <Button
            icon={summary.failed ? 'retry' : 'plane'}
            label={summary.failed ? t('summary.retry') : t('summary.next', { day: career.day })}
            onPress={() => router.replace('/briefing')}
            testID="continue"
          />
          <ButtonRow>
            <Button small tone="secondary" icon="up" label={t('menu.upgrades')} onPress={() => router.push('/upgrades')} style={styles.half} testID="summary-upgrades" />
            <Button small tone="secondary" label={t('desk.pause.quit')} onPress={home} style={styles.half} testID="summary-menu" />
          </ButtonRow>
        </>
      }
    >
      <View style={styles.head}>
        <Text variant="label" color={colors.violetDark}>
          {t('briefing.day', { day: summary.day })}
        </Text>
        <Text variant="title" center accessibilityRole="header" testID="summary-title" color={summary.failed ? colors.bad : colors.ink}>
          {t(summary.failed ? 'summary.failed' : perfect ? 'summary.perfect' : 'summary.done')}
        </Text>
        {summary.failed && <Text center>{t('summary.failed.text')}</Text>}
      </View>

      {graduated && (
        <Card style={styles.career}>
          <Text variant="title" color="#FFFFFF" center testID="career-done">
            {t('summary.career')}
          </Text>
          <Text color="#FFFFFF" center>
            {t('summary.career.text', { n: percent, rank: t(`rank.${rank}`) })}
          </Text>
        </Card>
      )}

      <Columns
        left={
          <>
            <Card>
              {rows.map(([icon, label, value, id]) => (
                <View key={id} style={styles.line} accessible>
                  <Glyph shape={iconShapes[icon]} size={18} color={colors.violet} contrast="#FFFFFF" />
                  <Text style={styles.grow}>{label}</Text>
                  <Text variant="heading" testID={id}>
                    {value}
                  </Text>
                </View>
              ))}
              {!summary.failed && summary.trustBonus === 0 && (
                <Text variant="small" color={colors.inkSoft}>
                  {t('summary.trust.missed', { n: trust.from, percent: Math.round(trust.rate * 100) })}
                </Text>
              )}
            </Card>

            {canDoubleEarnings(pack, summary) && (
              <RewardOffer
                title={t('offer.double.title')}
                text={t('offer.double.text', { n: number(summary.earnings) })}
                onWatch={store.watchForDoublePay}
                testID="watch-double"
              />
            )}
            {summary.doubled && (
              <Text variant="strong" color={colors.good} center accessibilityLiveRegion="polite" testID="doubled">
                {t('offer.double.done')}
              </Text>
            )}
            <View style={styles.wallet}>
              <Money amount={career.money} />
            </View>
          </>
        }
        right={summary.mistakes.length > 0 && <Mistakes mistakes={summary.mistakes} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 4, paddingTop: 8 },
  career: { backgroundColor: colors.violet },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 },
  grow: { flex: 1 },
  half: { flexGrow: 1 },
  wallet: { alignItems: 'center' },
});

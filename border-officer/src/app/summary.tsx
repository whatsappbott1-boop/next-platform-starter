import { Redirect, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { HOME, airports } from '@/content/airports';
import { rankFor } from '@/content/ranks';
import { endingOf } from '@/content/stories';
import { canDoubleEarnings, difficultyOf, lastDay } from '@/engine';
import { createTranslator } from '@/i18n';
import { useFeedback, useGame, usePack, useStore, useTranslator } from '@/state/GameProvider';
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
import { WhatsNew } from '@/ui/WhatsNew';

export default function SummaryScreen() {
  const store = useStore();
  const pack = usePack();
  const { t, content, number, duration, language } = useTranslator();
  const router = useRouter();
  const career = useGame((state) => state.career);
  const easiest = useGame((state) => difficultyOf(pack, state.settings.difficulty).penalty <= Math.min(...pack.difficulties.map(({ penalty }) => penalty)));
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
  const ending = !summary.failed && summary.day === pack.finale?.day ? endingOf(career) : null;
  const nextAirport = graduated && pack.id === HOME ? airports.find(({ id }) => id !== HOME) : undefined;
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
    ...(summary.streakBonus > 0
      ? [['star', t('result.streak'), number(summary.streakBonus), 'summary-streak'] as const]
      : []),
    ...(summary.pressing !== 0 ? [['talk', t('summary.pressing'), number(summary.pressing), 'summary-pressing'] as const] : []),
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
        {summary.failed && !easiest && (
          <Text variant="small" center testID="easier">
            {t('summary.easier')}
          </Text>
        )}
      </View>

      {graduated && (
        <Card style={styles.career}>
          <Text variant="title" color="#FFFFFF" center testID="career-done">
            {t('summary.career')}
          </Text>
          <Text color="#FFFFFF" center>
            {t('summary.career.text', { n: percent, rank: t(`rank.${rank}`) })}
          </Text>
          {nextAirport && (
            <>
              <Text variant="strong" color="#FFFFFF" center testID="airport-open">
                {t('summary.airport', { name: createTranslator(language, nextAirport.id).t('app.airport') })}
              </Text>
              <Button small tone="reward" icon="globe" label={t('summary.airport.go')} onPress={() => router.push('/airports')} testID="see-airports" />
            </>
          )}
        </Card>
      )}

      {ending && (
        <Card style={styles.career}>
          <Text variant="title" color="#FFFFFF" center testID={`ending-${ending}`}>
            {content(`ending.${ending}.title`)}
          </Text>
          <Text color="#FFFFFF" center>
            {content(`ending.${ending}.text`)}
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
            <WhatsNew mode="career" />
            <View style={styles.wallet}>
              <Money amount={career.money} />
            </View>
          </>
        }
        right={
          summary.mistakes.length > 0 && (
            <Mistakes
              mistakes={summary.mistakes}
              onOpen={summary.recipe ? (index) => router.push({ pathname: '/replay/[index]', params: { index } }) : undefined}
            />
          )
        }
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

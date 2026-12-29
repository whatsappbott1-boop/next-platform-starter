import { useRouter } from 'expo-router';
import { Share, StyleSheet } from 'react-native';

import { airportOf, HOME } from '@/content/airports';
import { dayNumber } from '@/services/calendar';
import { AtAirport, useFeedback, useGame, useStore, useTranslator } from '@/state/GameProvider';
import { dailyStatus, isDailyOpen, unfinished } from '@/state/gameStore';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Columns } from '@/ui/Columns';
import { Marks } from '@/ui/Marks';
import { Mistakes } from '@/ui/Mistakes';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';
import { useBack } from '@/ui/useBack';
import { WhatsNew } from '@/ui/WhatsNew';

export default function DailyScreen() {
  return (
    <AtAirport id={HOME}>
      <Daily />
    </AtAirport>
  );
}

function Daily() {
  const store = useStore();
  const { t, date } = useTranslator();
  const router = useRouter();
  const feedback = useFeedback();
  const open = useGame(isDailyOpen);
  const status = useGame(dailyStatus);
  const today = useGame((state) => state.today.date);
  const result = useGame((state) => state.profile.daily);
  const waiting = useGame((state) => unfinished(state, 'career') !== null);
  const home = () => router.dismissTo('/');
  useBack(home);

  const { daily } = airportOf(HOME);
  const summary = status === 'done' ? result?.summary : undefined;

  const share = () => {
    if (!summary) return;
    const marks = summary.marks.map((good) => (good ? '✅' : '❌')).join('');
    const message = t('daily.share.text', { date: date(dayNumber(today)), marks, n: summary.correct, total: summary.total });
    // Closing the share sheet is not an error, and not every browser has one.
    void Share.share({ message }).catch(() => {});
  };

  return (
    <Screen
      testID="daily"
      header={<TopBar title={t('daily.title')} onBack={home} />}
      footer={
        summary ? (
          <Button icon="share" label={t('daily.share')} onPress={share} testID="share" />
        ) : (
          <Button
            icon="calendar"
            label={t(status === 'running' ? 'daily.resume' : 'daily.start')}
            disabled={!open}
            note={open ? undefined : t('daily.locked', { n: daily.day })}
            onPress={() => {
              feedback('chime');
              store.beginDaily();
              router.replace('/desk');
            }}
            testID="start-daily"
          />
        )
      }
    >
      <Columns
        left={
          <>
            <Card style={styles.card}>
              <Text variant="label" color={colors.violet} center>
                {date(dayNumber(today))}
              </Text>
              {summary ? (
                <>
                  <Text variant="title" center testID="daily-result">
                    {t('daily.result', { n: summary.correct, total: summary.total })}
                  </Text>
                  {summary.correct === summary.total && (
                    <Text variant="heading" color={colors.good} center>
                      {t('daily.perfect')}
                    </Text>
                  )}
                  <Marks marks={summary.marks} />
                  <Text variant="small" center>
                    {t('daily.tomorrow')}
                  </Text>
                </>
              ) : (
                <>
                  <Text center>{t('daily.text')}</Text>
                  <Text variant="small" center>
                    {t('daily.safe', { n: daily.pay })}
                  </Text>
                </>
              )}
              {waiting && (
                <Text variant="small" color={colors.violet} center>
                  {t('daily.parked')}
                </Text>
              )}
            </Card>
            {summary && <WhatsNew mode="daily" />}
          </>
        }
        right={
          summary &&
          summary.mistakes.length > 0 && (
            <Mistakes
              mistakes={summary.mistakes}
              onOpen={summary.recipe ? (index) => router.push({ pathname: '/replay/[index]', params: { index, from: 'daily' } }) : undefined}
            />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ card: { gap: 12, paddingVertical: 20 } });

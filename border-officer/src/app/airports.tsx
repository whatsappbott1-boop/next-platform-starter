import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { airportOf, airports, HOME } from '@/content/airports';
import { lastDay } from '@/engine';
import { AtAirport, useFeedback, useGame, useStore, useTranslator } from '@/state/GameProvider';
import { careerAt, isAirportOpen, unfinished } from '@/state/gameStore';
import { AirportWindow } from '@/ui/art/Office';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Money, Reputation } from '@/ui/Status';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';

export default function AirportsScreen() {
  const { t } = useTranslator();
  const router = useRouter();
  const busy = useGame((state) => unfinished(state, 'career') !== null);
  return (
    <Screen testID="airports" header={<TopBar title={t('airports.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
      <Text variant="small" center>
        {t(busy ? 'airports.busy' : 'airports.note')}
      </Text>
      {airports.map(({ id }) => (
        <AtAirport key={id} id={id}>
          <Airport id={id} busy={busy} />
        </AtAirport>
      ))}
    </Screen>
  );
}

function Airport({ id, busy }: { readonly id: string; readonly busy: boolean }) {
  const store = useStore();
  const { t, content } = useTranslator();
  const router = useRouter();
  const feedback = useFeedback();
  const here = useGame((state) => state.airport === id);
  const open = useGame((state) => isAirportOpen(state, id));
  const career = useGame((state) => careerAt(state, id));
  const { economy } = airportOf(id);
  return (
    <Card style={[styles.card, here && styles.here]}>
      <View style={styles.head}>
        <AirportWindow airport={id} size={72} />
        <View style={styles.grow}>
          <Text variant="heading" accessibilityRole="header">
            {t('app.airport')}
          </Text>
          <Text variant="small" color={colors.inkSoft}>
            {content('app.airport.about')}
          </Text>
        </View>
      </View>
      {career && (
        <View style={styles.status}>
          <Text variant="strong">{t('airports.day', { n: career.day })}</Text>
          <Money amount={career.money} />
          <Reputation value={career.reputation} max={economy.maxReputation} compact />
        </View>
      )}
      {here ? (
        <Text variant="strong" color={colors.good} testID={`here-${id}`}>
          {t('airports.here')}
        </Text>
      ) : (
        <Button
          small
          icon={open ? 'plane' : 'lock'}
          tone={open ? 'primary' : 'secondary'}
          label={t('airports.go')}
          note={open ? undefined : t('airports.locked', { n: lastDay(airportOf(HOME)) })}
          disabled={!open || busy}
          onPress={() => {
            feedback('chime');
            store.travel(id);
            router.dismissTo('/');
          }}
          testID={`travel-${id}`}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  here: { borderWidth: 3, borderColor: colors.sun },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, gap: 2 },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});

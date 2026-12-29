import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { HOME } from '@/content/airports';
import { casesOf, eventOf, solve } from '@/engine';
import { AtAirport, useGame, usePack, useTranslator } from '@/state/GameProvider';
import { Card } from '@/ui/Card';
import { Columns } from '@/ui/Columns';
import { BagPanel } from '@/ui/desk/BagPanel';
import { DocsPanel } from '@/ui/desk/DocsPanel';
import { EventNote } from '@/ui/desk/Notices';
import { TalkPanel } from '@/ui/desk/TalkPanel';
import { TravelerStage } from '@/ui/desk/TravelerStage';
import { Explanation } from '@/ui/Explanation';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';

export default function ReplayScreen() {
  const { index, from } = useLocalSearchParams<{ index: string; from?: string }>();
  const airport = useGame((state) => state.airport);
  const daily = from === 'daily';
  return (
    <AtAirport id={daily ? HOME : airport}>
      <Replay index={Number(index)} daily={daily} />
    </AtAirport>
  );
}

/** Somebody from the last shift again, with everything on the table and the evidence marked. */
function Replay({ index, daily }: { readonly index: number; readonly daily: boolean }) {
  const pack = usePack();
  const { t } = useTranslator();
  const router = useRouter();
  const recipe = useGame((state) => (daily ? state.profile.daily?.summary : state.career.lastSummary)?.recipe ?? null);
  // The people are not saved. They are made again from their seed.
  const person = useMemo(() => (recipe ? casesOf(pack, recipe)[index] : undefined), [index, pack, recipe]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!person) return <Redirect href="/" />;

  const proof = solve(pack, person.evidence, person.rules).findings.flatMap(({ clues }) => clues);
  const everything = new Set(person.evidence.items.map(({ itemId }) => itemId));
  return (
    <Screen testID="replay" header={<TopBar title={t('replay.title')} onBack={back} />}>
      <View>
        <Text variant="title" testID="replay-name">
          {person.name}
        </Text>
        <Text variant="small" color={colors.inkSoft}>
          {t('replay.note')}
        </Text>
      </View>
      <Columns
        left={
          <>
            <TravelerStage person={person} line={person.greeting} size={120} />
            <Card style={styles.card}>
              <EventNote person={person} />
              <DocsPanel person={person} proof={proof} />
              {eventOf(pack, person)?.hides.bag !== true && <BagPanel items={person.evidence.items} identified={everything} proof={proof} />}
              <Text variant="heading" accessibilityRole="header">
                {t('replay.answers')}
              </Text>
              <TalkPanel person={person} asked={new Set(Object.keys(person.answers))} proof={proof} />
            </Card>
          </>
        }
        right={<Explanation person={person} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ card: { gap: 14 } });

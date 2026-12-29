import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { airports } from '@/content/airports';
import { ambitions } from '@/content/ambitions';
import { isLesson } from '@/content/stories';
import { achieved, countersOf, goalProgress, type StoryDef } from '@/engine';
import { AtAirport, useGame, usePack, useTranslator } from '@/state/GameProvider';
import { isAirportOpen } from '@/state/gameStore';
import { Glyph } from '@/ui/art/Glyph';
import { iconShapes } from '@/ui/art/iconShapes';
import { itemShapes } from '@/ui/art/itemShapes';
import { OfficePiece } from '@/ui/art/Office';
import { Traveler } from '@/ui/art/Traveler';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Tabs } from '@/ui/Tabs';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TopBar } from '@/ui/TopBar';
import { useWide } from '@/ui/useWide';

const parts = ['people', 'items', 'awards'] as const;
type Part = (typeof parts)[number];

export default function AlbumScreen() {
  const { t } = useTranslator();
  const router = useRouter();
  const asked = useLocalSearchParams<{ part?: string }>().part;
  const [part, setPart] = useState<Part>(parts.find((entry) => entry === asked) ?? 'people');
  const open = useGame((state) => airports.filter(({ id }) => isAirportOpen(state, id)).length);
  return (
    <Screen testID="album" header={<TopBar title={t('album.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
      <Tabs tabs={parts.map((id) => ({ id, label: t(`album.${id}`) }))} active={part} onSelect={setPart} />
      {part === 'awards' ? (
        <Awards />
      ) : (
        airports.slice(0, open).map(({ id }, index) => (
          <AtAirport key={id} id={id}>
            {open > 1 && <AirportName />}
            {part === 'people' ? <People first={index === 0} /> : <Things first={index === 0} />}
          </AtAirport>
        ))
      )}
    </Screen>
  );
}

function AirportName() {
  const { t } = useTranslator();
  return (
    <Text variant="heading" center accessibilityRole="header">
      {t('app.airport')}
    </Text>
  );
}

interface PageProps {
  readonly title: string;
  readonly entries: readonly { readonly id: string; readonly name: string; readonly known: boolean; readonly picture: ReactNode }[];
  readonly testID: string;
}

/** A page of the album. What has not been met yet keeps its secret. */
function Page({ title, entries, testID }: PageProps) {
  const { t } = useTranslator();
  const wide = useWide();
  const narrow = useWindowDimensions().width < 400;
  return (
    <Card>
      <View style={styles.head}>
        <Text variant="heading" accessibilityRole="header" style={styles.grow}>
          {title}
        </Text>
        <Text variant="strong" color={colors.violet} testID={testID}>
          {t('album.count', { n: entries.filter(({ known }) => known).length, total: entries.length })}
        </Text>
      </View>
      <View style={styles.grid}>
        {entries.map(({ id, name, known, picture }) => (
          <View key={id} style={[styles.cell, wide ? styles.small : narrow && styles.large]} accessible accessibilityLabel={known ? name : t('album.unknown')}>
            <View style={[styles.picture, !known && styles.unknown]}>
              {known ? picture : <Glyph shape={iconShapes.lock} size={20} color={colors.line} contrast={colors.paperTint} />}
            </View>
            <Text variant="label" center color={known ? colors.ink : colors.inkSoft}>
              {known ? name : '?'}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Things and types that also exist at an airport further up in the album are shown there. */
function useOwn<T extends { readonly id: string }>(read: (pack: ReturnType<typeof usePack>) => readonly T[]): readonly T[] {
  const pack = usePack();
  const earlier = airports.slice(0, airports.indexOf(pack)).flatMap((entry) => read(entry).map(({ id }) => id));
  return read(pack).filter(({ id }) => !earlier.includes(id));
}

function People({ first }: { readonly first: boolean }) {
  const { t, content } = useTranslator();
  const pack = usePack();
  const album = useGame((state) => state.profile.album);
  const types = useOwn((entry) => entry.archetypes);
  const friends = pack.stories.filter(({ id, sequel }) => !sequel && !isLesson(id));
  const portrait = (look: StoryDef['look'], index: number) => <Traveler seed={0x21a4f + index * 0x11235} look={look} mood={0} size={72} />;
  return (
    <>
      <Page
        title={t('album.friends')}
        testID={first ? 'count-friends' : 'count-friends-2'}
        entries={friends.map(({ id, name, look }, index) => ({ id, name, known: album.stories.includes(id), picture: portrait(look, index) }))}
      />
      <Page
        title={t('album.types')}
        testID={first ? 'count-types' : 'count-types-2'}
        entries={types.map(({ id, look }, index) => ({
          id,
          name: content(`type.${id}`),
          known: album.archetypes.includes(id),
          picture: portrait(look, index + 5),
        }))}
      />
    </>
  );
}

function Things({ first }: { readonly first: boolean }) {
  const { t, content } = useTranslator();
  const seen = useGame((state) => state.profile.album.items);
  const items = useOwn((entry) => entry.items);
  return (
    <Page
      title={t('album.items')}
      testID={first ? 'count-items' : 'count-items-2'}
      entries={items.map(({ id }) => ({
        id,
        name: content(`item.${id}.name`),
        known: seen.includes(id),
        picture: <Glyph shape={itemShapes[id] ?? { body: [] }} size={44} color={colors.violet} contrast={colors.paperTint} />,
      }))}
    />
  );
}

function Awards() {
  const { t, content, number } = useTranslator();
  const profile = useGame((state) => state.profile);
  const career = useGame((state) => state.career);
  const careers = useGame((state) => state.careers);
  const counters = countersOf(profile, [career, ...Object.values(careers)]);
  const earned = achieved(ambitions, counters);
  const progress = goalProgress(profile, ambitions);
  const trophy = ambitions.trophies.find((id) => !profile.trophies.includes(id));
  const firstGoalDay = Math.min(...ambitions.goals.map(({ fromDay }) => fromDay));
  return (
    <>
      <Card style={styles.goal}>
        <Text variant="label" color={colors.violet}>
          {t('album.goal')}
        </Text>
        {progress ? (
          <>
            <View style={styles.head}>
              <View style={styles.grow}>
                <Text variant="heading" testID="goal">
                  {content(`goal.${progress.goal.id}`, { n: progress.goal.target })}
                </Text>
                <Text variant="small" color={progress.done ? colors.good : colors.inkSoft}>
                  {progress.done ? t('album.goal.done') : t('album.count', { n: progress.value, total: progress.goal.target })}
                </Text>
              </View>
              {!progress.done && trophy && <OfficePiece id={trophy} size={52} />}
            </View>
            <Bar share={progress.done ? 1 : progress.value / progress.goal.target} />
            <Text variant="small" color={colors.inkSoft}>
              {t('album.goal.note')}
            </Text>
          </>
        ) : (
          <Text>{t('album.goal.none', { n: firstGoalDay })}</Text>
        )}
      </Card>
      <Card style={styles.list}>
        <View style={styles.head}>
          <Text variant="heading" accessibilityRole="header" style={styles.grow}>
            {t('album.achievements')}
          </Text>
          <Text variant="strong" color={colors.violet} testID="count-achievements">
            {t('album.count', { n: earned.length, total: ambitions.achievements.length })}
          </Text>
        </View>
        {ambitions.achievements.map(({ id, counter, target }) => {
          const done = earned.includes(id);
          const value = Math.min(target, counters[counter] ?? 0);
          return (
            <View key={id} style={styles.head} accessible testID={`achievement-${id}`}>
              <View style={[styles.badge, done && styles.earned]}>
                <Glyph shape={iconShapes[done ? 'star' : 'lock']} size={20} color={done ? colors.ink : colors.inkSoft} contrast={done ? colors.sun : colors.paperTint} />
              </View>
              <View style={styles.grow}>
                <Text variant="strong">{content(`achievement.${id}.name`)}</Text>
                <Text variant="small" color={colors.inkSoft}>
                  {content(`achievement.${id}.text`)}
                </Text>
              </View>
              <Text variant="small" color={done ? colors.good : colors.inkSoft}>
                {done ? t('album.earned') : t('album.count', { n: number(value), total: number(target) })}
              </Text>
            </View>
          );
        })}
      </Card>
    </>
  );
}

function Bar({ share }: { readonly share: number }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.round(share * 100)}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  cell: { width: '25%', alignItems: 'center', gap: 4, paddingHorizontal: 3 },
  large: { width: '33.33%' },
  small: { width: '12.5%' },
  picture: { width: 76, height: 76, borderRadius: 18, backgroundColor: colors.paperTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  unknown: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.line },
  goal: { borderWidth: 3, borderColor: colors.sun },
  list: { gap: 14 },
  badge: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.paperTint, alignItems: 'center', justifyContent: 'center' },
  earned: { backgroundColor: colors.sun },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: '#1FAF82' },
});

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useGame, usePack, useTranslator } from '@/state/GameProvider';

import { Office } from './art/Office';
import { colors } from './theme';
import { useSouvenirs } from './useSouvenirs';

/** The office with everything the player has put into it. Fills the width it is given. */
export function MyOffice() {
  const { t } = useTranslator();
  const pack = usePack();
  const { decorations, wall, floor } = useGame((state) => state.career);
  const trophies = useGame((state) => state.profile.trophies);
  const color = (id: string) => pack.paints.find((paint) => paint.id === id)?.color ?? colors.paperTint;
  const souvenirs = useSouvenirs();
  const [width, setWidth] = useState(0);
  const owned = [...decorations, ...trophies, ...souvenirs.flatMap(({ id, earned }) => (earned ? [id] : []))];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('office.a11y', { n: owned.length })}
      onLayout={({ nativeEvent }) => setWidth(Math.floor(nativeEvent.layout.width))}
      style={styles.frame}
      testID="office"
    >
      {width > 0 && <Office owned={owned} width={width} airport={pack.id} wall={color(wall)} floor={color(floor)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: 'stretch', aspectRatio: 1.8, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.paperTint },
});

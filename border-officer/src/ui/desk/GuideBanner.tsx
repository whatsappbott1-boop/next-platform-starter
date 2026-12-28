import { StyleSheet, View } from 'react-native';

import { useStore, useTranslator } from '@/state/GameProvider';

import { iconShapes } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { IconButton } from '../Button';
import { Text } from '../Text';
import { colors } from '../theme';

export function GuideBanner({ stepId }: { readonly stepId: string }) {
  const store = useStore();
  const { t, content } = useTranslator();
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite" testID={`guide-${stepId}`}>
      <Glyph shape={iconShapes.bulb} size={22} color={colors.sun} contrast={colors.ink} />
      <Text variant="strong" color="#FFFFFF" style={styles.text}>
        {content(`guide.${stepId}`)}
      </Text>
      <IconButton icon="cross" label={t('desk.guide.skip')} onPress={store.skipGuide} color="#FFFFFF" face={colors.ink} testID="guide-skip" />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.ink, borderRadius: 16, paddingLeft: 12, marginHorizontal: 8, marginBottom: 6 },
  text: { flex: 1, paddingVertical: 6 },
});

import { StyleSheet, View } from 'react-native';

import { useTranslator } from '@/state/GameProvider';

import { IconButton } from './Button';
import { Text } from './Text';

export function TopBar({ title, onBack }: { readonly title: string; readonly onBack: () => void }) {
  const { t } = useTranslator();
  return (
    <View style={styles.bar}>
      <IconButton icon="back" label={t('common.back')} onPress={onBack} testID="back" />
      <Text variant="title" style={styles.title} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  title: { flex: 1 },
});

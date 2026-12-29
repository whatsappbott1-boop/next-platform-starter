import { Pressable, StyleSheet, View } from 'react-native';

import { useFeedback, useTranslator } from '@/state/GameProvider';

import { iconShapes } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { Text } from '../Text';
import { colors, TOUCH } from '../theme';
import type { DeskTab } from './guideTarget';
import { Highlight } from './Highlight';

const tabs: readonly DeskTab[] = ['docs', 'bag', 'talk', 'rules'];

export function TabBar({ active, onSelect }: { readonly active: DeskTab; readonly onSelect: (tab: DeskTab) => void }) {
  const { t } = useTranslator();
  const feedback = useFeedback();
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const selected = tab === active;
        return (
          <Highlight key={tab} id={`tab:${tab}`} style={styles.slot}>
            <Pressable
              accessibilityRole="tab"
              accessibilityLabel={t(`desk.tab.${tab}`)}
              accessibilityState={{ selected }}
              aria-selected={selected}
              testID={`tab-${tab}`}
              onPress={() => {
                feedback('paper');
                onSelect(tab);
              }}
              style={[styles.tab, selected && styles.selected]}
            >
              <Glyph
                shape={iconShapes[tab]}
                size={20}
                color={selected ? colors.violet : colors.inkSoft}
                contrast={selected ? colors.paper : '#E3DDFB'}
              />
              <Text variant="label" color={selected ? colors.violet : colors.inkSoft} numberOfLines={1}>
                {t(`desk.tab.${tab}`)}
              </Text>
            </Pressable>
          </Highlight>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 4, paddingHorizontal: 8 },
  slot: { flex: 1 },
  tab: {
    minHeight: TOUCH + 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: '#E3DDFB',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  selected: { backgroundColor: colors.paper },
});

import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { findItem, type CaseItem, type Clue } from '@/engine';
import { useFeedback, usePack, useTranslator } from '@/state/GameProvider';

import { iconShapes } from '../art/iconShapes';
import { Glyph } from '../art/Glyph';
import { itemShapes } from '../art/itemShapes';
import { box, type Shape } from '../art/shapes';
import { XrayItem } from '../art/XrayItem';
import { Text } from '../Text';
import { colors, materialColors, tagColors, TOUCH } from '../theme';
import { Highlight } from './Highlight';

const UNKNOWN = '#93A4D6';
const swatch: Shape = { body: [box(4, 4, 40, 40, 8)] };

interface BagPanelProps {
  readonly items: readonly CaseItem[];
  readonly identified: ReadonlySet<string>;
  readonly onIdentify?: (itemId: string) => void;
  /** What the X-ray can do beyond showing shapes. */
  readonly flags?: readonly string[];
  /** The dog, if there is one. */
  readonly dog?: { readonly left: number; readonly found: readonly string[] | null; readonly onSniff: () => void } | null;
  /** Evidence to point at when an old case is opened again. */
  readonly proof?: readonly Clue[];
}

/** The X-ray. Shapes are anonymous until they are tapped, unless the machine has been upgraded. */
export function BagPanel({ items, identified, onIdentify, flags = [], dog = null, proof = [] }: BagPanelProps) {
  const pack = usePack();
  const { t, content, number } = useTranslator();
  const feedback = useFeedback();
  const [selected, setSelected] = useState<string | null>(null);
  // Long Turkish and German names need wide cells on small phones.
  const cell = useWindowDimensions().width < 400 ? styles.wideCell : styles.cell;

  const isProof = (itemId: string) => proof.some((clue) => clue.kind === 'item' && clue.itemId === itemId);

  const renderItem = (entry: CaseItem) => {
    const { itemId, qty } = entry;
    const item = findItem(pack, itemId);
    const known = identified.has(itemId);
    const named = known || flags.includes('names');
    const shape = itemShapes[itemId] ?? { body: [] };
    const sorted = known || flags.includes('color');
    const color = sorted ? (materialColors[item.material] ?? UNKNOWN) : UNKNOWN;
    const copies = Math.min(qty, 6);
    const spread = copies > 1 ? Math.min(7, 24 / (copies - 1)) : 0;
    const name = content(`item.${itemId}.name`);
    const quantity = qty > 1 ? ` ×${qty}` : '';
    const proven = isProof(itemId);
    return (
      <Highlight key={itemId} id={`item:${itemId}`} style={cell}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${named ? `${name}${quantity}` : t('desk.xray.unknown')}${proven ? `. ${t('replay.proof')}` : ''}`}
          accessibilityState={{ selected: selected === itemId }}
          testID={`item-${itemId}`}
          onPress={() => {
            feedback('tap');
            setSelected(itemId);
            onIdentify?.(itemId);
          }}
          style={({ pressed }) => [styles.item, proven && styles.proof, selected === itemId && styles.selected, pressed && styles.pressed]}
        >
          <View style={{ width: 38 + spread * (copies - 1), height: 38 }}>
            {Array.from({ length: copies }, (_, index) => (
              <View key={index} style={[styles.copy, { left: index * spread, opacity: copies > 1 ? 0.75 : 0.92 }]}>
                <XrayItem shape={shape} size={38} color={color} background={colors.screen} material={sorted ? item.material : undefined} />
              </View>
            ))}
          </View>
          {named && (
            <Text variant="label" color={colors.screenText} center numberOfLines={2}>
              {name}
              {quantity}
            </Text>
          )}
          {flags.includes('tags') && !item.tags.includes(pack.baseline.safeTag) && (
            <Text variant="label" center style={[styles.mark, { backgroundColor: tagColors[item.tags[0] ?? ''] }]} numberOfLines={2}>
              {content(`tag.${item.tags[0] ?? ''}`)}
            </Text>
          )}
          {dog?.found?.includes(itemId) && (
            <View style={styles.corner}>
              <Glyph shape={iconShapes.paw} size={16} color={colors.sun} contrast={colors.screen} />
            </View>
          )}
          {proven && (
            <View style={styles.corner}>
              <Glyph shape={iconShapes.alert} size={18} color={colors.pink} contrast={colors.screen} />
            </View>
          )}
        </Pressable>
      </Highlight>
    );
  };

  const open = items.filter((entry) => !entry.hidden);
  const stashed = items.filter((entry) => entry.hidden);
  const chosen = items.find((entry) => entry.itemId === selected);
  const chosenItem = chosen ? findItem(pack, chosen.itemId) : null;
  const sniffable = dog !== null && dog.found === null && dog.left > 0;

  return (
    <View style={styles.panel}>
      <View style={styles.handle} />
      <View style={styles.bag}>
        <View style={styles.grid}>{open.map(renderItem)}</View>
        {stashed.length > 0 && (
          <View style={styles.bottom} testID="false-bottom">
            <Text variant="label" color={colors.pink} style={styles.bottomLabel}>
              {t('desk.xray.bottom')}
            </Text>
            <View style={styles.grid}>{stashed.map(renderItem)}</View>
          </View>
        )}
      </View>

      <View style={styles.details} accessibilityLiveRegion="polite" testID="item-details">
        {chosen && chosenItem ? (
          <>
            <View style={styles.grow}>
              <Text variant="strong">{content(`item.${chosen.itemId}.name`)}</Text>
              <Text variant="small" color={colors.inkSoft}>
                {t('desk.item.qty', { n: chosen.qty })} · {t('desk.item.value', { n: number(chosenItem.value) })}
              </Text>
            </View>
            <Text variant="label" style={[styles.tag, { backgroundColor: tagColors[chosenItem.tags[0] ?? ''] }]}>
              {content(`tag.${chosenItem.tags[0] ?? ''}`)}
            </Text>
          </>
        ) : (
          <Text variant="small" color={colors.inkSoft} style={styles.grow}>
            {t('desk.xray.tap')}
          </Text>
        )}
      </View>

      {(identified.size > 0 || flags.includes('color')) && (
        <View style={styles.legend} testID="legend">
          {Object.entries(materialColors).map(([material, color]) => (
            <View key={material} style={styles.key}>
              <View style={styles.swatch}>
                <XrayItem shape={swatch} size={18} color={color} background={colors.screen} material={material} />
              </View>
              <Text variant="label" color={colors.inkSoft}>
                {content(`material.${material}`)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {dog && (
        <View style={styles.dog}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('desk.sniff')}. ${t('desk.sniff.left', { n: dog.left })}`}
            accessibilityState={{ disabled: !sniffable }}
            disabled={!sniffable}
            testID="sniff"
            onPress={() => {
              feedback('tap');
              dog.onSniff();
            }}
            style={[styles.sniff, !sniffable && styles.used]}
          >
            <Glyph shape={iconShapes.paw} size={20} color={colors.ink} contrast={colors.sun} />
            <View>
              <Text variant="strong">{t('desk.sniff')}</Text>
              <Text variant="label">{t('desk.sniff.left', { n: dog.left })}</Text>
            </View>
          </Pressable>
          {dog.found && (
            <Text variant="small" style={styles.grow} accessibilityLiveRegion="polite">
              {dog.found.length > 0
                ? t('desk.sniff.found', { item: dog.found.map((id) => content(`item.${id}.name`)).join(', ') })
                : t('desk.sniff.clean')}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 8 },
  handle: {
    alignSelf: 'center',
    width: 84,
    height: 14,
    marginBottom: -8,
    borderWidth: 5,
    borderBottomWidth: 0,
    borderColor: colors.screenLine,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  bag: { backgroundColor: colors.screen, borderRadius: 20, borderWidth: 3, borderColor: colors.screenLine, padding: 6, gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '25%', padding: 2 },
  wideCell: { width: '33.33%', padding: 2 },
  item: { minHeight: 66, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, gap: 2, borderWidth: 2, borderColor: 'transparent' },
  proof: { borderColor: colors.pink },
  selected: { borderColor: '#7FA4FF', backgroundColor: '#1B2A5C' },
  pressed: { backgroundColor: '#22336B' },
  copy: { position: 'absolute', top: 0 },
  mark: { borderRadius: 6, paddingHorizontal: 4, overflow: 'hidden' },
  corner: { position: 'absolute', top: 2, right: 4 },
  bottom: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.pink, borderRadius: 12, paddingTop: 4 },
  bottomLabel: { paddingHorizontal: 10 },
  details: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: TOUCH, backgroundColor: colors.paperTint, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  grow: { flex: 1 },
  tag: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { backgroundColor: colors.screen, borderRadius: 5, padding: 2 },
  dog: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sniff: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: TOUCH, backgroundColor: colors.sun, borderRadius: 14, paddingHorizontal: 14 },
  used: { opacity: 0.5 },
});

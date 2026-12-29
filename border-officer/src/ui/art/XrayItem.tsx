import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { ShapePaths } from './Glyph';
import { circle, type Shape } from './shapes';

const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);

/** Cut into the picture of a thing, so that its material can also be told without seeing colors. */
const patterns: Readonly<Record<string, string>> = {
  plastic: range(3, 47, 7)
    .flatMap((y, row) => range(row % 2 === 0 ? 3 : 6.5, 47, 7).map((x) => circle(x, y, 1.5)))
    .join(''),
  metal: range(-44, 44, 8)
    .map((x) => `M${x} 48L${x + 48} 0h2.4L${x + 2.4} 48Z`)
    .join(''),
};

interface XrayItemProps {
  readonly shape: Shape;
  readonly size: number;
  readonly color: string;
  readonly background: string;
  /** Known material. Without one there is no pattern. */
  readonly material?: string | undefined;
}

export const XrayItem = memo(function XrayItem({ shape, size, color, background, material }: XrayItemProps) {
  const pattern = material && patterns[material];
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <ShapePaths shape={shape} color={color} contrast={background} />
      {pattern && <Path d={pattern} fill={background} opacity={0.85} />}
    </Svg>
  );
});

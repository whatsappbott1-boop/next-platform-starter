import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

import type { Shape, Stroke } from './shapes';

interface ShapePathsProps {
  readonly shape: Shape;
  readonly color: string;
  /** Color of details drawn on top of the filled areas. */
  readonly contrast: string;
}

const strokePath = (stroke: Stroke, color: string) => {
  const [d, width] = typeof stroke === 'string' ? [stroke, 2] : stroke;
  return <Path key={d} d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
};

export function ShapePaths({ shape, color, contrast }: ShapePathsProps) {
  return (
    <>
      {shape.body.map((d) => (
        <Path key={d} d={d} fill={color} />
      ))}
      {shape.cut?.map((d) => <Path key={d} d={d} fill={contrast} />)}
      {shape.lines?.map((stroke) => strokePath(stroke, contrast))}
      {shape.strokes?.map((stroke) => strokePath(stroke, color))}
    </>
  );
}

/** One 48 × 48 shape at any size. Purely decorative: labels belong to the element around it. */
export const Glyph = memo(function Glyph({ size, ...paths }: ShapePathsProps & { readonly size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <ShapePaths {...paths} />
    </Svg>
  );
});

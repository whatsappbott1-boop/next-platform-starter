/** Path helpers, so that artwork stays readable data. */
export const circle = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

export const box = (x: number, y: number, w: number, h: number, r = 0): string =>
  r === 0
    ? `M${x} ${y}h${w}v${h}h${-w}Z`
    : `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

/** A path, optionally with its width (2 by default). */
export type Stroke = string | readonly [string, number];

export interface Shape {
  /** Filled areas. */
  readonly body: readonly string[];
  /** Filled details in the contrast color. */
  readonly cut?: readonly string[];
  /** Strokes in the contrast color, drawn on top of the filled areas. */
  readonly lines?: readonly Stroke[];
  /** Strokes in the main color: antennas, straps, anything that forms the outline. */
  readonly strokes?: readonly Stroke[];
}

import { memo, type ReactElement } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { colors } from '../theme';

const INK = '#221C52';
const WHITE = '#FFFFFF';
const GOLD = '#F2B632';

interface Piece {
  /** The part of the scene that the piece covers. Used for its picture in the shop. */
  readonly frame: readonly [x: number, y: number, width: number, height: number];
  readonly art: ReactElement;
}

/** Everything that can stand in the office, in drawing order. Coordinates belong to the whole scene. */
const pieces: Readonly<Record<string, Piece>> = {
  // ── On the wall ──
  poster: {
    frame: [22, 20, 64, 70],
    art: (
      <>
        <Rect x={26} y={24} width={56} height={62} rx={3} fill={WHITE} />
        <Rect x={30} y={28} width={48} height={54} fill="#7FD3F7" />
        <Circle cx={66} cy={41} r={7} fill="#FFD15C" />
        <Path d="M30 66q12-8 24 0t24 0v16H30Z" fill="#2E8BE6" />
        <Path d="M36 78q10-8 26 0v4H36Z" fill="#FFE1A6" />
        <Path d="M48 78q-2-14 4-22" stroke="#8B5A2B" strokeWidth={3} fill="none" />
        <Path d="M52 56q-12-4-15 5 9-2 15-5 1-10 12-8-5 6-12 8 12-2 14 8-9-1-14-8Z" fill="#14A37F" />
      </>
    ),
  },
  chandelier: {
    frame: [122, 0, 76, 60],
    art: (
      <>
        <Path d="M160 0v18" stroke={GOLD} strokeWidth={3} />
        <Path d="M130 34q30 18 60 0M160 16v24M160 20q-26 0-30 14M160 20q26 0 30 14" stroke={GOLD} strokeWidth={3} fill="none" />
        {[130, 145, 160, 175, 190].map((x, index) => (
          <G key={x}>
            <Rect x={x - 2.5} y={[26, 33, 36, 33, 26][index]} width={5} height={8} rx={1.5} fill={WHITE} />
            <Circle cx={x} cy={[22, 29, 32, 29, 22][index]} r={4} fill="#FFE28A" />
            <Path d={`M${x} ${[36, 43, 46, 43, 36][index]}l3.5 5-3.5 5-3.5-5Z`} fill="#A9E4FF" />
          </G>
        ))}
      </>
    ),
  },
  diva: {
    frame: [206, 22, 54, 44],
    art: (
      <>
        <Rect x={210} y={26} width={46} height={36} rx={3} fill={GOLD} />
        <Rect x={215} y={31} width={36} height={26} fill={WHITE} />
        <Path d="M219 37h18M219 42h13M219 47h16" stroke="#9A93C4" strokeWidth={2} />
        <Path d="M240 52l-1-8 4 3 3-5 3 5 4-3-1 8Z" fill="#E8476A" />
      </>
    ),
  },
  inspector: {
    frame: [276, 18, 46, 54],
    art: (
      <>
        <Path d="M282 26l34-3 3 42-34 3Z" fill={WHITE} />
        <Circle cx={299} cy={25} r={3.5} fill="#E8476A" />
        <Path d="M288 36l22-2M288.5 42l18-1.5M289 48l21-2" stroke="#9A93C4" strokeWidth={2} />
        <Path d="M291 58q4-5 9-1 5-5 9-1-3 4-9 2-5 3-9 0Z" fill={INK} />
      </>
    ),
  },
  // ── On the shelf ──
  shadow: {
    frame: [264, 56, 40, 44],
    art: (
      <>
        <Path d="M272 97h24v-5h-5q0-8-7-8t-7 8h-5Z" fill="#B9B4D8" />
        <Circle cx={284} cy={73} r={10} fill="#D9D5EE" />
        <Path d="M272 69q2-9 12-9t12 9l6 1v3h-36v-3Z" fill="#B9B4D8" />
        <Path d="M280 74h.1M288 74h.1" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
        <Path d="M280 79q4 3 8 0" stroke={INK} strokeWidth={1.5} fill="none" />
      </>
    ),
  },
  granny: {
    frame: [306, 60, 42, 40],
    art: (
      <>
        <Rect x={310} y={70} width={32} height={26} rx={2} fill="#FFF6DA" />
        <Path d="M314 77h13M314 82h10M314 87h12" stroke="#D9A41F" strokeWidth={2} />
        <Path d="M326 92l14-8v8Z" fill="#FFC93C" />
        <Circle cx={336} cy={89.5} r={1.3} fill="#D9A41F" />
        <Path d="M322 70v-5h8v5" stroke="#9A93C4" strokeWidth={2} fill="none" />
      </>
    ),
  },
  // ── On the desk ──
  gramophone: {
    frame: [88, 78, 50, 54],
    art: (
      <>
        <Path d="M116 112Q112 96 98 94q-7-8 0-13 20 0 23 30Z" fill={GOLD} />
        <Path d="M98 81q-9 5 0 13" stroke="#B97F12" strokeWidth={2.5} fill="none" />
        <Rect x={104} y={114} width={30} height={14} rx={2} fill="#8B4A2B" />
        <Ellipse cx={119} cy={113} rx={13} ry={2.5} fill={INK} />
      </>
    ),
  },
  mug: {
    frame: [138, 100, 32, 32],
    art: (
      <>
        <Path d="M142 108h18v17q0 3-3 3h-12q-3 0-3-3Z" fill="#E8476A" />
        <Path d="M160 112q7 0 7 5t-7 5" stroke="#E8476A" strokeWidth={3} fill="none" />
        <Path d="M151 122l-5-5q0-4 3-3l2 2 2-2q3-1 3 3Z" fill={WHITE} />
        <Path d="M147 105q-2-3 0-5M154 105q-2-3 0-5" stroke={WHITE} strokeWidth={2} fill="none" strokeLinecap="round" />
      </>
    ),
  },
  lamp: {
    frame: [170, 80, 30, 52],
    art: (
      <>
        <Path d="M179 86h12l5 34h-22Z" fill="#C9F0FF" />
        <Circle cx={184} cy={111} r={6} fill="#FF8FAA" />
        <Circle cx={187} cy={100} r={4} fill="#FF8FAA" />
        <Circle cx={183} cy={92} r={2.5} fill="#FF8FAA" />
        <Path d="M174 120h22l-3 8h-16ZM180 82h10l1 4h-12Z" fill="#4C4591" />
      </>
    ),
  },
  magician: {
    frame: [204, 86, 44, 46],
    art: (
      <>
        <Path d="M220 114q-14-4-10-20 5 4 10 2 4 8 2 18Z" fill="#E8476A" />
        <Path d="M224 114q-4-14 4-24 5 7 10 6-2 12-10 18Z" fill="#FFD15C" />
        <Path d="M228 114q8-10 16-8-1 10-10 12Z" fill="#14A37F" />
        <Path d="M214 112h20v14q0 2-2 2h-16q-2 0-2-2Z" fill="#2E8BE6" />
      </>
    ),
  },
  // ── On the floor ──
  plant: {
    frame: [14, 100, 62, 92],
    art: (
      <>
        <Path d="M44 160V130M44 148q-22 0-26-22 22 0 26 22ZM44 142q22-2 26-26-24 2-26 26ZM44 132q-14-10-8-28 14 10 8 28Z" fill="#1FAF82" stroke="#12806A" strokeWidth={2} />
        <Path d="M28 158h32l-4 28H32Z" fill="#F08A24" />
        <Rect x={26} y={154} width={36} height={8} rx={2} fill="#D96A12" />
      </>
    ),
  },
  aquarium: {
    frame: [274, 114, 78, 78],
    art: (
      <>
        <Rect x={284} y={162} width={58} height={24} fill="#8B4A2B" />
        <Rect x={278} y={118} width={70} height={46} rx={5} fill="#A9E4FF" />
        <Rect x={278} y={124} width={70} height={40} rx={5} fill="#5FC3F2" />
        <Path d="M280 160q34-8 66 0v2q0 2-2 2h-62q-2 0-2-2Z" fill="#FFE1A6" />
        <Path d="M290 158q-5-9 0-15t-1-13M336 158q5-8 0-14" stroke="#14A37F" strokeWidth={3} fill="none" strokeLinecap="round" />
        <Path d="M302 140q9-8 18 0l6-5v10l-6-5q-9 8-18 0Z" fill="#F08A24" />
        <Path d="M316 152q6-5 12 0l4-3v7l-4-3q-6 5-12 0Z" fill="#FFD15C" />
        <Circle cx={306} cy={139} r={1.3} fill={INK} />
        <Circle cx={300} cy={130} r={2} fill={WHITE} />
      </>
    ),
  },
  dog_bed: {
    frame: [118, 146, 102, 50],
    art: (
      <>
        <Ellipse cx={169} cy={182} rx={48} ry={13} fill="#4C4591" />
        <Ellipse cx={169} cy={179} rx={40} ry={9} fill="#C5B2F7" />
        <Path d="M146 181q-3-18 20-18 26 0 30 16-20 9-50 2Z" fill="#C98A4B" />
        <Circle cx={149} cy={168} r={12} fill="#C98A4B" />
        <Path d="M140 160q-8 2-6 15 7 0 9-11Z" fill="#8B5A2B" />
        <Ellipse cx={144} cy={173} rx={7} ry={5} fill="#F3D3A8" />
        <Ellipse cx={140} cy={171} rx={2.5} ry={2} fill={INK} />
        <Path d="M150 167q3 2 5 0" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Path d="M143 157q8-9 18 0Z" fill={colors.violet} />
        <Path d="M196 178q9 0 8-9" stroke="#C98A4B" strokeWidth={5} fill="none" strokeLinecap="round" />
      </>
    ),
  },
};

/** The room itself. Everybody starts with a window, a desk and a shelf. */
const room = (
  <>
    <Rect width={360} height={200} fill="#E4DDFF" />
    <Rect y={168} width={360} height={32} fill="#F3CF9B" />
    <Rect y={164} width={360} height={5} fill="#CFC4F7" />
    <Rect x={100} y={26} width={86} height={58} rx={6} fill={WHITE} />
    <Rect x={105} y={31} width={76} height={48} rx={3} fill="#BFE4FF" />
    <Path d="M108 72q14-12 28 0 8-8 16 0t26 0v7h-70Z" fill="#93E2BE" />
    <Path d="M150 42l14 2 8-4-2 6 4 3-9 1-17-3Z" fill={colors.violet} />
    <Path d="M120 46q3-6 9-3 6-5 10 2 6 0 5 5h-26q-3-3 2-4Z" fill={WHITE} />
    <Rect x={262} y={97} width={90} height={5} rx={2} fill={colors.violetDark} />
    <Rect x={84} y={128} width={172} height={8} rx={3} fill={colors.violetDark} />
    <Rect x={92} y={136} width={156} height={48} fill={colors.violet} />
    <Rect x={104} y={146} width={132} height={6} rx={3} fill={colors.violetDark} opacity={0.5} />
  </>
);

export const officePieces = Object.keys(pieces);

interface OfficeProps {
  /** Ids of decorations and of the special travelers who left a souvenir. */
  readonly owned: readonly string[];
  readonly width: number;
}

/** The player's own office. Grows with what they buy and with whom they judge well. */
export const Office = memo(function Office({ owned, width }: OfficeProps) {
  return (
    <Svg width={width} height={(width / 360) * 200} viewBox="0 0 360 200">
      {room}
      {Object.entries(pieces).map(([id, { art }]) => owned.includes(id) && <G key={id}>{art}</G>)}
    </Svg>
  );
});

/** One piece alone, for the shop. */
export const OfficePiece = memo(function OfficePiece({ id, size }: { readonly id: string; readonly size: number }) {
  const piece = pieces[id];
  if (!piece) return null;
  return (
    <Svg width={size} height={size} viewBox={piece.frame.join(' ')}>
      {piece.art}
    </Svg>
  );
});

import { memo, useEffect, useState, type ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { useReducedMotion } from '../useReducedMotion';
import { box, circle } from './shapes';

/**
 * People of this world come in candy colors. That is a style choice and a promise:
 * nobody's looks resemble a real ethnicity, and looks never hint at guilt.
 */
const SKINS = ['#8CC8F8', '#93E2BE', '#C5B2F7', '#F9B2D4', '#FFE27A', '#86E1E3', '#B9E27C', '#FFA9A0'] as const;
const HAIRS = ['#3B2F80', '#E8476A', '#12806A', '#F08A24', '#2E6BD6', '#8B3FB8', '#5B3A29', '#F4F1FF'] as const;
const CLOTHES = ['#5A45E8', '#E8476A', '#14A37F', '#F08A24', '#2E8BE6', '#B04FD0'] as const;
const INK = '#221C52';
const WHITE = '#FFFFFF';

interface TravelerProps {
  readonly seed: number;
  readonly look: Readonly<Record<string, string>>;
  /** 0 calm … 3 drenched. */
  readonly mood: number;
  readonly size: number;
  /** Takes the place of the mood. */
  readonly expression?: Expression | null;
  /** Blinks and moves the lips. Portraits in lists stay still. */
  readonly alive?: boolean;
  /** What is being said. A change moves the lips for as long as it takes. */
  readonly words?: string;
  /** Looks away while talking. */
  readonly shifty?: boolean;
}

const at = <T,>(list: readonly T[], seed: number, shift: number): T => list[(seed >>> shift) % list.length] as T;

function Outfit({ id, main, second }: { readonly id: string; readonly main: string; readonly second: string }) {
  const torso = 'M30 200Q30 142 72 134h56q42 8 42 66Z';
  const plain = <Path d={torso} fill={main} />;
  switch (id) {
    case 'suit':
      return (
        <>
          <Path d={torso} fill="#39336F" />
          <Path d="M82 134h36l-18 50Z" fill={WHITE} />
          <Path d="M95 142h10l4 34-9 12-9-12Z" fill={main} />
          <Path d="M82 134l-14 6 26 48ZM118 134l14 6-26 48Z" fill="#4C4591" />
        </>
      );
    case 'hoodie':
      return (
        <>
          {plain}
          <Path d="M66 138q34 34 68 0l8 8q-42 42-84 0Z" fill={second} />
          <Path d="M91 160v18M109 160v18" stroke={WHITE} strokeWidth={4} strokeLinecap="round" />
        </>
      );
    case 'floral':
      return (
        <>
          {plain}
          {[[58, 160], [84, 178], [118, 158], [144, 176], [100, 194], [66, 192]].map(([x, y]) => (
            <G key={`${x}`}>
              <Circle cx={x} cy={y} r={8} fill={WHITE} />
              <Circle cx={x} cy={y} r={3.5} fill={second} />
            </G>
          ))}
        </>
      );
    case 'chef':
      return (
        <>
          <Path d={torso} fill={WHITE} />
          <Path d="M100 138v62" stroke="#C9C2E8" strokeWidth={3} />
          <Path d={[circle(88, 158, 3.5), circle(112, 158, 3.5), circle(88, 178, 3.5), circle(112, 178, 3.5)].join('')} fill={INK} />
          <Path d="M78 134h44l-22 18Z" fill={main} />
        </>
      );
    case 'stripes':
      return (
        <>
          <Path d={torso} fill={WHITE} />
          <Path d="M42 158h116l4 12H38ZM33 184h134l2 12H31ZM66 136h68l14 8H52Z" fill={main} />
        </>
      );
    case 'jersey':
      return (
        <>
          {plain}
          <Path d="M30 200q0-40 20-56l10 56ZM170 200q0-40-20-56l-10 56Z" fill={second} />
          <Path d="M106 158h-8l-9 8 5 6 4-3v23h8Z" fill={WHITE} />
        </>
      );
    case 'labcoat':
      return (
        <>
          {plain}
          <Path d="M30 200Q30 142 72 134l14 66ZM170 200q0-58-42-66l-14 66Z" fill={WHITE} />
          <Path d={box(124, 168, 22, 16, 2)} fill="#DAD5F0" />
          <Path d="M131 162v10M138 160v12" stroke={second} strokeWidth={4} strokeLinecap="round" />
        </>
      );
    case 'overalls':
      return (
        <>
          <Path d={torso} fill={second} />
          <Path d="M66 160h68v40H66Z" fill={main} />
          <Path d="M70 162l-6-26M130 162l6-26" stroke={main} strokeWidth={10} />
          <Path d={circle(74, 166, 4) + circle(126, 166, 4)} fill="#FFD15C" />
        </>
      );
    case 'gown':
      return (
        <>
          <Path d={torso} fill="#C02A78" />
          <Path d={[[60, 168], [86, 184], [112, 164], [140, 182], [100, 150]].map(([x, y]) => circle(x ?? 0, y ?? 0, 3)).join('')} fill="#FFE7A6" />
          <Path d="M40 158q60 34 120 0l6 16q-66 38-132 0Z" fill="#FFD15C" />
        </>
      );
    case 'trench':
      return (
        <>
          <Path d={torso} fill="#C79A5B" />
          <Path d="M74 134l26 40 26-40 14 6-34 60H94L60 140Z" fill="#A87B40" />
          <Path d={circle(84, 186, 3.5) + circle(116, 186, 3.5)} fill={INK} />
        </>
      );
    case 'cape':
      return (
        <>
          <Path d="M14 200q4-72 62-70h48q58-2 62 70Z" fill="#8E1F4F" />
          <Path d="M64 200V136h72v64Z" fill={INK} />
          <Path d="M86 138h28l-14 14Z" fill={WHITE} />
          <Path d="M100 144l-16-8v16ZM100 144l16-8v16Z" fill="#E8476A" />
        </>
      );
    case 'parka':
      return (
        <>
          {plain}
          <Path d="M100 150v50" stroke={WHITE} strokeWidth={4} />
          <Path d="M58 176h22M120 176h22" stroke={second} strokeWidth={5} strokeLinecap="round" />
          <Path d="M58 138q6-12 18-8 10-8 24-4 14-4 24 4 12-4 18 8 2 12-10 14-10 10-32 10t-32-10q-12-2-10-14Z" fill="#FFF6E6" />
        </>
      );
    case 'snowsuit':
      return (
        <>
          {plain}
          <Path d="M34 168q66 22 132 0l3 14q-69 22-138 0Z" fill={second} />
          <Path d="M78 134h44v16q-22 12-44 0Z" fill={second} />
          <Path d="M100 156v44" stroke={WHITE} strokeWidth={4} />
        </>
      );
    case 'penguin':
      return (
        <>
          <Path d="M26 200Q26 136 74 132h52q48 4 48 68Z" fill={INK} />
          <Path d="M62 200q0-58 38-62 38 4 38 62Z" fill={WHITE} />
          <Path d="M100 146l-18-9v18ZM100 146l18-9v18Z" fill="#E8476A" />
          <Path d={circle(100, 170, 3) + circle(100, 186, 3)} fill={INK} />
        </>
      );
    default:
      return plain;
  }
}

function Hair({ style, color }: { readonly style: number; readonly color: string }) {
  switch (style) {
    case 0:
      return <Path d="M92 32q-6-18 10-22-2 10 12 8 2 10-8 16Z" fill={color} />;
    case 1:
      return <Path d="M54 74q-8-46 46-48t46 48q-8-24-24-30-26 12-50 2-12 8-18 28Z" fill={color} />;
    case 2:
      return (
        <Path d={[circle(62, 46, 15), circle(82, 32, 16), circle(106, 28, 17), circle(130, 38, 16), circle(142, 56, 13), circle(56, 64, 11)].join('')} fill={color} />
      );
    case 3:
      return <Path d="M50 108q-10-82 50-84t50 84l-12 2q2-40-14-56-26 10-48 0-14 14-14 56Z" fill={color} />;
    case 4:
      return <Path d="M54 66l-8-22 18 4 2-22 18 14 12-22 14 22 20-14 0 22 20-4-8 22q-10-18-24-20H78q-16 2-24 20Z" fill={color} />;
    default:
      return <Path d="M54 62q6-32 46-34 40 2 46 34-46-20-92 0Z" fill={color} />;
  }
}

function Prop({ id, main, second, hair }: { readonly id: string; readonly main: string; readonly second: string; readonly hair: string }) {
  const lens = (fill: string, opacity = 1) => (
    <>
      <Circle cx={80} cy={82} r={15} fill={fill} opacity={opacity} stroke={INK} strokeWidth={4} />
      <Circle cx={120} cy={82} r={15} fill={fill} opacity={opacity} stroke={INK} strokeWidth={4} />
      <Path d="M95 82h10" stroke={INK} strokeWidth={4} />
    </>
  );
  switch (id) {
    case 'glasses':
      return lens('#FFFFFF', 0.35);
    case 'goggles':
      return (
        <>
          <Path d="M50 44h100v12H50Z" fill="#8A84B8" />
          <Path d={box(62, 34, 34, 28, 10) + box(104, 34, 34, 28, 10)} fill="#BDF3F0" stroke={INK} strokeWidth={4} />
        </>
      );
    case 'sunglasses':
      return <Path d="M58 40h84l-4 18q-16 8-30-2l-8-8-8 8q-14 10-30 2Z" fill={INK} />;
    case 'monocle':
      return (
        <>
          <Circle cx={120} cy={82} r={16} fill="#FFFFFF" fillOpacity={0.35} stroke="#D49A1F" strokeWidth={5} />
          <Path d="M134 92q8 20 2 44" stroke="#D49A1F" strokeWidth={3} fill="none" />
        </>
      );
    case 'headphones':
      return (
        <>
          <Path d="M48 84Q44 18 100 18t52 66" stroke={INK} strokeWidth={9} fill="none" />
          <Path d={box(38, 70, 20, 34, 9) + box(142, 70, 20, 34, 9)} fill={second} />
        </>
      );
    case 'sunhat':
      return (
        <>
          <Ellipse cx={100} cy={46} rx={74} ry={16} fill="#FFE08A" />
          <Path d="M62 44q0-34 38-34t38 34Z" fill="#FFD15C" />
          <Path d="M62 36h76v10H62Z" fill={main} />
        </>
      );
    case 'toque':
      return (
        <>
          <Path d={circle(70, 26, 18) + circle(100, 16, 20) + circle(130, 26, 18)} fill={WHITE} />
          <Path d="M64 28h72v26H64Z" fill={WHITE} />
          <Path d="M64 46h72" stroke="#D9D3F2" strokeWidth={4} />
        </>
      );
    case 'beret':
      return (
        <>
          <Path d="M52 48q-10-34 52-34 60 4 46 32-50-12-98 2Z" fill={main} />
          <Path d="M108 14l6-10" stroke={main} strokeWidth={6} strokeLinecap="round" />
        </>
      );
    case 'backpack':
      return <Path d="M52 200v-50q0-12 8-14M148 200v-50q0-12-8-14" stroke={second} strokeWidth={14} fill="none" />;
    case 'headband':
      return <Path d="M53 52q47-14 94 0v12q-47-14-94 0Z" fill={second} />;
    case 'star':
      return <Path d="M136 16l6 14 15 1-11 10 3 15-13-8-13 8 3-15-11-10 15-1Z" fill="#FFD15C" stroke={INK} strokeWidth={3} />;
    case 'bun':
      return (
        <>
          <Circle cx={100} cy={18} r={18} fill={hair} />
          {lens('#FFFFFF', 0.35)}
        </>
      );
    case 'moustache':
      return (
        <>
          <Path d="M100 100q-10-10-24 0-6 6-14 2 6 16 24 10 10-2 14-8 4 6 14 8 18 6 24-10-8 4-14-2-14-10-24 0Z" fill={INK} />
          <Path d="M56 46q44-20 88 0l-6-24q-38-18-76 0Z" fill="#A87B40" />
          <Path d="M40 52q60-28 120 0-60-12-120 0Z" fill="#8A6230" />
        </>
      );
    case 'tophat':
      return (
        <>
          <Path d="M66 44V2h68v42Z" fill={INK} />
          <Path d="M66 32h68v10H66Z" fill="#E8476A" />
          <Ellipse cx={100} cy={46} rx={56} ry={9} fill={INK} />
        </>
      );
    case 'beanie':
      return (
        <>
          <Circle cx={100} cy={8} r={11} fill={WHITE} />
          <Path d="M54 52q0-40 46-40t46 40Z" fill={main} />
          <Path d={box(48, 44, 104, 17, 8)} fill={second} />
          <Path d="M66 45v15M83 45v15M100 45v15M117 45v15M134 45v15" stroke={INK} strokeOpacity={0.25} strokeWidth={3} />
        </>
      );
    case 'furhood':
      return (
        <Path
          d="M100 12q60 0 58 66 0 36-20 54l-10-8q16-16 16-44 0-46-44-46T56 80q0 28 16 44l-10 8Q42 114 42 78q-2-66 58-66Z"
          fill="#FFF6E6"
          stroke={main}
          strokeWidth={5}
        />
      );
    case 'earmuffs':
      return (
        <>
          <Path d="M50 84Q46 20 100 20t50 64" stroke={INK} strokeWidth={7} fill="none" />
          <Path d={circle(48, 88, 17) + circle(152, 88, 17)} fill={second} />
          <Path d={circle(48, 88, 8) + circle(152, 88, 8)} fill={WHITE} opacity={0.5} />
        </>
      );
    case 'skigoggles':
      return (
        <>
          <Path d="M50 44h100v12H50Z" fill={second} />
          <Path d="M62 30h76q10 0 10 14 0 18-16 18-14 0-24-8h-16q-10 8-24 8-16 0-16-18 0-14 10-14Z" fill="#FFB057" stroke={INK} strokeWidth={4} />
          <Path d="M66 40l10-4M118 40l12-4" stroke={WHITE} strokeWidth={4} strokeLinecap="round" />
        </>
      );
    case 'beak':
      return (
        <>
          <Path d="M54 78q-4-48 46-48t46 48q2-32-46-26-48-6-46 26Z" fill={INK} />
          <Path d="M56 26q44-22 88 0l-4 18H60Z" fill={INK} />
          <Path d="M82 94q18-10 36 0l-18 26Z" fill="#F08A24" />
          <Path d="M84 96q16 6 32 0" stroke={INK} strokeWidth={3} fill="none" />
        </>
      );
    case 'fedora':
      return (
        <>
          <Path d="M62 44q2-34 24-32 14 8 28 0 22-2 24 32Z" fill="#39336F" />
          <Path d="M62 34h76v12H62Z" fill={INK} />
          <Ellipse cx={100} cy={48} rx={66} ry={11} fill="#39336F" />
        </>
      );
    default:
      return null;
  }
}

/** Props that replace or cover the hair. */
const HATS = new Set(['sunhat', 'toque', 'beret', 'tophat', 'fedora', 'moustache', 'beanie', 'furhood', 'beak']);

/** How people look once they know what happens to them. */
export type Expression = 'happy' | 'smug' | 'sulky' | 'shocked' | 'angry';

const EYES = [80, 120] as const;
const line = (d: string, width = 5) => <Path d={d} stroke={INK} strokeWidth={width} fill="none" strokeLinecap="round" />;

const MOUTHS: readonly ReactNode[] = [
  line('M84 108q16 14 32 0'),
  line('M88 112q12-4 24 2'),
  line('M82 114q6-8 12 0t12 0 12 0'),
  <Path key="teeth" d="M84 108h32v10H84ZM95 108v10M105 108v10" stroke={INK} strokeWidth={4} fill={WHITE} strokeLinejoin="round" />,
];

const EXPRESSIONS: Readonly<Record<Expression, { readonly brows: string; readonly mouth: ReactNode }>> = {
  happy: { brows: 'M70 64q10-7 20 0M110 64q10-7 20 0', mouth: <Path d="M80 104h40q-2 20-20 20t-20-20Z" fill={INK} /> },
  smug: { brows: 'M70 68h19M111 62q10-8 20-2', mouth: line('M86 112q18 8 30-8') },
  sulky: { brows: 'M69 69l18-7M131 69l-18-7', mouth: line('M85 117q15-12 30 0') },
  shocked: { brows: 'M70 60q10-8 20-2M130 60q-10-8-20-2', mouth: <Ellipse cx={100} cy={113} rx={8} ry={10} fill={INK} /> },
  angry: { brows: 'M68 61l20 9M132 61l-20 9', mouth: <Path d="M82 119q18-18 36 0Z" fill={INK} /> },
};

/** What a mouth does while it talks: three shapes in a row that never looks like a machine. */
const TALKING = [6, 2.5, 8, 4, 1.5, 7, 3] as const;
/** Milliseconds between two shapes of the mouth, and how long a letter keeps it busy. */
const SYLLABLE = 105;
const LETTER = 26;

interface Life {
  readonly blink: boolean;
  /** Half the height of the open mouth. 0: the face as it is. */
  readonly open: number;
  readonly glance: number;
}

/** Blinking now and then, and moving lips while `words` are being said. */
function useLife(alive: boolean, words: string, shifty: boolean): Life {
  const reducedMotion = useReducedMotion();
  const moving = alive && !reducedMotion;
  const [blink, setBlink] = useState(false);
  const [beat, setBeat] = useState<number | null>(null);

  useEffect(() => {
    if (!moving) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(() => {
        setBlink(true);
        timer = setTimeout(() => {
          setBlink(false);
          wait();
        }, 130);
      }, 1800 + Math.random() * 3200);
    };
    wait();
    return () => {
      clearTimeout(timer);
      setBlink(false);
    };
  }, [moving]);

  useEffect(() => {
    if (!moving || words === '') return;
    const beats = Math.round(Math.min(2600, 250 + words.length * LETTER) / SYLLABLE);
    let count = 0;
    const timer = setInterval(() => {
      count += 1;
      setBeat(count < beats ? count : null);
      if (count >= beats) clearInterval(timer);
    }, SYLLABLE);
    return () => {
      clearInterval(timer);
      setBeat(null);
    };
  }, [moving, words]);

  return {
    blink,
    open: beat === null ? 0 : (TALKING[beat % TALKING.length] ?? 0),
    // Left, right, left: anywhere but at the officer.
    glance: beat !== null && shifty ? (beat % 10 < 5 ? -4.5 : 4.5) : 0,
  };
}

interface FaceProps {
  readonly mood: number;
  readonly expression: Expression | null;
  readonly alive: boolean;
  readonly words: string;
  readonly shifty: boolean;
}

/** The only part that moves, so the only part that is drawn again. */
function Face({ mood, expression, alive, words, shifty }: FaceProps) {
  const { blink, open, glance } = useLife(alive, words, shifty);
  const wide = expression === 'shocked' ? 3 : mood === 3 && !expression ? 2 : 0;
  const gaze = glance !== 0 ? glance : mood === 1 && !expression ? 4 : 0;
  const shown = expression ? EXPRESSIONS[expression] : null;
  const closed = blink || expression === 'happy';
  return (
    <>
      {EYES.map((x) =>
        closed ? (
          <Path
            key={x}
            d={expression === 'happy' ? `M${x - 9} 86q9-13 18 0` : `M${x - 9} 83q9 5 18 0`}
            stroke={INK}
            strokeWidth={5}
            fill="none"
            strokeLinecap="round"
          />
        ) : (
          <G key={x}>
            <Ellipse cx={x} cy={82} rx={9 + wide} ry={11 + wide} fill={WHITE} />
            <Circle cx={x + gaze} cy={83} r={5.5 - wide / 2} fill={INK} />
            {/* Heavy lids, in the color of the shadow below a hat. */}
            {expression === 'smug' && <Path d={`M${x - 11} 80q0-11 11-11t11 11Z`} fill={INK} fillOpacity={0.55} />}
          </G>
        ),
      )}
      {shown ? line(shown.brows, 4.5) : mood >= 2 && line('M68 62l18 6M132 62l-18 6', 4)}
      {open > 0 ? <Ellipse cx={100} cy={112} rx={11 - open * 0.4} ry={open} fill={INK} /> : (shown?.mouth ?? MOUTHS[mood] ?? MOUTHS[0])}
    </>
  );
}

function Sweat({ mood }: { readonly mood: number }) {
  const drop = (x: number, y: number) => `M${x} ${y}q9 12 0 17-9-5 0-17Z`;
  const drops = mood === 2 ? [drop(154, 58)] : mood === 3 ? [drop(154, 52), drop(162, 84), drop(44, 60), drop(38, 92)] : [];
  return drops.map((d) => <Path key={d} d={d} fill="#49B6FF" stroke={WHITE} strokeWidth={2} />);
}

export const Traveler = memo(function Traveler({ seed, look, mood, size, expression = null, alive = false, words = '', shifty = false }: TravelerProps) {
  const skin = at(SKINS, seed, 0);
  const hair = at(HAIRS, seed, 4);
  const main = at(CLOTHES, seed, 8);
  const second = at(CLOTHES.filter((color) => color !== main), seed, 12);
  const head = at([box(54, 32, 92, 100, 44), box(50, 38, 100, 92, 34), 'M100 30q44 0 44 48 0 58-44 58T56 78q0-48 44-48Z'], seed, 16);
  const prop = look['prop'] ?? '';
  const hatted = HATS.has(prop);

  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      {!hatted && (seed >>> 20) % 6 === 3 && <Rect x={50} y={60} width={100} height={70} rx={20} fill={hair} />}
      <Rect x={84} y={118} width={32} height={30} fill={skin} />
      <Outfit id={look['outfit'] ?? ''} main={main} second={second} />
      <Circle cx={52} cy={86} r={11} fill={skin} />
      <Circle cx={148} cy={86} r={11} fill={skin} />
      <Path d={head} fill={skin} />
      {!hatted && <Hair style={(seed >>> 20) % 6} color={hair} />}
      <Path d="M97 88q-6 12 6 11" stroke={INK} strokeOpacity={0.45} strokeWidth={4} fill="none" strokeLinecap="round" />
      <Face mood={mood} expression={expression} alive={alive} words={words} shifty={shifty} />
      <Prop id={prop} main={main} second={second} hair={hair} />
      <Sweat mood={mood} />
    </Svg>
  );
});

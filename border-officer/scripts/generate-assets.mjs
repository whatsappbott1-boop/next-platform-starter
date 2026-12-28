// Draws the app icon and the splash image and writes them as PNG files.
// Run `npm run assets` after changing a shape or color here.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Resvg } from '@resvg/resvg-js';

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'images');
mkdirSync(target, { recursive: true });

const INK = '#221C52';
const VIOLET = '#5A45E8';

/** A suitcase that looks sideways and sweats: guilty, or just nervous? 200 × 200. */
const suitcase = `
  <path d="M72 62V40q0-12 12-12h32q12 0 12 12v22" fill="none" stroke="${INK}" stroke-width="12"/>
  <rect x="22" y="58" width="156" height="116" rx="22" fill="#FFA566"/>
  <path d="M22 140h156v12q0 22-22 22H44q-22 0-22-22Z" fill="#F0823C"/>
  <path d="M46 58h16v116H46ZM138 58h16v116h-16Z" fill="#FFD15C"/>
  <circle cx="80" cy="102" r="21" fill="#FFFFFF"/>
  <circle cx="122" cy="102" r="21" fill="#FFFFFF"/>
  <circle cx="90" cy="105" r="10" fill="${INK}"/>
  <circle cx="132" cy="105" r="10" fill="${INK}"/>
  <path d="M58 82l32-9M112 73l32 9" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
  <path d="M84 144q8-9 16 0t16 0" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
  <path d="M170 62q14 18 14 28a14 14 0 0 1-28 0q0-10 14-28Z" fill="#7FD4FF" stroke="#FFFFFF" stroke-width="4"/>`;

/** One color, for themed icons on Android 13 and later. Holes stay transparent. */
const silhouette = `
  <mask id="holes">
    <rect width="200" height="200" fill="#FFF"/>
    <circle cx="80" cy="102" r="21"/><circle cx="122" cy="102" r="21"/>
    <path d="M84 146q8-9 16 0t16 0" fill="none" stroke="#000" stroke-width="8" stroke-linecap="round"/>
  </mask>
  <path d="M72 62V40q0-12 12-12h32q12 0 12 12v22" fill="none" stroke="#FFF" stroke-width="12"/>
  <rect x="22" y="58" width="156" height="116" rx="22" fill="#FFF" mask="url(#holes)"/>
  <circle cx="90" cy="105" r="10" fill="#FFF"/><circle cx="132" cy="105" r="10" fill="#FFF"/>`;

const background = `
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#7B69F5"/><stop offset="1" stop-color="${VIOLET}"/>
  </linearGradient></defs>
  <rect width="1024" height="1024" fill="url(#sky)"/>
  <path d="M0 812h1024v212H0Z" fill="#4635C4"/>
  <path d="M40 914h944" stroke="#FFD15C" stroke-width="26" stroke-dasharray="120 84"/>`;

/** Places the 200-unit drawing in the middle of a 1024 canvas. */
const centered = (drawing, scale) =>
  `<g transform="translate(${512 - 100 * scale} ${512 - 101 * scale}) scale(${scale})">${drawing}</g>`;

const files = {
  'icon.png': [background + centered(suitcase, 3.9), 1024],
  // Android crops adaptive icons to the middle two thirds.
  'android-icon-background.png': [background, 1024],
  'android-icon-foreground.png': [centered(suitcase, 3), 1024],
  'android-icon-monochrome.png': [centered(silhouette, 3), 1024],
  'splash-icon.png': [centered(suitcase, 5), 1024],
  'favicon.png': [centered(suitcase, 5), 64],
};

for (const [name, [drawing, size]] of Object.entries(files)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${drawing}</svg>`;
  writeFileSync(join(target, name), new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());
  console.log(`assets/images/${name}`);
}

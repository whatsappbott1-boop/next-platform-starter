/**
 * Photographs the real game for the store pages, in every language of the listing.
 *   npm run store                    everything
 *   STORE=de-DE npm run store        one language
 *   STORE_ONLY=video npm run store   one kind: phone, tablet, iphone, ipad, feature, video
 */
const { mkdirSync } = require('node:fs');
const path = require('node:path');

const { createTranslator } = require('@/i18n');

const { openArcade } = require('../e2e/game');
const captions = require('./captions.json');
const { colors, FONT, HOUR, root, scenes, suitcase, withAndroidFont } = require('./scenes');

const arcade = openArcade('dist-store');

const wanted = (process.env.STORE ?? '').split(',').filter(Boolean);
const kinds = (process.env.STORE_ONLY ?? '').split(',').filter(Boolean);
const locales = Object.entries(captions).filter(([locale]) => wanted.length === 0 || wanted.includes(locale));
const want = (kind) => kinds.length === 0 || kinds.includes(kind);

// ── Frame: a headline above the screen of the game ──

const poster = ({ name, headline, shot, width, height }) => `<!DOCTYPE html><style>${FONT}
  * { margin: 0; box-sizing: border-box; font-family: Roboto; }
  body { width: ${width}px; height: ${height}px; overflow: hidden; background: ${colors[name]}; display: flex; flex-direction: column; align-items: center; }
  h1 { height: ${height * 0.15}px; width: ${width * 0.88}px; display: flex; align-items: center; justify-content: center; text-align: center; color: #FFF; font-weight: 900; font-size: ${Math.min(width, height * 0.6) * 0.078}px; line-height: 1.1; letter-spacing: -0.01em; text-wrap: balance; }
  img { height: ${height * 0.83}px; border-radius: ${height * 0.02}px; border: ${height * 0.005}px solid #FFF; box-shadow: 0 ${height * 0.01}px ${height * 0.03}px rgba(0, 0, 0, 0.35); }
</style><h1>${headline}</h1><img src="data:image/png;base64,${shot.toString('base64')}">`;

async function photograph(page, html, { width, height, file }) {
  const sheet = await page.context().browser().newPage({ viewport: { width, height } });
  await sheet.setContent(html);
  await sheet.evaluate(() => document.fonts.ready);
  mkdirSync(path.dirname(file), { recursive: true });
  // JPEG: a third of the size of a PNG, and both stores take it.
  await sheet.screenshot({ path: file, type: 'jpeg', quality: 88 });
  await sheet.close();
}

const appleLocale = (locale) => (locale === 'tr-TR' ? 'tr' : locale);

/** `size` is what the store asks for. The game gets a screen of the same device. */
const formats = {
  phone: { size: [1080, 1920], screen: [390, 672, 3], folder: (locale) => `store/android/${locale}/images/phoneScreenshots` },
  tablet: { size: [1600, 2560], screen: [800, 1250, 2], folder: (locale) => `store/android/${locale}/images/tenInchScreenshots`, scenes: ['docs', 'bag', 'result', 'office'] },
  iphone: { size: [1320, 2868], screen: [440, 930, 3], folder: (locale) => `store/ios/${appleLocale(locale)}/iphone-6.9` },
  ipad: { size: [2064, 2752], screen: [1032, 1330, 2], folder: (locale) => `store/ios/${appleLocale(locale)}/ipad-13`, scenes: ['docs', 'bag', 'result', 'office'] },
};

for (const [locale, { language, shots }] of locales) {
  for (const [kind, { size, screen, folder, scenes: some }] of Object.entries(formats)) {
    if (!want(kind)) continue;
    const list = Object.entries(shots).filter(([name]) => !some || some.includes(name));
    test.concurrent.each(list.map(([name, headline], index) => [name, index + 1, headline]))(`${locale} ${kind} %s`, async (name, index, headline) => {
      const [save, go] = scenes[name];
      const [width, height, scale] = screen;
      const game = await arcade.open({ calm: false, width, height, scale, language, date: HOUR, save: save(language) });
      await withAndroidFont(game.page);
      await go(game);
      await game.page.clock.runFor(1_500);
      await game.audit(name);
      const shot = await game.page.screenshot();
      await photograph(game.page, poster({ name, headline, shot, width: size[0], height: size[1] }), {
        width: size[0],
        height: size[1],
        file: path.join(root, folder(locale), `${index}_${name}.jpg`),
      });
      await game.page.context().close();
      expect([...game.problems]).toEqual([]);
    });
  }
}

// ── Feature graphic: the banner above the page in Google Play ──

if (want('feature')) {
  test.concurrent.each(locales)('%s feature graphic', async (locale, { language, feature }) => {
    const { t } = createTranslator(language);
    const game = await arcade.open({ calm: false, width: 390, height: 672, language });
    await photograph(
      game.page,
      `<!DOCTYPE html><style>${FONT}
        * { margin: 0; box-sizing: border-box; font-family: Roboto; }
        body { width: 1024px; height: 500px; overflow: hidden; background: linear-gradient(#7B69F5, #5A45E8 62%, #4635C4 62%); display: flex; align-items: center; gap: 10px; padding: 0 64px 0 40px; }
        body::after { content: ''; position: absolute; left: 0; right: 0; bottom: 62px; border-bottom: 12px dashed #FFD15C; }
        img { width: 400px; position: relative; z-index: 1; }
        div { flex: 1; z-index: 1; margin-top: -70px; }
        h1 { color: #FFF; font-weight: 900; font-size: 72px; line-height: 1.02; letter-spacing: -0.02em; }
        p { display: inline-block; margin-top: 18px; padding: 8px 20px; border-radius: 16px; background: #FFD15C; color: #221C52; font-weight: 800; font-size: 34px; }
      </style><img src="data:image/png;base64,${suitcase}"><div><h1>${t('app.title')}</h1><p>${feature}</p></div>`,
      { width: 1024, height: 500, file: path.join(root, `store/android/${locale}/images/featureGraphic.jpg`) },
    );
    await game.page.context().close();
  });
}

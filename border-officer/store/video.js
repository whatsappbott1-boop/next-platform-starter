/**
 * Films the trailer: the real game in a phone, next to a headline, 1920 × 1080 for YouTube.
 * Time is wound forward by hand between two pictures, so the film is smooth on every computer.
 * Usage: see capture.js. The result is store/video/<locale>.mp4 (not in git).
 */
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdirSync } = require('node:fs');
const path = require('node:path');

const { currentCase } = require('@/engine');
const { createTranslator } = require('@/i18n');
const { SAVE_KEY } = require('@/state/gameStore');

const { openArcade } = require('../e2e/game');
const captions = require('./captions.json');
const { caught, colors, FONT, home, HOUR, lieOf, penguin, polar, root, saveOf, scenes, smuggler, suitcase, withAndroidFont } = require('./scenes');

const arcade = openArcade('dist-store');
const running = [];
afterAll(() => running.forEach((film) => film.kill()));
const FPS = 25;
const PHONE = { width: 360, height: 640, zoom: 1.5 };

const wanted = (process.env.STORE ?? '').split(',').filter(Boolean);
const kinds = (process.env.STORE_ONLY ?? '').split(',').filter(Boolean);
const locales = kinds.length === 0 || kinds.includes('video') ? Object.entries(captions).filter(([locale]) => wanted.length === 0 || wanted.includes(locale)) : [];

const stage = `<!DOCTYPE html><style>${FONT}
  * { margin: 0; box-sizing: border-box; font-family: Roboto; }
  body { width: 1920px; height: 1080px; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 110px; transition: none; }
  h1 { width: 860px; color: #FFF; font-weight: 900; font-size: 104px; line-height: 1.05; letter-spacing: -0.02em; text-wrap: balance; }
  h1 small { display: block; width: fit-content; margin-top: 28px; padding: 12px 30px; border-radius: 22px; background: #FFD15C; color: #221C52; font-size: 50px; letter-spacing: 0; }
  figure { position: relative; width: ${PHONE.width * PHONE.zoom}px; height: ${PHONE.height * PHONE.zoom}px; border-radius: 34px; overflow: hidden; outline: 8px solid #FFF; box-shadow: 0 16px 50px rgba(0, 0, 0, 0.4); }
  iframe { width: ${PHONE.width}px; height: ${PHONE.height}px; border: 0; transform: scale(${PHONE.zoom}); transform-origin: 0 0; }
  #tap { position: absolute; width: 90px; height: 90px; margin: -45px; border-radius: 50%; background: rgba(34, 28, 82, 0.28); border: 5px solid #FFF; opacity: 0; }
  img { width: 760px; }
  .card figure { display: none; }
  body:not(.card) img { display: none; }
</style><body><img src="data:image/png;base64,${suitcase}"><h1></h1><figure><div id="tap"></div></figure>`;

test.concurrent.each(locales)('%s', async (locale, { language, feature, shots }) => {
  const { t } = createTranslator(language);
  // Opens a page only for its browser; the film is made in a second one, around the game.
  const helper = await arcade.open({ calm: false, width: 360, height: 640, language });
  const context = await helper.page.context().browser().newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  await page.clock.install({ time: new Date(HOUR) });
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript({ path: path.join(root, 'e2e/eyes.js') });
  await page.route('**/stage', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: stage }));
  await page.goto(`${arcade.url()}stage`);
  await page.evaluate(() => document.fonts.ready);

  const file = path.join(root, `store/video/${locale}.mp4`);
  mkdirSync(path.dirname(file), { recursive: true });
  const film = spawn('ffmpeg', [
    ...['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-'],
    ...['-stream_loop', '-1', '-i', path.join(root, 'assets/audio/lounge.m4a')],
    ...['-shortest', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k'],
    ...['-af', 'afade=t=in:d=0.5', '-movflags', '+faststart', file],
  ]);
  const done = once(film, 'close');
  // Without this a failed film leaves ffmpeg waiting for pictures, and the test never ends.
  running.push(film);
  let pictures = 0;
  const roll = async (seconds) => {
    for (let index = 0; index < seconds * FPS; index += 1) {
      await page.clock.runFor(1_000 / FPS);
      if (!film.stdin.write(await page.screenshot({ type: 'jpeg', quality: 92 }))) await once(film.stdin, 'drain');
      pictures += 1;
    }
  };

  const card = async (seconds) => {
    await page.evaluate(({ title, line }) => {
      document.body.className = 'card';
      document.body.style.background = '#5A45E8';
      const heading = document.querySelector('h1');
      heading.textContent = title;
      heading.append(Object.assign(document.createElement('small'), { textContent: line }));
    }, { title: t('app.title'), line: feature });
    await roll(seconds);
  };

  /** Puts another day of the game into the phone. */
  const enter = async (name, save, ...way) => {
    await page.evaluate(({ headline, color }) => {
      document.body.style.background = color;
      document.querySelector('h1').textContent = headline;
    }, { headline: shots[name], color: colors[name] });
    // Every scene gets a new phone. The page around it shares the storage with the game.
    await page.evaluate(({ key, value }) => {
      document.querySelector('iframe')?.remove();
      localStorage.clear();
      localStorage.setItem(key, value);
      document.querySelector('figure').prepend(Object.assign(document.createElement('iframe'), { src: '/' }));
    }, { key: SAVE_KEY, value: save });
    const frame = await (await page.waitForSelector('iframe')).contentFrame();
    await frame.waitForLoadState();
    await withAndroidFont(frame);
    const see = (id) => frame.waitForFunction((target) => window.eyes?.byId(target), id, { polling: 50, timeout: 10_000 });
    const press = async (id) => {
      await see(id);
      await frame.evaluate((target) => window.eyes.byId(target).click(), id);
      await page.clock.runFor(300);
    };
    for (const id of way) await press(id);
    /** A finger that everybody can see. */
    const tap = async (id, pause = 0.9) => {
      await see(id);
      const at = await frame.evaluate((target) => {
        const box = window.eyes.byId(target).getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }, id);
      const show = (opacity) => page.evaluate(({ x, y, zoom, opacity: value }) => Object.assign(document.querySelector('#tap').style, { left: `${x * zoom}px`, top: `${y * zoom}px`, opacity: value }), { ...at, zoom: PHONE.zoom, opacity });
      await show(1);
      await roll(0.24);
      await frame.evaluate((target) => window.eyes.byId(target).click(), id);
      await roll(0.12);
      await show(0);
      await roll(pause);
    };
    return { see, tap };
  };

  const unwanted = currentCase(smuggler.shift).evidence.items.map(({ itemId }) => itemId);
  const lie = currentCase(caught.shift);
  const lied = lieOf(lie);

  await card(2.2);
  await page.evaluate(() => (document.body.className = ''));

  let phone = await enter('docs', scenes.docs[0](language), 'play');
  await phone.see('tab-docs');
  await roll(1.4);
  await phone.tap('seal', 1.2);

  phone = await enter('bag', saveOf(language, home, smuggler.career, smuggler.shift), 'play', 'tab-bag');
  await roll(0.7);
  for (const id of unwanted.slice(0, 4)) await phone.tap(`item-${id}`, 0.45);
  await roll(0.5);

  phone = await enter('talk', saveOf(language, home, caught.career, caught.shift), 'play', 'tab-talk');
  await roll(0.5);
  await phone.tap(`ask-${lied}`, 1.6);
  await phone.tap(`press-${lied}`, 2);
  await phone.tap(`decide-${lie.truth.decision}`, 0.2);
  await phone.see('next');
  await roll(2.2);

  phone = await enter('polar', saveOf(language, polar, penguin.career, penguin.shift), 'play', 'tab-talk');
  await roll(0.6);
  await phone.tap('ask-contents', 2.2);

  phone = await enter('office', scenes.office[0](language), 'menu-upgrades', 'part-office');
  await roll(2.2);

  await card(2.6);
  film.stdin.end();
  expect((await done)[0]).toBe(0);
  expect(pictures).toBeGreaterThan(20 * FPS);
  await context.close();
  await helper.page.context().close();
});

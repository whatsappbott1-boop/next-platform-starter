const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const { airportOf } = require('@/content/airports');
const { currentCase, eventOf } = require('@/engine');
const { createTranslator } = require('@/i18n');
const { fieldOf, formatValue } = require('@/i18n/formatValue');
const { SAVE_KEY } = require('@/state/gameStore');
const { parseSave } = require('@/state/save');

// Installed on demand (see README.md), so it is not a dependency of the game.
const { chromium } = require('playwright');

const LOCALES = { tr: 'tr-TR', en: 'en-US', de: 'de-DE', es: 'es-ES' };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.ico': 'image/x-icon', '.json': 'application/json', '.wav': 'audio/wav', '.m4a': 'audio/mp4' };

/** Serves the web build the way a single-page app needs it. */
function serve(root) {
  const server = http.createServer((request, response) => {
    let file = path.join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

/** Browsers have no system font size, so larger text is written into the style rules. */
const growText = (scale) => `
  const insert = CSSStyleSheet.prototype.insertRule;
  CSSStyleSheet.prototype.insertRule = function (rule, index) {
    return insert.call(this, rule.replace(/(font-size|line-height):([\\d.]+)px/g, (_, name, size) => name + ':' + size * ${scale} + 'px'), index);
  };`;

class Game {
  constructor(page, language) {
    this.page = page;
    this.language = language;
    this.problems = new Set();
  }

  static async open(browser, url, { width, height, language, fontScale = 1, scale = 1, save, date }) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: LOCALES[language] });
    const page = await context.newPage();
    if (date) await page.clock.install({ time: new Date(date) });
    // A development build looks for its dev server and reloads the page while there is none.
    await page.routeWebSocket(/.*/, () => {});
    const game = new Game(page, language);
    page.on('pageerror', (error) => game.problems.add(`page error: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') game.problems.add(`console: ${message.text().slice(0, 200)}`);
    });
    await page.addInitScript({ path: path.join(__dirname, 'eyes.js') });
    if (save) {
      const [key, value] = [SAVE_KEY, save].map((part) => JSON.stringify(part));
      await page.addInitScript({ content: `if (localStorage.getItem(${key}) === null) localStorage.setItem(${key}, ${value});` });
    }
    if (fontScale !== 1) await page.addInitScript({ content: growText(fontScale) });
    await page.goto(url);
    await game.see('play');
    return game;
  }

  see(...ids) {
    return this.page.waitForFunction((wanted) => wanted.find((id) => window.eyes?.byId(id)), ids, { polling: 'raf', timeout: 6_000 }).then((handle) => handle.jsonValue());
  }

  async press(id) {
    await this.see(id);
    await this.page.evaluate((target) => window.eyes.press(target), id);
  }

  text(id) {
    return this.page.evaluate((target) => window.eyes.text(target), id);
  }

  /** How many of these are on the screen. */
  count(id) {
    return this.page.evaluate((target) => document.querySelectorAll(`[data-testid="${target}"]`).length, id);
  }

  async audit(where) {
    // Some texts are measured first and then drawn a little smaller.
    await this.page.evaluate(() => window.eyes.frame().then(window.eyes.frame));
    for (const problem of await this.page.evaluate((name) => window.eyes.audit(name), where)) this.problems.add(problem);
  }

  async save() {
    const raw = await this.page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
    return raw === null ? null : parseSave(raw);
  }

  /** What the screen must show for this person, derived from the evidence alone. */
  expected(person, pack) {
    const translator = createTranslator(this.language, pack.id);
    const { content, date, number, say, t } = translator;
    const fields = {};
    for (const [doc, values] of Object.entries(person.evidence.documents)) {
      for (const [field, value] of Object.entries(values)) {
        fields[`${doc}-${field}`] = formatValue(translator, fieldOf(pack, doc, field), value);
      }
    }
    return {
      today: t('desk.today', { date: date(person.evidence.world.today) }),
      mood: content(`mood.${person.mood}`),
      fields,
      items: (eventOf(pack, person)?.hides.bag ? [] : [...person.evidence.items])
        .sort((a, b) => Number(a.hidden) - Number(b.hidden))
        .map(({ itemId, qty, hidden }) => {
          const item = pack.items.find(({ id }) => id === itemId);
          const amount = `${t('desk.item.qty', { n: qty })} · ${t('desk.item.value', { n: number(item.value) })}`;
          return { hidden, details: `${content(`item.${itemId}.name`)}${amount}${content(`tag.${item.tags[0]}`)}` };
        }),
      answers: Object.fromEntries(Object.entries(person.answers).map(([id, line]) => [id, `${id === 'companion' ? person.companion.name : ''}${say(line)}`])),
      tells: Object.fromEntries(Object.entries(person.tells).map(([id, tell]) => [id, content(tell)])),
    };
  }

  /** Inspects the person on the desk and proves that the screen shows all the evidence. */
  async inspect() {
    await this.see('tab-docs');
    const { shift } = await this.save();
    const person = currentCase(shift);
    const pack = airportOf(shift.packId);
    const { content } = createTranslator(this.language, pack.id);
    const starts = person.event !== null && shift.cases[shift.index - 1]?.event !== person.event;
    const notices = [...(starts ? [`event.${person.event}.text`] : []), ...(person.order ? [`order.${person.order.id}.note`] : [])];
    if (shift.retriedCase !== shift.index) {
      for (const key of notices) {
        await this.see('notice');
        await this.audit(key);
        expect(await this.text('notice-text')).toBe(content(key));
        await this.press('notice-ok');
      }
    }
    expect(await this.count('notice')).toBe(0);
    expect(await this.count('companion')).toBe(person.companion ? 1 : 0);
    expect(await this.count('wish')).toBe(person.order ? 1 : 0);
    const { seen, problems } = await this.page.evaluate(() => window.eyes.inspect());
    for (const problem of problems) this.problems.add(problem);
    expect(seen).toEqual(this.expected(person, pack));
    return person;
  }
}

/** A browser and a web server for one test file. */
function openArcade(build = 'dist-e2e') {
  let browser;
  let site;
  beforeAll(async () => {
    // The presses of the tests come from code, which does not count as touching the page.
    browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
    site = await serve(path.join(__dirname, '..', build));
  });
  afterAll(async () => {
    await browser?.close();
    site?.server.close();
  });
  return { open: (options) => Game.open(browser, site.url, options), url: () => site.url };
}

const right = (person) => person.truth.decision;

/** Plays the open day. The hooks can do something special before and after a decision. */
async function playShift(game, options) {
  await game.see('start-shift');
  await game.audit('briefing');
  await game.press('start-shift');
  await playCases(game, 'summary-title', options);
  await game.audit('summary');
  const { mistakes } = (await game.save()).career.lastSummary;
  expect(await game.count('mistake')).toBe(mistakes.length);
}

/** Judges everybody of the running shift until the screen with `end` appears. */
async function playCases(game, end, { decide = right, before = async () => {}, after = async () => {} } = {}) {
  const { shift: running } = await game.save();
  for (let index = running.index; index < running.cases.length; index += 1) {
    const person = await game.inspect();
    const { shift } = await game.save();
    expect(shift.index).toBe(index);
    await before(index, person);
    await game.press(`decide-${decide(person, index, shift)}`);
    await after(index, person);
    if ((await game.see('next', 'accept')) === 'accept') {
      await game.press('accept');
      await game.see('next');
    }
    await game.audit('result');
    await game.press('next');
    if ((await game.see('tab-docs', end)) === end) break;
  }
}

module.exports = { openArcade, playCases, playShift, right };

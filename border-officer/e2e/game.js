const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const { pack } = require('@/content');
const { currentCase } = require('@/engine');
const { createTranslator } = require('@/i18n');
const { fieldFormat, formatValue } = require('@/i18n/formatValue');
const { SAVE_KEY } = require('@/state/gameStore');
const { parseSave } = require('@/state/save');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.ico': 'image/x-icon', '.json': 'application/json' };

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
    this.translator = createTranslator(language);
    this.problems = new Set();
  }

  static async open(browser, url, { width, height, language, fontScale = 1 }) {
    const context = await browser.newContext({ viewport: { width, height }, locale: language === 'tr' ? 'tr-TR' : 'en-US' });
    const page = await context.newPage();
    // A development build looks for its dev server and reloads the page while there is none.
    await page.routeWebSocket(/.*/, () => {});
    const game = new Game(page, language);
    page.on('pageerror', (error) => game.problems.add(`page error: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') game.problems.add(`console: ${message.text().slice(0, 200)}`);
    });
    await page.addInitScript({ path: path.join(__dirname, 'eyes.js') });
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

  async audit(where) {
    for (const problem of await this.page.evaluate((name) => window.eyes.audit(name), where)) this.problems.add(problem);
  }

  async save() {
    const raw = await this.page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
    return raw === null ? null : parseSave(pack, raw);
  }

  /** What the screen must show for this person, derived from the evidence alone. */
  expected(person) {
    const { translator } = this;
    const { content, date, number, say, t } = translator;
    const fields = {};
    for (const [doc, values] of Object.entries(person.evidence.documents)) {
      for (const [field, value] of Object.entries(values)) {
        fields[`${doc}-${field}`] = formatValue(translator, fieldFormat(pack, doc, field), field, value);
      }
    }
    return {
      today: t('desk.today', { date: date(person.evidence.world.today) }),
      mood: content(`mood.${person.mood}`),
      fields,
      items: [...person.evidence.items]
        .sort((a, b) => Number(a.hidden) - Number(b.hidden))
        .map(({ itemId, qty, hidden }) => {
          const item = pack.items.find(({ id }) => id === itemId);
          const amount = `${t('desk.item.qty', { n: qty })} · ${t('desk.item.value', { n: number(item.value) })}`;
          return { hidden, details: `${content(`item.${itemId}.name`)}${amount}${content(`tag.${item.tags[0]}`)}` };
        }),
      answers: Object.fromEntries(Object.entries(person.answers).map(([id, line]) => [id, say(line)])),
    };
  }

  /** Inspects the person on the desk and proves that the screen shows all the evidence. */
  async inspect() {
    await this.see('tab-docs');
    const person = currentCase((await this.save()).shift);
    const { seen, problems } = await this.page.evaluate(() => window.eyes.inspect());
    for (const problem of problems) this.problems.add(problem);
    expect(seen).toEqual(this.expected(person));
    return person;
  }
}

module.exports = { Game, serve };

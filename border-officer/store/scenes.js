/** The moments of the game that the store pages show, and the look they share. */
const { readFileSync } = require('node:fs');
const path = require('node:path');

const { airportOf } = require('@/content/airports');
const { availableDecisions, currentCase, newCareer, newProfile, reduceShift, solve, startShift } = require('@/engine');
const { DEFAULT_SETTINGS, newSave, serializeSave } = require('@/state/save');

const { playCases } = require('../e2e/game');

const home = airportOf('border-officer');
const polar = airportOf('polar');
const root = path.join(__dirname, '..');

// ── Scenes: a save that opens on the right day, and the way to the screen ──

const HOUR = '2027-01-05T10:00:00';
const everything = (pack) => ({ decorations: pack.decorations.map(({ id }) => id), stories: Object.fromEntries(pack.stories.map(({ id }) => [id, true])) });
const homeCareer = { ...newCareer(home, 7), day: 18, money: 900, reputation: 88, guideDone: true };

function saveOf(language, pack, career, shift = null, extra = {}) {
  return serializeSave({
    ...newSave(77),
    airport: pack.id,
    career: { ...newCareer(pack, 77), guideDone: true, ...career },
    careers: pack === home ? {} : { [home.id]: homeCareer },
    shift,
    settings: { ...DEFAULT_SETTINGS, language, sound: false, music: false },
    ageGroup: 'adult',
    ...extra,
  });
}

/** Looks through the days until somebody fits, and stops the shift in front of this person. */
function meet(pack, fits, [from, to], extra = {}) {
  for (let day = from; day <= to; day += 1) {
    for (let seed = 77; seed < 117; seed += 1) {
      const career = { ...newCareer(pack, seed), day, reputation: 80, money: 900, guideDone: true, ...extra };
      let shift = startShift(pack, career);
      while (shift.phase !== 'finished') {
        const person = currentCase(shift);
        if (!person.order && !person.event && fits(person, shift)) return { career, shift };
        shift = reduceShift(pack, shift, { type: 'decide', decision: person.truth.decision, elapsedMs: 20_000 });
        shift = reduceShift(pack, shift, { type: 'next' });
      }
    }
  }
  throw new Error('Nobody fits this picture');
}

const broke = (rule) => (person) => person.truth.brokenRules.length === 1 && person.truth.brokenRules[0] === rule && !person.storyId;
const liar = (person) => !person.storyId && !person.companion && solve(home, person.evidence, person.rules).findings.some(({ clues }) => clues.some(({ kind }) => kind === 'answer'));

const toDesk = async (game) => {
  await game.press('play');
  await game.see('tab-docs');
};
const tapEverything = async (game) => {
  const ids = await game.page.evaluate(`[...document.querySelectorAll('[data-testid^="item-"]')].map((node) => node.dataset.testid).filter((id) => id !== 'item-details')`);
  for (const id of ids) await game.press(id);
};
/** The question that this person of the first airport did not answer honestly. */
const lieOf = (person) => solve(home, person.evidence, person.rules).findings.flatMap(({ clues }) => clues).find(({ kind }) => kind === 'answer').question;

const upgraded = { upgrades: { xray: 2, scanner: 1, dog: 1 } };
const forged = meet(home, (person) => broke('forged_seal')(person) && !person.companion, [11, 13]);
const smuggler = meet(home, (person) => broke('prohibited')(person) && person.evidence.items.length >= 5, [5, 9], upgraded);
// Right several times in a row, and behind bars in the end.
const caught = meet(home, (person, shift) => liar(person) && person.truth.decision === 'detain' && shift.index >= 3, [9, 13]);
const penguin = meet(polar, ({ storyId }) => storyId === 'tuxedo', [1, 15]);

const scenes = {
  docs: [(language) => saveOf(language, home, forged.career, forged.shift), async (game) => {
    await toDesk(game);
    await game.press('seal');
  }],
  bag: [(language) => saveOf(language, home, smuggler.career, smuggler.shift), async (game) => {
    await toDesk(game);
    await game.press('tab-bag');
    await tapEverything(game);
    await game.press(`item-${currentCase(smuggler.shift).evidence.items.find(({ itemId }) => home.items.find(({ id }) => id === itemId).tags.includes('prohibited')).itemId}`);
  }],
  talk: [(language) => saveOf(language, home, caught.career, caught.shift), async (game) => {
    await toDesk(game);
    const lie = lieOf(currentCase(caught.shift));
    await game.press('tab-talk');
    await game.press(`ask-${lie}`);
    await game.press(`press-${lie}`);
  }],
  result: [(language) => saveOf(language, home, caught.career, caught.shift), async (game) => {
    await toDesk(game);
    await game.press(`decide-${currentCase(caught.shift).truth.decision}`);
    await game.see('next');
  }],
  polar: [(language) => saveOf(language, polar, penguin.career, penguin.shift), async (game) => {
    await toDesk(game);
    await game.press('tab-talk');
    await game.press('ask-contents');
  }],
  daily: [(language) => saveOf(language, home, { day: 12, money: 900, reputation: 84 }), async (game) => {
    await game.press('menu-daily');
    await game.press('start-daily');
    const wrong = (person, _index, shift) => availableDecisions(home, shift.day).find((id) => id !== person.truth.decision);
    await playCases(game, 'daily-result', { decide: (person, index, shift) => (index === 5 ? wrong(person, index, shift) : person.truth.decision) });
  }],
  office: [(language) => saveOf(language, home, { day: 17, money: 2_300, paints: ['mint'], ...everything(home) }, null, { profile: { ...newProfile(), trophies: ['globe', 'medal'] } }), async (game) => {
    await game.press('menu-upgrades');
    await game.press('part-office');
  }],
};

// ── Look ──

// Android's own font. The computer that takes the pictures may not have it.
const font = (subset) => readFileSync(path.join(root, 'node_modules/@fontsource-variable/roboto/files', `roboto-${subset}-wght-normal.woff2`)).toString('base64');
const FONT = `
  @font-face { font-family: Roboto; font-weight: 100 900; src: url(data:font/woff2;base64,${font('latin-ext')}) format('woff2'); }
  @font-face { font-family: Roboto; font-weight: 100 900; src: url(data:font/woff2;base64,${font('latin')}) format('woff2'); unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }`;
const withAndroidFont = (page) => page.addStyleTag({ content: `${FONT} * { font-family: Roboto, sans-serif !important; }` });

const colors = { docs: '#5A45E8', bag: '#16204A', talk: '#C2447E', result: '#14A37F', polar: '#1E8FD6', daily: '#D96A12', office: '#4635C4' };
const suitcase = readFileSync(path.join(root, 'assets/images/splash-icon.png')).toString('base64');


module.exports = { caught, colors, FONT, home, HOUR, lieOf, penguin, polar, root, saveOf, scenes, smuggler, suitcase, withAndroidFont };

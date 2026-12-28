const path = require('node:path');

const { pack } = require('@/content');
const { availableDecisions, nextUpgradeCost } = require('@/engine');

const { Game, serve } = require('./game');

// Installed on demand (see README.md), so it is not a dependency of the game.
const { chromium } = require('playwright');

const screens = [
  { language: 'tr', width: 320, height: 568 },
  { language: 'en', width: 320, height: 568 },
  { language: 'tr', width: 360, height: 640 },
  { language: 'en', width: 412, height: 915 },
  // The largest system font that the game follows.
  { language: 'tr', width: 360, height: 640, fontScale: 1.3 },
];

let browser;
let site;
beforeAll(async () => {
  site = await serve(path.join(__dirname, '..', 'dist-e2e'));
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  site?.server.close();
});

const right = (person) => person.truth.decision;

/** Plays the open day. The hooks can do something special before and after a decision. */
async function playShift(game, { decide = right, before = async () => {}, after = async () => {} } = {}) {
  await game.see('start-shift');
  await game.audit('briefing');
  await game.press('start-shift');
  for (let index = 0; index < pack.economy.casesPerShift; index += 1) {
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
    if ((await game.see('tab-docs', 'summary-title')) === 'summary-title') break;
  }
  await game.audit('summary');
}

/** Any decision that is open today and wrong. */
const wrong = (person, _index, shift) => availableDecisions(pack, shift.day).find((id) => id !== person.truth.decision);

test.concurrent.each(screens)('fifteen days in $language at $width × $height', async (screen) => {
  const game = await Game.open(browser, site.url, screen);
  const reload = async (...ids) => {
    const saved = await game.save();
    await game.page.goto(site.url);
    await game.press('play');
    await game.see(...ids);
    expect(await game.save()).toEqual(saved);
  };

  await game.audit('menu');
  await game.press('menu-settings');
  await game.see('toggle-timer');
  await game.audit('settings');
  await game.press('back');
  await game.press('play');

  for (let day = 1; day <= pack.days.length; day += 1) {
    const before = await game.save();
    expect(before?.career.day ?? 1).toBe(day);

    if (day === 2) {
      // Lose the job once: the day starts again with other people and nothing is lost.
      await playShift(game, { decide: wrong });
      const failed = await game.save();
      expect(failed.career).toMatchObject({ day: 2, attempt: 1, money: before.career.money });
      await game.press('continue');
    }

    if (day === 3) {
      // One mistake, taken back with a second chance. The development web build simulates the ad.
      await playShift(game, {
        decide: (person, index, shift) => (index === 2 ? wrong(person, index, shift) : right(person)),
        after: async (index, person) => {
          if (index !== 2) return;
          await game.see('watch-second');
          await game.audit('second chance');
          await game.press('watch-second');
          await game.press(`decide-${right(person)}`);
          expect((await game.save()).shift.secondChancesUsed).toBe(1);
        },
      });
    } else if (day === 4) {
      // The app is killed at the desk and on the result screen, and a hint is used.
      await playShift(game, {
        before: async (index) => {
          if (index === 1) await reload('tab-docs');
          if (index === 2) {
            await game.press('hint');
            await game.see('watch-hint');
            await game.audit('hint');
            await game.press('watch-hint');
            await game.see('hint-text');
            await game.press('close-hint');
          }
        },
        after: async (index) => {
          if (index === 3) await reload('next');
        },
      });
    } else {
      await playShift(game);
    }

    const { career } = await game.save();
    expect(career.day).toBe(day + 1);
    expect(career.lastSummary).toMatchObject({ day, failed: false });

    if (day === 5) {
      await game.press('watch-double');
      await game.see('doubled');
      expect((await game.save()).career.money).toBe(career.money + career.lastSummary.earnings);
    }

    // Spend everything, so that every upgrade level is used on the way.
    await game.press('summary-upgrades');
    await game.see('level-dog');
    for (const { id } of pack.upgrades) {
      const now = (await game.save()).career;
      const cost = nextUpgradeCost(pack, now, id);
      if (cost !== null && cost <= now.money) {
        await game.press(`buy-${id}`);
        expect((await game.save()).career.money).toBe(now.money - cost);
      }
    }
    await game.audit('upgrades');
    await game.press('back');
    if (day === pack.days.length) await game.see('career-done');
    await game.press('continue');
  }

  // Overtime: the game goes on after the story.
  await playShift(game);
  expect((await game.save()).career).toMatchObject({ day: 17, stories: { diva: true, granny: true, inspector: true, magician: true, shadow: true } });

  expect([...game.problems]).toEqual([]);
  await game.page.context().close();
});

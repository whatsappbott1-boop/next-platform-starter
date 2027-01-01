const { pack } = require('@/content');
const { availableDecisions, nextUpgradeCost } = require('@/engine');

const { openArcade, playShift, right } = require('./game');

const arcade = openArcade();

const screens = [
  // With every animation. The others play the same game with less motion, which is quicker.
  { language: 'tr', width: 320, height: 568, calm: false },
  { language: 'de', width: 320, height: 568 },
  { language: 'es', width: 360, height: 640 },
  { language: 'en', width: 412, height: 915 },
  // The largest system font that the game follows.
  { language: 'tr', width: 360, height: 640, fontScale: 1.3 },
  { language: 'de', width: 360, height: 640, fontScale: 1.3 },
  // Two columns. Large screens may turn the game sideways, whatever it asks for.
  { language: 'en', width: 800, height: 1280 },
  { language: 'es', width: 1280, height: 800 },
];

/** Any decision that is open today and wrong. */
const wrong = (person, _index, shift) => availableDecisions(pack, shift.day).find((id) => id !== person.truth.decision);

test.concurrent.each(screens)('fifteen days in $language at $width × $height', async (screen) => {
  const game = await arcade.open(screen);
  const reload = async (...ids) => {
    // Opening the game can set the goal of the week. Everything else stays as it was.
    const withoutGoal = async () => {
      const { profile, ...rest } = await game.save();
      return { ...rest, profile: { ...profile, week: null } };
    };
    const saved = await withoutGoal();
    await game.page.goto(arcade.url());
    await game.press('play');
    await game.see(...ids);
    expect(await withoutGoal()).toEqual(saved);
  };

  await game.audit('menu');
  await game.press('menu-settings');
  await game.see('toggle-timer');
  await game.audit('settings');
  await game.press('privacy-policy');
  await game.see('privacy');
  await game.audit('privacy');
  await game.press('back');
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
      // Before the first ad could be prepared, and never again.
      await game.see('age-next');
      expect(before.ageGroup).toBeNull();
      for (const key of ['2', '9', '9', '9']) await game.press(`age-${key}`);
      await game.audit('impossible year');
      for (const key of ['delete', 'delete', 'delete', 'delete', '1', '9', '9', '0']) await game.press(`age-${key}`);
      await game.audit('age');
      await game.press('age-next');
      await game.see('start-shift');
      expect((await game.save()).ageGroup).toBe('adult');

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
    if (day === 6) {
      const { money } = (await game.save()).career;
      const [first] = pack.decorations;
      await game.press('part-office');
      await game.press(`decorate-${first.id}`);
      await game.see(`owned-${first.id}`);
      expect((await game.save()).career).toMatchObject({ money: money - first.cost, decorations: [first.id] });
      await game.audit('office');
      await game.press('part-gear');
    }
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
    if (day === 7) {
      // The menu now shows the office.
      await game.page.goto(arcade.url());
      await game.see('office');
      await game.audit('menu with office');
      await game.press('play');
    } else {
      await game.press('continue');
    }
  }

  expect((await game.save()).career).toMatchObject({ day: 16, stories: { diva: true, granny: true, inspector: true, magician: true, shadow: true } });
  expect([...game.problems]).toEqual([]);
  await game.page.context().close();
});

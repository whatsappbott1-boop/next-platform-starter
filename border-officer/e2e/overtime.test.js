const { pack } = require('@/content');
const { newCareer } = require('@/engine');
const { DEFAULT_SETTINGS, newSave, serializeSave } = require('@/state/save');

const { openArcade, playShift } = require('./game');

const arcade = openArcade();
const screens = [
  { language: 'tr', width: 320, height: 568 },
  { language: 'de', width: 320, height: 568 },
  { language: 'es', width: 360, height: 640, fontScale: 1.3 },
  { language: 'en', width: 412, height: 915 },
];

test.concurrent.each(screens)('every order of overtime in $language at $width × $height', async (screen) => {
  const first = pack.days.length + 1;
  const career = { ...newCareer(pack, 2024), day: first, money: 20_000, reputation: 80, guideDone: true };
  const settings = { ...DEFAULT_SETTINGS, language: screen.language };
  const game = await arcade.open({
    ...screen,
    // A player who said they are a child: rewards without ads, and no ad settings.
    save: serializeSave({ ...newSave(1), career, settings, ageGroup: 'child' }),
  });
  await game.press('menu-settings');
  await game.see('privacy-policy');
  expect(await game.count('buy-remove-ads')).toBe(0);
  await game.press('back');
  await game.press('menu-upgrades');
  await game.press('part-office');
  for (const { id } of pack.decorations) await game.press(`decorate-${id}`);
  await game.see(`owned-${pack.decorations.at(-1).id}`);
  await game.press('back');
  await game.press('play');
  for (let day = first; day < first + pack.circulars.length; day += 1) {
    await game.see('circular');
    await playShift(game);
    await game.press('watch-double');
    await game.see('doubled');
    expect((await game.save()).career).toMatchObject({ day: day + 1, lastSummary: { doubled: true, trustBonus: expect.any(Number) } });
    await game.press('continue');
  }
  await game.page.goto(arcade.url());
  await game.press('menu-upgrades');
  await game.press('part-office');
  await game.audit('full office');
  const { stories } = (await game.save()).career;
  const guests = pack.visits.filter(({ day }) => day < first + pack.circulars.length);
  expect(Object.keys(stories).sort()).toEqual(guests.map(({ story }) => story).sort());
  expect([...game.problems]).toEqual([]);
  await game.page.context().close();
});

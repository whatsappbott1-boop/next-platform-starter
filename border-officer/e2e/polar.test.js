const { pack: home } = require('@/content');
const { airportOf } = require('@/content/airports');
const { newCareer, nextUpgradeCost } = require('@/engine');
const { DEFAULT_SETTINGS, newSave, serializeSave } = require('@/state/save');

const { openArcade, playShift } = require('./game');

const polar = airportOf('polar');
const arcade = openArcade();
const screens = [
  { language: 'tr', width: 320, height: 568 },
  { language: 'de', width: 360, height: 640, fontScale: 1.3 },
  { language: 'es', width: 320, height: 568 },
  { language: 'en', width: 1280, height: 800 },
];

const homeCareer = { ...newCareer(home, 2024), day: home.days.length + 1, money: 777, reputation: 81, guideDone: true };
const saveOn = (language, extra = {}) =>
  serializeSave({ ...newSave(5), career: homeCareer, settings: { ...DEFAULT_SETTINGS, language }, ageGroup: 'adult', ...extra });

test.concurrent.each(screens)('fifteen days at the second airport in $language at $width × $height', async (screen) => {
  const game = await arcade.open({ ...screen, save: saveOn(screen.language) });
  await game.press('menu-airports');
  await game.audit('airports');
  await game.press('travel-polar');
  await game.see('here-polar', 'play');
  if (await game.count('here-polar')) await game.press('back');
  await game.press('play');
  for (let day = 1; day <= polar.days.length; day += 1) {
    if (day === 1) await game.see('news-arrival');
    expect((await game.save())?.career.day).toBe(day);
    await playShift(game);
    const { airport, career } = await game.save();
    expect(airport).toBe('polar');
    expect(career).toMatchObject({ day: day + 1, lastSummary: { day, failed: false, correct: 8 } });
    await game.press('summary-upgrades');
    for (const { id } of polar.upgrades) {
      const now = (await game.save()).career;
      const cost = nextUpgradeCost(polar, now, id);
      if (cost !== null && cost <= now.money) await game.press(`buy-${id}`);
    }
    await game.audit('upgrades');
    await game.press('back');
    if (day === polar.days.length) await game.see('career-done');
    await game.press('continue');
  }
  const { career, careers } = await game.save();
  expect(career.stories).toEqual(Object.fromEntries(polar.stories.map(({ id }) => [id, true])));
  // The first airport waits exactly as it was left.
  expect(careers[home.id]).toEqual(homeCareer);
  expect([...game.problems]).toEqual([]);
  await game.page.context().close();
});

test.concurrent.each(screens.slice(0, 3))('every order of polar overtime in $language at $width × $height', async (screen) => {
  const first = polar.days.length + 1;
  const career = { ...newCareer(polar, 99), day: first, money: 500, reputation: 80, guideDone: true };
  const game = await arcade.open({ ...screen, save: saveOn(screen.language, { airport: 'polar', career, careers: { [home.id]: homeCareer } }) });
  await game.press('play');
  for (let day = first; day < first + polar.circulars.length; day += 1) {
    await game.see('circular');
    await playShift(game);
    expect((await game.save()).career.day).toBe(day + 1);
    await game.press('continue');
  }
  await game.see('start-shift');
  expect([...game.problems]).toEqual([]);
  await game.page.context().close();
});

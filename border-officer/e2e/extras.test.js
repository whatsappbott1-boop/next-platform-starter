const { pack } = require('@/content');
const { availableDecisions, newCareer } = require('@/engine');
const { DEFAULT_SETTINGS, newSave, serializeSave } = require('@/state/save');

const { openArcade, playCases, playShift, right } = require('./game');

const arcade = openArcade();
const screens = [
  { language: 'tr', width: 320, height: 568 },
  { language: 'de', width: 320, height: 568 },
  { language: 'es', width: 360, height: 640, fontScale: 1.3 },
  { language: 'en', width: 412, height: 915 },
  { language: 'en', width: 1280, height: 800 },
];

const wrong = (person, _index, shift) => availableDecisions(pack, shift.day).find((id) => id !== person.truth.decision);
const saveOn = (language, career, extra = {}) =>
  serializeSave({
    ...newSave(5),
    career: { ...newCareer(pack, 2024), guideDone: true, ...career },
    settings: { ...DEFAULT_SETTINGS, language },
    ageGroup: 'adult',
    ...extra,
  });

test.concurrent.each(screens)('the daily shift, a second look and the album in $language at $width × $height', async (screen) => {
  const game = await arcade.open({ ...screen, date: '2027-01-05T10:00:00', save: saveOn(screen.language, { day: 12, reputation: 70 }) });
  await game.audit('menu');
  // The career shift is interrupted, waits and goes on afterwards.
  await game.press('play');
  await game.press('start-shift');
  await game.inspect();
  await game.press('pause');
  await game.press('quit');
  await game.press('menu-daily');
  await game.see('start-daily');
  await game.audit('daily');
  await game.press('start-daily');
  expect((await game.save()).parked).toMatchObject({ mode: 'career', index: 0 });
  await playCases(game, 'daily-result', {
    decide: (person, index, shift) => (index % 3 === 1 ? wrong(person, index, shift) : right(person)),
    before: async (index) => {
      expect(await game.count('hint')).toBe(0);
      if (index !== 4) return;
      await game.page.goto(arcade.url());
      await game.press('menu-daily');
      await game.see('tab-docs');
    },
  });
  await game.audit('daily result');
  const { profile } = await game.save();
  expect(profile.daily).toMatchObject({ date: '2027-01-05', summary: { correct: 5, total: 8 } });
  expect(await game.count('mistake')).toBe(3);

  // Somebody from today again, with the evidence marked.
  await game.press('replay-4');
  await game.see('replay');
  expect(await game.text('replay-name')).toBe(profile.daily.summary.mistakes[1].name);
  await game.audit('replay');
  await game.press('back');
  await game.see('daily-result');
  await game.press('back');
  await game.see('play');
  // Only one try a day.
  await game.press('menu-daily');
  await game.see('daily-result');
  await game.press('back');

  await game.press('play');
  await game.see('tab-docs');
  await playCases(game, 'summary-title');
  await game.see('whats-new');
  await game.audit('summary');
  await game.press('summary-menu');

  await game.press('menu-album');
  await game.audit('album: people');
  for (const part of ['items', 'awards']) {
    await game.press(`part-${part}`);
    await game.audit(`album: ${part}`);
  }
  await game.see('goal');
  expect([...game.problems]).toEqual([]);
  await game.page.context().close();
});

test.concurrent.each(screens)('"are you sure?", difficulty and colors in $language at $width × $height', async (screen) => {
  const game = await arcade.open({ ...screen, save: saveOn(screen.language, { day: 10, money: 1_000 }) });
  await game.press('menu-settings');
  await game.press('difficulty-strict');
  await game.audit('settings');
  await game.press('back');
  await game.press('menu-upgrades');
  await game.press('part-office');
  await game.press('paint-mint');
  await game.press('paint-slate');
  await game.audit('colors');
  expect((await game.save()).career).toMatchObject({ wall: 'mint', floor: 'slate', paints: ['mint', 'slate'], money: 300 });
  await game.press('back');
  await game.press('play');
  let caught = 0;
  let offended = 0;
  await playShift(game, {
    before: async (_index, person) => {
      await game.press('tab-talk');
      const question = Object.keys(person.answers).find((id) => ['origin', 'purpose', 'stay', 'contents'].includes(id) && person.tells[id]) ?? 'contents';
      await game.press(`ask-${question}`);
      const before = (await game.save()).shift;
      await game.press(`press-${question}`);
      const outcome = await game.see('press-caught', 'press-offended');
      const after = (await game.save()).shift;
      if (outcome === 'press-caught') caught += 1;
      else offended += 1;
      expect(after.reputation - before.reputation).toBe(outcome === 'press-caught' ? Math.min(1, 100 - before.reputation) : -3);
      // One question for each person.
      expect(await game.count(`press-${question}`)).toBe(0);
      await game.audit('pressed');
    },
  });
  expect(caught + offended).toBe(8);
  expect((await game.save()).career.lastSummary.day).toBe(10);
  expect([...game.problems]).toEqual([]);
  await game.page.context().close();
});

test.concurrent.each([
  { ...screens[0], decide: right, ending: 'best' },
  { ...screens[1], decide: (person, index, shift) => (person.order && !person.order.right ? person.order.wants : right(person, index, shift)), ending: 'bad' },
])('the last days and the "$ending" ending in $language', async ({ decide, ending, ...screen }) => {
  const stories = Object.fromEntries(['diva', 'granny', 'inspector', 'magician', 'shadow'].map((id) => [id, true]));
  const game = await arcade.open({ ...screen, save: saveOn(screen.language, { day: 26, reputation: 90, stories }) });
  await game.press('play');
  for (let day = 26; day <= 30; day += 1) {
    const news = pack.news.find((entry) => entry.day === day);
    if (news) await game.see(`news-${news.id}`);
    await playShift(game, { decide });
    expect((await game.save()).career.day).toBe(day + 1);
    if (day === 30) await game.see(`ending-${ending}`);
    await game.press('continue');
  }
  // The morning after brings the last mail.
  await game.audit('day 31');
  const { career } = await game.save();
  expect(career.stories.courier).toBe(ending === 'best');
  expect([...game.problems]).toEqual([]);
  await game.page.context().close();
});

const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');

const { languages } = require('@/i18n/languages');

const captions = require('./captions.json');

const read = (...file) => readFileSync(path.join(__dirname, ...file), 'utf8').trim();
const locales = Object.keys(captions);

test('there is a page in every language of the game', () => {
  expect(locales.map((locale) => captions[locale].language).sort()).toEqual(languages.map(({ id }) => id).sort());
});

test.each(locales)('%s keeps to the limits of Google Play', (locale) => {
  for (const [name, limit] of Object.entries({ title: 30, short_description: 80, full_description: 4_000 })) {
    const text = read('android', locale, `${name}.txt`);
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(limit);
  }
  // No emoji, prices or rankings in the name.
  expect(read('android', locale, 'title.txt')).toMatch(/^[\p{L}' ’:¿?]+$/u);
  // The same moments are shown in every language.
  expect(Object.keys(captions[locale].shots)).toEqual(Object.keys(captions['en-US'].shots));
  expect(existsSync(path.join(__dirname, 'android', locale, 'images/featureGraphic.jpg'))).toBe(true);
});

test.each(locales)('%s keeps to the limits of the App Store', (locale) => {
  const folder = locale === 'tr-TR' ? 'tr' : locale;
  expect(read('ios', folder, 'subtitle.txt').length).toBeLessThanOrEqual(30);
  expect(read('ios', folder, 'keywords.txt').length).toBeLessThanOrEqual(100);
});

import { partsInUse, policyFor } from '../privacy';

const nothing = partsInUse('', { android: '', ios: '' });
const everything = partsInUse('help@example.com', { android: 'remove_ads', ios: '' });

it.each(['tr', 'en', 'de', 'es'] as const)('says the same in every language (%s)', (id) => {
  const turkish = policyFor('tr', everything);
  const policy = policyFor(id, everything);
  expect(policy.sections.map(({ only, text }) => [only, text.length])).toEqual(turkish.sections.map(({ only, text }) => [only, text.length]));
  for (const { title, text } of policy.sections) for (const line of [title, ...text]) expect(line.trim().length).toBeGreaterThan(2);
});

it('speaks of purchases and reports only when the game has them', () => {
  expect(nothing).toEqual({ shop: false, report: false });
  expect(everything).toEqual({ shop: true, report: true });
  const titles = policyFor('en', nothing).sections.map(({ title }) => title);
  expect(titles).toEqual(['The short version', 'What stays on your phone', 'Backup', 'Ads', 'Children', 'Questions']);
  expect(policyFor('en', everything).sections).toHaveLength(titles.length + 2);
});

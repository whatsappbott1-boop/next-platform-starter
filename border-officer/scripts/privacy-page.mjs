// Writes the privacy policy as one web page, ready to be hosted. Usage: npm run privacy
import { mkdirSync, writeFileSync } from 'node:fs';

import { LEGAL } from '../src/config/legal.ts';
import { REMOVE_ADS_PRODUCT_ID } from '../src/config/shop.ts';
import { partsInUse, policyFor } from '../src/content/privacy.ts';

const escape = (text) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const languages = [
  { id: 'tr', label: 'Türkçe', name: 'Gümrük Memuru' },
  { id: 'en', label: 'English', name: 'Border Officer' },
  { id: 'de', label: 'Deutsch', name: 'Zollkontrolle' },
  { id: 'es', label: 'Español', name: 'En la aduana' },
];

const article = ({ id, name, policy }) => `
<article lang="${id}" id="${id}">
<h1>${escape(`${name}: ${policy.title}`)}</h1>
${policy.sections
  .map(({ title, text }) => `<h2>${escape(title)}</h2>\n${text.map((paragraph) => `<p>${escape(paragraph)}</p>`).join('\n')}`)
  .join('\n')}
<p>${[
  [policy.developer, LEGAL.developer],
  [policy.contact, LEGAL.contact],
  [policy.updated, LEGAL.updated],
]
  .map(([label, value]) => escape(`${label}: ${value || policy.missing}`))
  .join('<br>\n')}</p>
</article>`;

const parts = partsInUse(LEGAL.contact, REMOVE_ADS_PRODUCT_ID);
const articles = languages.map((language) => ({ ...language, policy: policyFor(language.id, parts) }));

const page = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${languages.map(({ name }) => name).join(' / ')}</title>
<style>
body { font: 17px/1.6 system-ui, sans-serif; color: #221c52; background: #f4f1ff; margin: 0; padding: 24px 16px; }
nav, article { max-width: 680px; margin: 0 auto 24px; }
article { background: #fff; border-radius: 16px; padding: 24px; }
h1 { font-size: 26px; line-height: 1.25; margin-top: 0; }
h2 { font-size: 19px; margin-bottom: 4px; }
p { margin: 8px 0; }
</style>
</head>
<body>
<nav>${languages.map(({ id, label }) => `<a href="#${id}">${label}</a>`).join(' · ')}</nav>
${articles.map(article).join('\n')}
</body>
</html>
`;

const folder = new URL('../legal/', import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL('privacy-policy.html', folder), page);
console.log('legal/privacy-policy.html');
if (!LEGAL.developer || !LEGAL.contact) console.log('Eksik: src/config/legal.ts içindeki developer ve contact.');

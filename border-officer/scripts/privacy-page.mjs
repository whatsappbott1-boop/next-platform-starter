// Writes the privacy policy as one web page, ready to be hosted. Usage: npm run privacy
import { mkdirSync, writeFileSync } from 'node:fs';

import { LEGAL } from '../src/config/legal.ts';
import { privacy } from '../src/content/privacy.ts';

const escape = (text) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const names = { tr: 'Gümrük Memuru', en: 'Border Officer' };

const article = ([language, policy]) => `
<article lang="${language}" id="${language}">
<h1>${escape(`${names[language]}: ${policy.title}`)}</h1>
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

const page = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${names.tr} / ${names.en}: ${privacy.tr.title}</title>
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
<nav><a href="#tr">Türkçe</a> · <a href="#en">English</a></nav>
${Object.entries(privacy).map(article).join('\n')}
</body>
</html>
`;

const folder = new URL('../legal/', import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL('privacy-policy.html', folder), page);
console.log('legal/privacy-policy.html');
if (!LEGAL.developer || !LEGAL.contact) console.log('Eksik: src/config/legal.ts içindeki developer ve contact.');

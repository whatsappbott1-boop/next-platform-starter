// Lists what still has to be replaced before the game can go into the store.
// Usage: npm run release:check   (fails while anything is open, so it is not part of the tests)
import { readFileSync } from 'node:fs';

import { LEGAL } from '../src/config/legal.ts';
import { REMOVE_ADS_PRODUCT_ID } from '../src/config/shop.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const GOOGLE_TEST_ACCOUNT = '3940256099942544';

const open = [
  [!LEGAL.developer, 'src/config/legal.ts: developer boş. Mağazada görünecek geliştirici adını yaz.'],
  [!LEGAL.contact, 'src/config/legal.ts: contact boş. Gizlilik soruları için herkese açık bir e-posta yaz.'],
  [!/^https:\/\//.test(LEGAL.policyUrl), 'src/config/legal.ts: policyUrl boş. Politikayı bir adreste yayınla (npm run privacy).'],
  [read('app.config.ts').includes(GOOGLE_TEST_ACCOUNT), 'app.config.ts: AdMob uygulama kimlikleri hâlâ Google’ın test kimlikleri.'],
  [read('src/config/ads.ts').includes(GOOGLE_TEST_ACCOUNT), 'src/config/ads.ts: ödüllü reklam birimi hâlâ Google’ın test birimi.'],
].flatMap(([missing, text]) => (missing ? [text] : []));

for (const text of open) console.log(`EKSİK  ${text}`);
console.log(open.length === 0 ? 'Yayın için değiştirilmesi gereken bir değer kalmadı.' : `${open.length} eksik var.`);
if (!REMOVE_ADS_PRODUCT_ID.android) console.log('BİLGİ  src/config/shop.ts: ürün kimliği boş, “Reklamsız” satışı kapalı. Kapalı yayınlamak sorun değil.');
process.exitCode = open.length === 0 ? 0 : 1;

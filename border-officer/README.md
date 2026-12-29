# Gümrük Memuru / Border Officer

Kurgusal bir havalimanında geçen, dikey ekranlı mobil karar oyunu. Soru hep aynı: *Bu yolcu yalan mı söylüyor?*

15 gün, 12 kural, 40 eşya, 12 yolcu tipi, 5 hikâye yolcusu. Sonrasında 12 farklı genelgeyle dönen fazla mesai. Türkçe ve İngilizce. Çevrimdışı çalışır, hesap istemez.

Expo SDK 58 · React Native 0.88 · TypeScript strict · Expo Router

- [Kurulum](#kurulum)
- [Telefonda çalıştırma](#telefonda-çalıştırma)
- [Testler](#testler)
- [AAB alma](#aab-alma)
- [Yayın listesi](#yayın-listesi)
- [Gerçek reklam kimlikleri](#gerçek-reklam-kimlikleri)
- [Reklamsız satın alımı bağlama](#reklamsız-satın-alımı-bağlama)
- [İçerik ekleme ve aynı motorla başka oyun yapma](#i̇çerik-ekleme-ve-aynı-motorla-başka-oyun-yapma)

Tasarım kararları: [DECISIONS.md](DECISIONS.md) · Plan: [PLAN.md](PLAN.md) · Eklenebilecekler: [FIKIRLER.md](FIKIRLER.md)

## Kurulum

Node.js 22.18 veya daha yeni bir 22 sürümü gerekir.

```bash
cd border-officer
npm install
npm run web        # en hızlı deneme: tarayıcıda açılır
```

Web sürümü yalnızca deneme içindir. Reklam izleme orada taklit edilir.

## Telefonda çalıştırma

Mağazadaki **Expo Go bu proje için uygun değil**: AdMob modülünü içermez ve SDK 58 geçişi sürerken telefonda SDK 57 bekler. Aşağıdaki iki yoldan birini kullan.

### Yol 1: Bilgisayarında derle

1. [Android Studio](https://developer.android.com/studio)'yu ve JDK 17'yi kur. `ANDROID_HOME` değişkenini Android SDK klasörüne ayarla.
2. Telefonda **Geliştirici seçenekleri → USB hata ayıklama**yı aç ve kabloyla bağla.
3. Çalıştır:

```bash
npx expo run:android --device                     # geliştirme sürümü
npx expo run:android --device --variant release   # gerçek hız, bilgisayarsız çalışır
```

İlk derleme uzun sürer. Yalnızca TypeScript değiştiğinde sonraki seferlerde `npx expo start` yeter.

### Yol 2: Android Studio kurmadan (EAS)

Ücretsiz bir [Expo hesabı](https://expo.dev/signup) gerekir.

```bash
npx eas-cli@latest login
npx eas-cli@latest init
```

`init` bir proje kimliği verir. Yapılandırma `app.config.ts` olduğu için kimliği elle ekle:

```ts
extra: { eas: { projectId: 'BURAYA-KİMLİK' } },
```

Sonra kurulabilir bir APK al. Bağlantısını telefonda açman yeter:

```bash
npx eas-cli@latest build --platform android --profile preview
```

## Testler

```bash
npm run check           # tip kontrolü + lint + testler
npm run verify:bundle   # üretim paketinde sahte mağaza olmadığını kanıtlar
```

1.000 rastgele yolcunun çözülebilir olduğunu ve tek doğru kararı bulunduğunu `src/content/__tests__/fairness.test.ts` denetler.

Tarayıcı testi gerçek arayüzde 15 günü baştan sona oynar. Yedi düzende koşar: iki dil, 320×568'den 412×915'e üç telefon boyutu, büyütülmüş yazı, dik ve yatay tablet. İkinci bir test, fazla mesainin 12 genelgesini oynar. Taşmayı, 48 dp dokunma alanını, kaydı ve ekrandaki bütün kanıtı denetler. Oyunun bağımlılığı olmadığı için bir kez kurman gerekir:

```bash
npm install --no-save playwright && npx playwright install chromium
npm run e2e
```

Bu denetimlerin hepsi GitHub'da da koşar: `border-officer/` altında bir şey değiştiren her gönderimde (`.github/workflows/border-officer.yml`). Android derlemesi orada yok; onu yayından önce elle al.

## AAB alma

Google Play, `.aab` dosyası ister. `app.config.ts` içindeki `APP_ID` ilk yüklemeden sonra değiştirilemez; önce ona karar ver.

### EAS ile (kolay yol)

Yukarıdaki `login` ve `init` adımlarından sonra:

```bash
npx eas-cli@latest build --platform android --profile production
```

EAS imza anahtarını oluşturur, saklar ve sürüm kodunu artırır. Biten derlemenin sayfasından `.aab` dosyasını indir.

### Bilgisayarında

1. Yükleme anahtarını bir kez oluştur. **Dosyayı ve parolayı yedekle, depoya koyma.**

   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```

2. Bilgilerini proje dışındaki `~/.gradle/gradle.properties` dosyasına yaz. Yol tam yol olmalı:

   ```properties
   BORDER_OFFICER_STORE_FILE=/tam/yol/upload.jks
   BORDER_OFFICER_STORE_PASSWORD=...
   BORDER_OFFICER_KEY_ALIAS=upload
   BORDER_OFFICER_KEY_PASSWORD=...
   ```

3. Derle:

   ```bash
   npx expo prebuild --platform android --clean
   cd android
   ./gradlew app:bundleRelease        # Windows: gradlew.bat app:bundleRelease
   ```

Sonuç: `android/app/build/outputs/bundle/release/app-release.aab`

**Yüklemeden önce yayın sürümünü telefonda aç:** `npx expo run:android --device --variant release`. Yayın derlemesi kodu küçültür; geliştirme sürümünde görünmeyen bir hata yalnızca burada çıkabilir. Bu projede bir kez çıktı ve düzeltildi (`app.config.ts`, `SHRINKER_RULES`). Paket yükselttiğinde yeniden dene.

İkinci adımı atlarsan paket Expo'nun deneme anahtarıyla imzalanır; Play bunu kabul etmez. Her yeni yüklemede `app.config.ts` içindeki `versionCode` değerini artır. `android/` klasörü üretilir, depoya girmez; elle değiştirme.

## Yayın listesi

```bash
npm run release:check   # hâlâ boş ya da test olan değerleri listeler
npm run privacy         # legal/privacy-policy.html dosyasını yazar
```

1. **Geliştirici adı ve e-posta.** `src/config/legal.ts` içine yaz. Oyundaki gizlilik politikasında görünürler.
2. **Gizlilik politikası adresi.** `npm run privacy` çalıştır, çıkan dosyayı herkese açık bir adrese koy (GitHub Pages olur). Adresi hem `policyUrl` alanına hem Play Console'a yaz. Play, politikanın [hem mağazada hem uygulama içinde](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) olmasını ister. Metni ben yazdım, bir hukukçu bakmadı; yayından önce oku.
3. **Kapalı test.** 13 Kasım 2023'ten sonra açılan kişisel Play hesapları, yayından önce en az [12 kişiyle 14 gün kesintisiz kapalı test](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) yapmak zorunda. En uzun iş bu; ilk AAB hazır olunca başlat.
4. **Hedef yaş.** Oyun çizgi film gibi göründüğü için Play, çocuklara da hitap ettiğini düşünebilir. Önerim: hedef kitle olarak **16-17 ve 18+** seç. Oyun, 3. günden önce doğum yılını tarafsız bir ekranla sorar; 16 yaşından küçüklere reklam hizmetini hiç başlatmaz. 13 yaş altını hedef seçersen [Aile Politikası](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en) devreye girer ve reklam tarafı yeniden ele alınmalıdır.
5. **Veri güvenliği formu.** Bize giden veri yok. AdMob'un topladıklarını beyan et: yaklaşık konum, uygulama etkileşimleri, tanılama verileri, cihaz kimlikleri. Güncel liste AdMob'un kendi belgesinde.
6. **Reklam kimlikleri.** Aşağıdaki bölüm.
7. **Telefonda son deneme.** Yayın sürümünü aç: ses, bir ödüllü reklam, onay formu, uygulamayı öldürüp geri dönme.

## Gerçek reklam kimlikleri

Projede yalnızca Google'ın herkese açık **test** kimlikleri var. Yayından hemen önce değiştir:

1. [AdMob](https://apps.admob.com)'da bir Android uygulaması ve bir **ödüllü** reklam birimi oluştur.
2. **Uygulama kimliği** (`~` içerir): `app.config.ts` → `ADMOB_APP_ID.android`
3. **Reklam birimi kimliği** (`/` içerir): `src/config/ads.ts` → `REWARDED_AD_UNIT_ID.android`
4. AdMob → **Privacy & messaging** bölümünde Avrupa (GDPR) mesajını oluştur ve yayımla. Yayımlamazsan onay formu hiç çıkmaz.
5. Yeniden derle. Uygulama kimliği yerel koda gömülür; `npx expo start` yetmez.

Gerçek kimliklerle kendi reklamına tıklama, hesabın kapanabilir. Telefonunu AdMob'da **test cihazı** olarak ekle.

Play Console'da ayrıca "reklam içerir" işaretini ve reklam kimliği (Advertising ID) beyanını doldur.

Akış: 3. günden önce doğum yılı sorulur. 16 yaşından küçükler için burada biter. Diğerleri için önce onay bilgisi alınır, gerekiyorsa form gösterilir, sonra SDK başlar ve reklam yüklenir. Onay gerektiren bölgelerde Ayarlar'da "Reklam gizlilik tercihleri" düğmesi çıkar.

## Reklamsız satın alımı bağlama

Arayüz hazır, ödeme bağlı değil. Üretim derlemesinde mağaza bölümü hiç görünmez.

1. `src/services/purchases/types.ts` içindeki `PurchaseService` arayüzünü gerçek bir satın alma kitaplığıyla uygula.
2. `src/services/purchases/index.ts` içinde `closedShop` yerine onu döndür.

Ekranlarda değişiklik gerekmez.

## İçerik ekleme ve aynı motorla başka oyun yapma

```
src/engine/    Saf TypeScript motor. Havalimanından haberi yok, dışarıdan hiçbir şey içe aktaramaz (lint kuralı).
src/content/   Bu oyunun verisi ve metinleri.
src/state/     Kayıt ve oyun deposu.
src/services/  Reklam, satın alma, ses, titreşim, yaş, depolama.
src/ui/        Çizimler ve bileşenler.
src/app/       Ekranlar.
```

**Eşya eklemek:** `src/content/items.ts` içine satır, `src/ui/art/itemShapes.ts` içine çizim, `src/content/text/tr.ts` ve `en.ts` içine `item.<id>.name` ve `item.<id>.inline`. İngilizcesi eksikse tip kontrolü, başka bir şey eksikse testler söyler.

**Kural eklemek:** `src/content/rules.ts` içine koşulu, `scenarios.ts` içine onu bozan en az bir senaryoyu, `days.ts` içine başladığı günü yaz. Adalet testi kuralın çözülebilir olduğunu denetler.

**Genelge eklemek:** `src/content/days.ts` içindeki `circulars` listesine satır, metinlere `circular.<id>.title` ve `.text`. Bir genelge kural askıya alabilir (`suspends`), bir kuralı öne çıkarabilir (`focus`), suçlu sayısını ya da ödemeyi değiştirebilir.

**Süs eklemek:** `src/content/decorations.ts` içine satır, `src/ui/art/Office.tsx` içine çizim, metinlere `decor.<id>.name` ve `.text`.

**Dikkat:** İçerik değişince `src/content/index.ts` içindeki `version` değerini artır. Yarım kalmış vardiyalar böylece başka yolcularla karışmaz.

**Başka oyun yapmak:** Yeni bir `ContentPack` yaz (belgeler, eşyalar, sorular, kurallar, senaryolar, günler) ve testinde `validateContent(pack)` çağır. Küçük çalışan örnek: `src/engine/__fixtures__/libraryGame.ts`, bir kütüphane iade masası.

İkon ve açılış görselleri koddan üretilir: `npm run assets`. Sesler ve müzik de öyle: `npm run audio` (müzik için ffmpeg gerekir).

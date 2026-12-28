# KARARLAR

Görevde açık bırakılan noktalarda ne seçtim ve neden. Değiştirmek istersen ilgili dosya yanında yazıyor.

## Proje

- **Alt klasör.** Depo kökünde bu oyunla ilgisi olmayan bir Next.js şablonu vardı. Ona dokunmadım; oyun bağımsız bir proje olarak `border-officer/` içinde.
- **Expo SDK 58.** npm'deki güncel kararlı sürüm. Resmi belge, geçiş döneminde telefondaki Expo Go için SDK 57 öneriyor. AdMob zaten Expo Go'da çalışmadığı ve kendi derlemeni gerektirdiği için 58'de kaldım.
- **Uygulama kimliği `com.cloudmere.borderofficer`.** Kurgusal havalimanının İngilizce adından geliyor. Mağazaya ilk yüklemeden sonra değiştirilemez (`app.config.ts`).
- **Yedekleme kapalı.** Android'in otomatik bulut yedeği kapalı. Ayarlar ekranındaki "yalnızca bu cihazda" cümlesi böylece doğru. Bedeli: telefon değişince ilerleme taşınmaz.

## Oyun kuralları

- **En ağır karar kazanır.** Birden çok kural bozulduysa sıra: Geçir < Ceza kes < El koy < Gözaltına al. Doğru kararın hep tek olmasını bu sağlıyor.
- **Kararlar kurallarla açılıyor.** İlk gün yalnızca "Geçir" ve "El koy" açık. Henüz hiçbir kuralın gerektirmediği karar kilitli görünür.
- **12 kural, 15 gün.** 8, 14 ve 15. günlerde yeni kural yok; öğrenilenler pekişiyor.
- **Suç, gerginlikten bağımsız çekiliyor.** Gergin masum ve sakin suçlu sık çıkar. Kural değerlendiricisi gerginliği hiç görmez (tip düzeyinde engelli). Görünüş, ülke ve yolcu tipi de suç olasılığını etkilemez; test bunu denetler.
- **Fotoğraf ve yüz karşılaştırma yok.** Görünüşe göre yargı oynatmamak için bilinçli olarak dışarıda bıraktım.
- **İnsanlar şeker renklerinde.** Gerçek bir etnik kökene benzemesinler diye.
- **Tarih 2042.** Gerçek bir takvimle karışmasın.

## Tempo ve ekonomi (`src/content/economy.ts`)

- **Süre baskısı yumuşak.** 20 saniyeye kadar tam hız primi, 40 saniyede sıfır. Süre bitince ceza yok. Ayarlardan kapatılabilir.
- **İtibar 60 ile başlar, 100 tavan.** Doğru +3; suçluyu kaçırmak −16, masumu cezalandırmak −20, yanlış yaptırım −10.
- **Kaybedilen gün.** Para ödemez, aynı gün başka yolcularla ve 50 itibarla yeniden başlar. Birikim ve geliştirmeler kalır.
- **Geliştirmeler yalnızca zaman kazandırır.** Hiçbir yolcu geliştirme istemez.
- **15. günden sonra fazla mesai.** Bütün kurallarla, tohumlu yeni yolcularla sürer.

## Gelir

- **Reklam ve onay formu 3. günden önce hiç devreye girmez.** SDK da o zamana kadar başlatılmaz.
- **İkinci şans, açıklamadan önce teklif edilir.** Yoksa doğru cevap görülmüş olurdu.
- **Her bekleme sınırlı.** Reklam 8 saniyede yüklenmezse oyun ödülsüz devam eder (`src/config/ads.ts`).
- **"Reklamsız" sürümde** ödüller reklam izlemeden verilir.
- **Sahte mağaza** yalnızca geliştirme derlemesinde var. `npm run verify:bundle` üretim paketinde bulunmadığını denetler.
- **Uygulama takip izni (iOS ATT) yok.** Öncelik Android. iOS yayınından önce eklenmeli.

## Teknik

- **İçerik kod değil, veri.** Kurallar küçük bir koşul diliyle yazılıyor (`all`, `any`, `not`, `compare`, `hasItem`, `ruleBroken`). Böylece motor, bir vakayı hem üretip hem bağımsız olarak çözebiliyor.
- **Kayıtta yolcular yok, tohum var.** Yolcular tohumdan yeniden kuruluyor. İçerik değişirse `pack.version` artırılmalı; yarım kalan vardiya o zaman baştan başlar, ilerleme kalır.
- **Okunamayan kayıt silinmez**, ayrı bir anahtara taşınır.
- **Ses yok, sistem yazı tipi var.** İkisi de telif ve boyut sorusu açıyordu; titreşim var.
- **Küçültücü kuralları.** Yayın sürümü ilk denemede açılışta çöktü: AdMob'un getirdiği eski WorkManager, adıyla oluşturduğu sınıfların kurucusunu yeni R8'de kaybediyordu. `app.config.ts` içindeki `SHRINKER_RULES` bunu korur; silme.
- **`npm audit` uyarıları duruyor.** `react-native-svg` ve jest'in alt paketlerinden geliyor; dışarıdan gelen SVG ya da CSS ayrıştırılırken önemli. Oyun yalnızca kendi çizimlerini kullanıyor. `npm audit fix --force` SVG paketini çok eski bir sürüme düşürür, çalıştırma.

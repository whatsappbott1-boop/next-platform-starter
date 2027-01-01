# KARARLAR

Görevde açık bırakılan noktalarda ne seçtim ve neden. Değiştirmek istersen ilgili dosya yanında yazıyor.

## Proje

- **Alt klasör.** Depo kökünde bu oyunla ilgisi olmayan bir Next.js şablonu vardı. Ona dokunmadım; oyun bağımsız bir proje olarak `border-officer/` içinde.
- **Expo SDK 58.** npm'deki güncel kararlı sürüm. Resmi belge, geçiş döneminde telefondaki Expo Go için SDK 57 öneriyor. AdMob zaten Expo Go'da çalışmadığı ve kendi derlemeni gerektirdiği için 58'de kaldım.
- **Uygulama kimliği `com.cloudmere.borderofficer`.** Kurgusal havalimanının İngilizce adından geliyor. Mağazaya ilk yüklemeden sonra değiştirilemez (`app.config.ts`).
- **Yalnızca oyun kaydı yedeklenir.** Android, kaydı oyuncunun kendi Google hesabına yedekler ve yeni telefona taşır. Reklam onayı gibi cihaza ait şeyler yedeğe girmez (`plugins/withGameBackup.js`). Sunucu hâlâ yok.

## Oyun kuralları

- **En ağır karar kazanır.** Birden çok kural bozulduysa sıra: Geçir < Ceza kes < El koy < Gözaltına al. Doğru kararın hep tek olmasını bu sağlıyor.
- **Kararlar kurallarla açılıyor.** İlk gün yalnızca "Geçir" ve "El koy" açık. Henüz hiçbir kuralın gerektirmediği karar kilitli görünür.
- **12 kural, 15 gün.** 8, 14 ve 15. günlerde yeni kural yok; öğrenilenler pekişiyor.
- **Gerginlik zayıf bir ipucu.** Suçlular biraz daha gergin, ama en sakin yolcuların yaklaşık %45'i suçlu, en gerginlerin dörtte biri masum. Kural değerlendiricisi gerginliği hiç görmez (tip düzeyinde engelli). Görünüş, ülke ve yolcu tipi suç olasılığını etkilemez; test bunu denetler.
- **Sorgu zorunlu.** Hiç soru sormayan oyuncu 7. günden sonra yolcuların yaklaşık dörtte birinde yanılır. Test bu oranın düşmesine izin vermez.
- **Tepkiler dürüstlerde de çıkar.** "Cevaptan önce durakladı" gibi bir tepki, yalanların üçte ikisinde, doğru cevapların sekizde birinde görünür. Doğru cevap çok daha fazla olduğundan tepki tek başına kanıt değildir.
- **İpucu cevabı söylemez.** Masanın temiz bir bölümünü gösterir ve bir yanlış kararı eler. "Geçir" kararını asla elemez, çünkü bu suçlu demek olurdu. Vardiyada iki tane; reklamsız sürümde de aynı sınır geçerli.
- **Replikler desteden çekilir.** Bir cümle, destedeki ötekiler söylenmeden geri gelmez.
- **Fotoğraf ve yüz karşılaştırma yok.** Görünüşe göre yargı oynatmamak için bilinçli olarak dışarıda bıraktım.
- **İnsanlar şeker renklerinde.** Gerçek bir etnik kökene benzemesinler diye.
- **Tarih 2042.** Gerçek bir takvimle karışmasın.

## Tempo ve ekonomi (`src/content/economy.ts`)

- **Süre baskısı yumuşak.** 20 saniyeye kadar tam hız primi, 40 saniyede sıfır. Süre bitince ceza yok. Ayarlardan kapatılabilir.
- **İtibar 60 ile başlar, 100 tavan.** Doğru +3, 8. günden sonra +2; suçluyu kaçırmak −18, masumu cezalandırmak −20, yanlış yaptırım −13. Vardiyayı 90 ve üstünde bitirmek %20 prim getirir.
- **Zorluk ölçülerek ayarlandı.** 40 günlük simülasyonda %90 isabetli oyuncu neredeyse hiç vardiya kaybetmez, %80 isabetli oyuncu 40 günde 3-4 kez kaybeder.
- **Kaybedilen gün.** Para ödemez, aynı gün başka yolcularla ve 45 itibarla yeniden başlar. Birikim ve geliştirmeler kalır.
- **Geliştirmeler yalnızca zaman kazandırır.** Hiçbir yolcu geliştirme istemez.
- **15. günden sonra fazla mesai.** Her gün bir genelge çıkar: bir kural askıya alınır, bir suç türü artar ya da ödeme değişir. 12 genelge bitmeden hiçbiri tekrarlanmaz. Beş hikâye yolcusu 17-25. günlerde döner ve ilk seferi hatırlar.
- **Günün vardiyası herkeste aynı.** Yolcular tarihten türetilir, sunucu yok. Kurallar 8. günün kuralları, zorluk hep aynı; yoksa sonuçlar karşılaştırılamazdı. Hep Bulutova'da geçer. Günde bir deneme, kaçırınca ceza yok.
- **Zorluk yolcuları değiştirmez.** Yalnızca hatanın bedeli, kazanç, süre primi ve ipucu sayısı değişir. Her düzeyde aynı adalet testi geçerli.
- **"Emin misiniz?" bilgi değil, ödül verir.** Yalan, ilk cevap belgeyle çelişince zaten bellidir. Üstüne gitmek yalancıyı bocalatır, 10 kredi ve 1 itibar kazandırır; dürüst yolcu alınır, 3 itibar gider. Yolcu başına bir kez. Çözülebilirlik buna bağlı değil.
- **Amir bazen haklıdır.** Dokuz isteğinden ikisi kurallarla aynı yönde; yoksa "amir ne derse tersi" bir ipucu olurdu. Yanlış isteğe uymak 40 kredi kazandırır, 10 itibar götürür; reddetmek 15 krediye mal olur. Doğru karar yine tektir.
- **Olayın sakladığı şey kimseye karşı kullanılmaz.** Elektrik kesilince bavul görünmez, ama bavula bakan kurallar da o yolcular için askıya alınır. Keçi formu yerse formla ilgili kurallar da düşer.
- **Son söz yolcunun.** Karardan sonra damga iner ve yolcu tepki verir. İkinci şans teklif edilirken tepki yoktur; yüzü cevabı ele verirdi. "Sıradaki yolcu" düğmesi hep hemen basılabilir.
- **Doğru kararların serisi prim kazandırır, bozulunca yalnızca sıfırlanır.** Üçüncü doğruda 2 kredi, yedinciden sonra 10. Vardiyadan vardiyaya sürer. Takvime bağlı değildir: bir gün oynamayan hiçbir şey kaybetmez. Geri alınan hata seriyi bozmaz. Günün vardiyasında yoktur; orada herkes aynı parayı kazanır.
- **Dolaylı cevap yalnızca söyleyiştir.** "27 Haziran'da dönüyorum" diyen yolcunun iddiası yine 13 gündür. Kim suçlu, ne kanıt, hepsi aynı kalır; test bunu denetler. Tarih hep aynı ay içindedir, takvim bilmek gerekmez. Mühürle verilen ülke, mühür kontrolünden sonraki gün başlar.
- **Bavuldaki eşyaya söylenen laf ipucu değildir.** Yasak eşyanın da sıradan eşyanın da sahibi konuşur, suçlu da masum da. Sözün içinde izin, beyan ya da belge geçmez.
- **Telefonda söylenenler belgelerin altında da durur.** Oyun hafıza testi değil, tutarlılık testi. Gerginlik cevabı orada yoktur, çünkü belgeyle karşılaştırılamaz.
- **Haftalık hedef kaçırılırsa bir şey olmaz.** Geri sayım yok, takvim serisi yok. Ödülü yalnızca görünüştür.
- **İkinci havalimanı ayrı bir kariyer.** 15. günden sonra açılır, parası ve geliştirmeleri kendine ait. Böylece ekonomi baştan dengeli kalır; aynı motor, aynı testler.
- **"İlerlemeyi sıfırla"** kariyerleri siler; albüm, başarımlar ve ödüller kalır.
- **Süsler hiçbir şeyi değiştirmez.** Geliştirmeler bitince para için bir hedef olsunlar diye varlar. Hatıralar satın alınmaz, doğru kararla kazanılır.

## Gelir

- **Reklam ve onay formu 3. günden önce hiç devreye girmez.** SDK da o zamana kadar başlatılmaz.
- **Yaş, ilk reklamdan önce sorulur.** Ekran neyin değişeceğini söylemez, hazır bir yıl önermez. Yalnızca yaş grubu saklanır, yıl değil. Sınır 16, çünkü çevrimiçi rıza yaşı bazı Avrupa ülkelerinde 16. Doğum günü belirsizse oyuncu küçük sayılır.
- **16 yaşından küçüklere reklam yok.** AdMob ve onay formu hiç başlatılmaz. Aynı ödülleri aynı sınırlarla bedava alırlar; oyunu eksik oynamasınlar.
- **İkinci şans, açıklamadan önce teklif edilir.** Yoksa doğru cevap görülmüş olurdu.
- **Her bekleme sınırlı.** Reklam 8 saniyede yüklenmezse oyun ödülsüz devam eder (`src/config/ads.ts`).
- **"Reklamsız" sürümde** ödüller reklam izlemeden verilir.
- **Sahte mağaza** yalnızca geliştirme derlemesinde var. `npm run verify:bundle` üretim paketinde bulunmadığını denetler.
- **Takip izni (iOS ATT) istenmez.** Bir kutucuk daha sormak yerine kişisel olmayan reklam gösterilir. Geliri biraz düşürür, oyunun "yalnızca sen istersen" sözünü korur.
- **Gerçek satın alma, ürün kimliği girilene kadar kapalı.** `expo-iap` 6.7.4 sürümüne sabitlendi; daha yenisi yalnızca birkaç günlüktü. Kitaplık oyunun geri kalanından tek dosyayla ayrılır (`createStore.native.ts`).
- **Mağaza yanıt vermezse son bilinen yanıt geçerli.** İnterneti olmayan oyuncu satın aldığını kaybetmez. İade ancak mağaza açıkça söylerse işlenir.

## Teknik

- **İçerik kod değil, veri.** Kurallar küçük bir koşul diliyle yazılıyor (`all`, `any`, `not`, `compare`, `hasItem`, `ruleBroken`). Böylece motor, bir vakayı hem üretip hem bağımsız olarak çözebiliyor.
- **Kayıtta yolcular yok, tohum var.** Yolcular tohumdan yeniden kuruluyor. İçerik değişirse `pack.version` artırılmalı; yarım kalan vardiya o zaman baştan başlar, ilerleme kalır.
- **Okunamayan kayıt silinmez**, ayrı bir anahtara taşınır.
- **Sesler ve müzik koddan üretilir.** Örnek kayıt yok, telif sorusu yok (`scripts/generate-audio.mjs`). Başka uygulamanın müziğini kesmez, sessiz moda uyar, arka planda susar. Mikrofon izni derlemeden çıkarıldı. Bilinen kısıt: `expo-audio` her oynatıcı için bir medya oturumu açıyor; oyun açıkken kulaklığın durdur düğmesi oyunun müziğini durdurur.
- **Yolcuların sesi uydurma bir dil.** Dört kişilik, koddan üretilmiş mırıltı. Gerçek seslendirme dört dilde kayıt ve boyut demekti. Ayarlarda ayrı kapatılır, çünkü en çabuk yoran ses budur. Sesi önceden kapatmış oyuncuda kapalı başlar.
- **Ses çalarlar konumlarını bildirmez.** expo-audio her ses için saniyede iki kez durum gönderir, ses sussa bile. Oyun bunu kullanmıyor, o yüzden aralık bir saat. Bellekte aynı anda en çok dört mırıltı durur.
- **Yüzün yalnızca hareket eden kısmı yeniden çizilir.** Göz kırpma ve ağız `Face` içinde kalır. Telefonda "hareketi azalt" açıksa hiç oynamaz.
- **Yazı tipi sistemden.** Boyut ve telif sorusu açmasın diye. Yalnızca mağaza görsellerini çeken betik Roboto'yu (OFL lisanslı) kullanır; uygulamaya girmez.
- **Uzun sözcük bölünmez, küçülür.** Almanca karar düğmeleri ve başlıklar sığmazsa yazı biraz küçülür; metin içindeki uzun adlar tireyle kırılır. Tarayıcı testi bölünen her sözcüğü bildirir.
- **Röntgende renk tek işaret değil.** Organik düz, plastik noktalı, metal çizgili.
- **Hata bildirimi oyuncunun kendi postasıyla.** Taslakta sürüm, sistem ve hatanın ilk satırları var; göndermek ona kalır. `legal.ts` içindeki e-posta boşken düğme yok.
- **iPhone sürümü GitHub'ın macOS makinesinde derlenir.** Burada Mac yok. Denetim simülatörde açıldığını kanıtlar, gerçek cihazı değil.
- **Hata ekranı oyundan bağımsız.** Beklenmeyen bir hatada beyaz sayfa yerine açıklama çıkar. "Bugünkü vardiyayı baştan başlat", bozuk bir vardiyanın oyunu açılmaz hâle getirmesini önler.
- **720 dp'den geniş ekranda iki sütun.** Büyük ekranlarda yeni Android sürümleri dikey kilidi dinlemeyebilir; yatay tablet de test ediliyor. Masada belgeler hep açık kalır.
- **Küçültücü kuralları.** Yayın sürümü ilk denemede açılışta çöktü: AdMob'un getirdiği eski WorkManager, adıyla oluşturduğu sınıfların kurucusunu yeni R8'de kaybediyordu. `app.config.ts` içindeki `SHRINKER_RULES` bunu korur; silme.
- **`npm audit` uyarıları duruyor.** `react-native-svg` ve jest'in alt paketlerinden geliyor; dışarıdan gelen SVG ya da CSS ayrıştırılırken önemli. Oyun yalnızca kendi çizimlerini kullanıyor. `npm audit fix --force` SVG paketini çok eski bir sürüme düşürür, çalıştırma.

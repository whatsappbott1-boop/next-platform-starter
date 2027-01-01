# PLAN — Gümrük Memuru / Border Officer

Hedef: 15 günlük, çevrimdışı, iki dilli, test edilmiş ilk sürüm. Android öncelikli, dikey ekran.

## Mimari

```
src/engine/    Saf TypeScript karar oyunu motoru. React, Expo ve oyun içeriği bilmez.
src/content/   Bu oyunun verisi: eşyalar, kurallar, yolcu tipleri, günler, hikâyeler, metinler.
src/state/     Motoru arayüze bağlayan depo (store) ve cihaz kaydı.
src/services/  Reklam, satın alma, titreşim, depolama arayüzleri ve uygulamaları.
src/ui/        SVG çizimler, tema, ortak bileşenler.
src/app/       Expo Router ekranları.
```

Bağımlılık yönü tek yönlü: `app → ui/state → services/content → engine`. Lint kuralı motorun dışarıdan
bir şey içe aktarmasını engeller.

## Çözülebilirlik nasıl garanti ediliyor

1. Üretici önce tutarlı, masum bir yolcu kurar.
2. Üzerine bildirimsel bir senaryo uygular ("ihlal" veya "yanıltıcı ipucu") ve hangi kuralı bozduğunu yazar.
3. Ayrı bir değerlendirici, yalnızca oyuncunun görebildiği kanıttan (`Evidence`) kuralları hesaplar.
4. Niyet ile değerlendirme aynı değilse test kırılır. 1.000 rastgele yolcu bu şekilde denetlenir.

## Adımlar

- [x] 1. Proje iskeleti (Expo SDK 58, TypeScript strict, Expo Router, Jest, ESLint)
- [x] 2. Çekirdek: tek yolcu baştan sona (motor + inceleme masası + sonuç)
- [x] 3. İçerik: 12 kural, 40 eşya, 12 yolcu tipi, 15 gün, 5 hikâye, TR/EN metinler
- [x] 4. Vardiya, ekonomi, itibar, geliştirmeler, kayıt, eğitim
- [x] 5. Reklam ve satın alma servisleri, kullanıcı onayı
- [x] 6. Kalan ekranlar, küçük ekran ve erişilebilirlik kontrolü
- [x] 7. Testler: motor, 1.000 yolcu, metin bütünlüğü, kayıt, arayüz; tarayıcıda 15 gün oynatma
- [x] 8. Tip kontrolü, lint, imzalı Android AAB; yayın sürümü emülatörde açıldı ve oynandı
- [x] 9. README, DECISIONS, kapanış raporu

## İkinci tur: eksiklerin giderilmesi

- [x] 1. Sorgu, gerginlik, tepki ve ipucu yeniden dengelendi; simülasyonla ölçüldü
- [x] 2. Replik destesi, itibar primi, ofis ve hatıralar, fazla mesai genelgeleri, dönen hikâye yolcuları
- [x] 3. Yaş ekranı, gizlilik politikası, yalnızca kaydı kapsayan yedek, yayın denetimi
- [x] 4. Ses ve müzik, hata listeli özet, hata ekranı, tablet düzeni, GitHub denetimleri

## Üçüncü tur: fikir listesinin yapılması

- [x] 1. Günün vardiyası, tekrar izleme, albüm, zorluk, haftalık hedef, başarımlar, ofis renkleri, röntgen desenleri
- [x] 2. "Emin misiniz?", iki kişilik yolcular, amirin istekleri, vardiya olayları, 30. gün finali
- [x] 3. İkinci havalimanı: Ayazburnu, 15 gün, kendi kuralları, eşyaları ve yolcuları
- [x] 4. Almanca ve İspanyolca
- [x] 5. Gerçek satın alma kodu (kapalı), hata e-postası (kapalı), iOS yapılandırması, mağaza sayfası

## Dördüncü tur: oyun eğlenceli mi?

- [x] 1. Ölçüm: yolcu başına dokunuş sayısı, hangi sekmenin ne kadar işe yaradığı, tekrarlar
- [x] 2. Karar anı: damga, yolcunun tepkisi, doğru kararların serisi
- [x] 3. Yaşayan yolcular: göz kırpma, konuşma, mırıltı, bavuldaki eşyaya laf
- [x] 4. Dolaylı cevaplar; telefonda söylenenler belgelerin yanında

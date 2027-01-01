# Fikirler

İlk listedeki 19 maddeden **hepsi yapıldı**. İkisi kod olarak hazır ama kapalı, çünkü senin hesabını bekliyor: Reklamsız satın alımı (Play ürün kimliği) ve hata e-postası (senin adresin). iOS derleniyor, gerçek iPhone'da denenmedi.

## Yapılanlar

| | Ne | Nerede |
|---|---|---|
| 1 | Günün vardiyası ve paylaşılabilir sonuç | Ana menü |
| 2 | Yanlış yolcuya yeniden bakma | Vardiya özeti |
| 3 | Yolcu ve eşya albümü | Ana menü |
| 4 | Üç zorluk | Ayarlar |
| 5 | "Emin misiniz?" | Konuş sekmesi, 5. günden sonra |
| 6 | İki kişilik yolcular | 10. günden sonra |
| 7 | Amirin istekleri | 9. günden sonra |
| 8 | Hikâye finali | 26-30. günler |
| 9 | Vardiya olayları | 8. günden sonra |
| 10 | İkinci havalimanı | 15. günden sonra |
| 11 | Haftalık hedef | Ana menü |
| 12 | Başarımlar | Albüm |
| 13 | Ofis renkleri | Geliştirmeler → Ofisim |
| 14 | Röntgende malzeme desenleri | Bavul sekmesi |
| 15 | Almanca ve İspanyolca | Ayarlar |
| 16 | iOS yapılandırması ve simülatör denetimi | GitHub Actions |
| 17 | Mağaza metinleri, görseller, fragman | `store/` |
| 18 | Reklamsız satın alımı (kapalı) | `src/config/shop.ts` |
| 19 | Hata e-postası (kapalı) | `src/config/legal.ts` |

## Eğlence turu

İlk üç tur oyunu **doğru** yaptı, **canlı** yapmadı. Dördüncü turda yeni içerik değil, his eklendi:

| Sorun | Çözüm |
|---|---|
| Karar verince hiçbir şey olmuyordu | Damga iner, yolcu tepki verir: sevinir, söylenir, yakalanınca parmaklığın arkasından laf atar, kaçırdıysan seninle dalga geçer |
| Yolcular resim gibiydi | Göz kırpar, konuşurken ağzı oynar, kaçamak cevapta gözünü kaçırır; uydurma bir dilde mırıldanır |
| Bavul sessizdi | Eşyaya dokununca sahibinin söyleyecek bir şeyi olur |
| Üst üste doğru bilmek bir şey kazandırmıyordu | Seri: üçüncü doğrudan başlayarak artan prim, iki yeni başarım |
| Cevaplar fazla düzdü, akıl yürütmek gerekmiyordu | Bazı yolcular gün sayısı yerine dönüş tarihini, ülke adı yerine mührünü söyler |
| Cevapları akılda tutmak gerekiyordu | Telefonda söylenenler Belgeler sekmesinde de durur |

## Daha iyi olması için, etkisine göre

Sıra benim tahminim. Gerçek oyuncu verisi gelince değişir.

1. **Aynı on iki dokunuş.** 13. günden sonra dikkatli oyuncu her yolcuda aynı turu atıyor: belgeler, 4-5 eşya, 4-5 soru. En büyük tekrar riski bu. Denenecek ilk çözüm "hızlı hat": bazı vardiyalarda yalnızca üç soru hakkı. Hangi soruyu soracağını seçmek, hepsini sormaktan daha ilginç. Dikkat: her yolcu o üç soruyla çözülebilmeli, yoksa oyun haksızlaşır.
2. **Hatırlanan yolcular.** Bıraktığın kaçakçının üç gün sonra daha büyük bavulla dönmesi, haksız yere tuttuğun kişinin şikâyet mektubu. Kararların sonucu olduğunu hissettirir. Beş hikâye yolcusu bunu zaten yapıyor; sıradan yolculara da yayılabilir.
3. **Patron yolcu.** Beş günde bir, üç belgeli, iki katlı bavullu, uzun tek bir yolcu. Ritmi kırar.
4. **Gerçek seslendirme yerine daha iyi mırıltı.** Sesler koddan üretiliyor ve kulakla denenmedi. Bir ses tasarımcısının bir günü çok şey değiştirir.
5. **Vardiya sonu sahnesi.** Özet şu an bir tablo. Yakaladıkların ve kaçırdıkların tek karede görünse paylaşılır.
6. **Üçüncü havalimanı.** En son. İçerik eksik değil.

## Sıradaki için önerim

Yeni özellik değil, **gerçek oyuncu**. Oyunda elli günden fazla içerik var ve hiçbirini bir yabancı oynamadı. Yukarıdaki listenin hangi maddesi doğru, ancak onlar söyler. Kapalı testteki 12 kişiyi izle, sonra karar ver:

- 1. günü bitiremeyen varsa eğitim uzun ya da belirsizdir. Başka her şeyden önce onu düzelt.
- 3. günden sonra bırakan çoksa tempo sorunu vardır; üçüncü havalimanı bunu çözmez.
- Ödüllü reklamı kimse izlemiyorsa "Reklamsız"ı da kimse almaz. O zaman satışı açma.
- Günün vardiyasını paylaşan varsa oraya yatırım yap: bedava tanıtım oradan gelir.

## Eklemezdim

- **Enerji ya da bekleme süresi.** Dört dakikalık vardiya zaten doğal bir durak.
- **Geçiş reklamı ve afiş.** "Yalnızca sen istersen" oyunun en iyi sözü. Bozma.
- **Çevrimiçi sıralama.** Hesap, sunucu ve hile sorunu getirir. Günün vardiyası aynı rekabeti bedavaya verir.
- **Sabır sayacı.** Yolcu bekledikçe kızsın diye. Dikkatli olmayı cezalandırır; oyunun özü dikkat.
- **Yalanı belgeyle yüzüne vurma ekranı.** Papers, Please'in bilinen mekaniği. "Emin misiniz?" aynı hazzı kendi yoluyla veriyor.
- **Yapay zekâyla üretilen yolcular.** Çevrimdışılığı ve "her yolcunun tek doğru kararı var" sözünü bozar.

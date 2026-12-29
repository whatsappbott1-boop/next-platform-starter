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

## Sıradaki için önerim

Yeni özellik değil, **gerçek oyuncu**. Oyunda artık elli günden fazla içerik var ve hiçbirini bir yabancı oynamadı. Kapalı testteki 12 kişiyi izle, sonra karar ver:

- 1. günü bitiremeyen varsa eğitim uzun ya da belirsizdir. Başka her şeyden önce onu düzelt.
- 3. günden sonra bırakan çoksa tempo sorunu vardır; üçüncü havalimanı bunu çözmez.
- Ödüllü reklamı kimse izlemiyorsa "Reklamsız"ı da kimse almaz. O zaman satışı açma.
- Günün vardiyasını paylaşan varsa oraya yatırım yap: bedava tanıtım oradan gelir.

## Eklemezdim

- **Enerji ya da bekleme süresi.** Dört dakikalık vardiya zaten doğal bir durak.
- **Geçiş reklamı ve afiş.** "Yalnızca sen istersen" oyunun en iyi sözü. Bozma.
- **Çevrimiçi sıralama.** Hesap, sunucu ve hile sorunu getirir. Günün vardiyası aynı rekabeti bedavaya verir.
- **Yapay zekâyla üretilen yolcular.** Çevrimdışılığı ve "her yolcunun tek doğru kararı var" sözünü bozar.

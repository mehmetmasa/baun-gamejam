# Test ve performans raporu

**1 Ocak 2027 · Jam Adası 1.0.1**
Yerel ortam macOS arm64, Node.js 22.23.4, npm 10.9.9, SQLite ve başsız Google Chrome. Yalnız sentetik kayıtlar kullanıldı. Gerçek kullanıcı veritabanına ve kurumsal hizmetlere istek yapılmadı.

| Denetim | Sonuç |
| --- | --- |
| `npm run check` | TypeScript katmanında hata yok |
| `npm test` | 92 geçti, 0 başarısız, 0 atlandı |
| `npm run test:e2e` | 14 geçti, 0 başarısız, 0 atlandı |
| `npm run test:ui` | 69 sayfa ve durum, 414 görünüm, 276 ekran görüntüsü, 0 uyarı |
| `npm run test:performance` | 672 ölçülen istek, beklenmeyen yanıt yok |
| `npm audit --omit=dev` | Denetim tarihinde bilinen açık bildirilmedi |
| SQLite bütünlük ve yabancı anahtar denetimleri | Hata yok. WAL yedeği ayrı bir geçici dosyaya geri yüklendi. |

## Kabul senaryoları

Numaralar dönem projesindeki 24 kritik davranışa karşılık gelir. Aynı senaryo birden fazla doğrulama içerebilir. Aşağıdaki tabloda her davranışın birincil testi gösterilir.

| No | Gözlenen davranış | Dosya |
| --- | --- | --- |
| 01 | Aynı kullanıcıdan gelen iki başvurudan biri kabul edildi. Başka hesapla aynı öğrenci numarası reddedildi. | [Başvuru](../tests/admission.test.ts) |
| 02 | Tek boş kontenjan için eşzamanlı kararların sadece biri davet oluşturdu. | [Başvuru](../tests/admission.test.ts) |
| 03 | Önceki ret ve sınıf öncelikleri puana eklendi. Organizatörlerin özel notları ayrıldı. | [Başvuru](../tests/admission.test.ts) |
| 04 | Benzetilen SMTP kesintisinde kabul korundu. İki tekrar denemesi tek iletimle sonuçlandı. | [Bildirim](../tests/alerts.test.ts) |
| 05 | Aynı etkinleştirme bağlantısını eşzamanlı kullananlardan ikincisi 410 aldı. | [Hesap](../tests/auth.test.ts) |
| 06 | Başkasına veya başka etkinliğe ait transkript indirilemedi. | [Dosya](../tests/files.test.ts) |
| 07 | Bir etkinlikteki görev diğer etkinliğe taşınmadı. | [Yetki](../tests/auth.test.ts) |
| 08 | Süresi geçmiş QR reddedildi. | [Eğitim](../tests/learn.test.ts) |
| 09 | Eşzamanlı iki yoklama tek satır oluşturdu. | [Eğitim](../tests/learn.test.ts) |
| 10 | Tasarımcı eksikliği hem ön izlemeyi hem dağıtımı engelledi. | [Takımlar](../tests/teams.test.ts) |
| 11 | Başlangıçtan önce yarışma teması genel API’ye veya katalog yanıtına girmedi. | [Takımlar](../tests/teams.test.ts), [arşiv](../tests/archive.test.ts) |
| 12 | Ayrılan katılımcının açık oturumu eski takım alanına erişemedi. | [Takımlar](../tests/teams.test.ts) |
| 13 | Süresi biten yarışmada yeni sürüm reddedildi. | [Teslim](../tests/submission.test.ts) |
| 14 | Jürinin kimliğini oturum belirledi. Taslaklar ayrıldı ve onaylı kart değiştirilemedi. | [Jüri](../tests/games.test.ts) |
| 15 | Hatalı ağırlık toplamı reddedildi. | [Jüri](../tests/games.test.ts) |
| 16 | Tarife değiştiğinde önceden onaylanmış tutar korundu. | [Hakediş](../tests/pay.test.ts) |
| 17 | Süre düzeltmesi gerekçesiyle kaydedildi. Ödenmiş kayıt kilitlendi. | [Hakediş](../tests/pay.test.ts) |
| 18 | Eğitmen başka bir kişinin ücretini okuyamadı. | [Hakediş](../tests/pay.test.ts) |
| 19 | Taklit içerik, aktif PDF, izin dışı tür ve 10 MiB üzeri transkript reddedildi. Tarama hizmeti hatası yüklemeyi durdurdu. | [Dosya](../tests/files.test.ts) |
| 20 | Arşivden kopyalanan yeni etkinlikteki tema değişikliği arşivi değiştirmedi. | [Etkinlik](../tests/events.test.ts) |
| 21 | GitHub kesintisi benzetildi. Kayıtlı başvuru ve puanlar kullanılabildi. | [Başvuru](../tests/admission.test.ts) |
| 22 | İptal edilen belgenin sorgusu geçerli sonuç veya kişisel ayrıntı döndürmedi. | [Belge](../tests/docs.test.ts) |
| 23 | Yüklenen HTML5 oyunu çalıştı. Üst belgeye, yerel depolamaya ve oturum API’sine erişemedi. | [Tarayıcı](../tests/submission.e2e.ts) |
| 24 | Aynı hesaptan eşzamanlı oylar tekilleştirildi. Farklı hesapların oyları korundu. | [Oyunlar](../tests/games.test.ts) |

## Tarayıcı ve dağıtım

Chrome senaryoları kayıt ve profil, başvuru ve davet, etkinlik oluşturma, eğitim ve QR, albüm, bildirimler, organizasyon, arşiv, jüri ve oylama, teslim ve oyun yalıtımı, ana sayfa ve gece temasını kapsar. Düzen kontrollerinde 320–1920 piksel aralığında örnek ekranlar denendi. [Arayüz standardı](ARAYUZ.md) etkinliklerin kapak ölçülerini, menü hizasını ve tema denetimini açıklar. Tarayıcı testlerini ekran görüntüleriyle yeniden çalıştırmak için proje kökünde şu komutu kullanın.

```sh
EVIDENCE_DIR=tmp/ekranlar npm run test:e2e
```

[Üretim testi](../tests/production.test.ts) geçici disk veritabanı, ayrı yönetici ve ters vekil başlığı kullanır. Şifresiz HTTP istekleri engellendi. Üretim çerezi, demo girişinin kapanması ve kaynakların istemciye sunulmaması kontrol edildi. TLS sertifikası, fiziksel telefon kamerası, gerçek SMTP, canlı GitHub profili ve güncel ClamAV imzaları bu testin kapsamında değildir. Compose yapılandırması doğrulandı. Docker imajı çalıştırma doğrulaması yapılmadı.

## Yerel yük ölçümü

Bu değerler 1.0.0 sürümündeki sunucu ölçümünden alınmıştır. 1.0.1 sürümünde sunucu kodu değişmedi.

[Ölçüm aracı](../scripts/performance.ts), aynı makinede bellek içi SQLite ve geçici HTTP sunucusu kullanır. 18 ısınma isteğinden sonra her adımda en fazla 24 istek birlikte çalıştı. Ölçüm, önceden hazırlanmış oturum ve yüklenmiş örnek belge ile başladı. Dosya aktarımı ve parola türetme süreleri dahil edilmedi.

| İşlem | İstek | Ortanca (ms) | %95 (ms) | En uzun (ms) | İstek/sn |
| --- | ---: | ---: | ---: | ---: | ---: |
| Oturum | 240 | 8,82 | 26,82 | 65,42 | 2.133 |
| Takvim | 240 | 14,93 | 20,71 | 23,98 | 1.504 |
| Başvuru | 96 | 12,07 | 32,23 | 40,18 | 1.461 |
| Oyun teslimi | 96 | 12,56 | 15,26 | 22,14 | 1.836 |

48 farklı aday ve 48 farklı takım ikişer kez istek gönderdi. Her grupta 48 kayıt yazıldı ve 48 yinelenen istek HTTP 409 aldı. Veritabanında kalan kayıt sayıları ve yabancı anahtarlar ayrıca doğrulandı. Sonuçlar bu çalışma ortamına aittir. Ağ, kalıcı disk ve antivirüs dâhil gerçek dağıtım kapasitesi için sunucuda yeniden ölçüm gerekir.

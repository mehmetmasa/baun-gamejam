# Test ve performans raporu

**2 Ocak 2027 · Jam Adası 1.1.0**
Yerel ortam macOS arm64, Node.js 22.23.4, npm 10.9.9, SQLite ve başsız Google Chrome. Yalnız sentetik kayıtlar kullanıldı. Gerçek kullanıcı veritabanına ve kurumsal hizmetlere istek yapılmadı.

| Denetim | Sonuç |
| --- | --- |
| `npm run check` | TypeScript katmanında hata yok |
| `npm test` | 113 geçti, 0 başarısız, 0 atlandı |
| `npm run test:e2e` | 17 geçti, 0 başarısız, 0 atlandı |
| `npm run test:ui` | 110 sayfa ve durum, 880 görünüm ve 67.278 metin örneği, 0 uyarı |
| `npm run test:contrast` | 126 görünümde alt bantta eşik ihlali yok. En düşük oran başlıkta 3,492∶1, metinde 5,122∶1. |
| `npm run test:tls` | 2 geçti. Yerel HTTPS, SMTP, ayrı API ve güvenli oturum |
| `npm run build` | İzin listesinde 105 istemci dosyası |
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

[Üretim testi](../tests/production.test.ts) geçici disk veritabanı, ayrı yönetici ve ters vekil başlığı kullanır. Şifresiz HTTP istekleri engellendi. Üretim çerezi, demo girişinin kapanması ve kaynakların istemciye sunulmaması kontrol edildi. [Posta testi](../tests/https-mail.integration.ts) geçici sertifikayla HTTPS ve yerel TLS posta sunucusunu kullanır. Etkinleştirme iletisi alındı ve bağlantının ikinci kullanımı reddedildi. [Dağıtım testi](../tests/distribution.integration.ts) iki ayrı HTTPS sunucusunda gerçek istemci dosyalarını, yönlendirme kuralını, giriş ve çıkışı, CSRF engelini ve `check:live` komutunu sınar. Testler internet üzerinde bir yayın oluşturmaz.

[Değerlendirme testi](../tests/evaluation.test.ts) kalıcı test veritabanında dokuz ayrı parola ve üç etkinlik aşamasını denetler. [Arayüz incelemesi](ARAYUZ.md) sırasında masaüstünde 39 piksele sıkışan menü araçları 44 piksele çıkarıldı. Üç etkinlikteki kapak hizası, iki temadaki etkin ve üzerine gelinen menü çizgileri, sayaç rakamları ve dar ekrandaki davet ve sıralama görünümleri yeniden sınandı.

Tek alanlı ve ayrı arayüzlü Compose ayarları doğrulandı. Yerel Docker motoru başlatılamadığı için imajlar ve güncel ClamAV imzalarıyla tarama çalıştırılamadı. Dışarıdan HTTPS, gerçek Vercel ağı, kurumsal SMTP, canlı GitHub profil sorgusu ve fiziksel telefon kamerası ayrıca sınanmalıdır. [Teslim listesi](TESLIM.md) son kontrolleri içerir.

## Yerel yük ölçümü

[Ölçüm aracı](../scripts/performance.ts), aynı makinede bellek içi SQLite ve geçici HTTP sunucusu kullanır. 18 ısınma isteğinden sonra her adımda en fazla 24 istek birlikte çalıştı. Ölçüm, önceden hazırlanmış oturum ve yüklenmiş örnek belge ile başladı. Dosya aktarımı ve parola türetme süreleri dahil edilmedi.

| İşlem | İstek | Ortanca (ms) | %95 (ms) | En uzun (ms) | İstek/sn |
| --- | ---: | ---: | ---: | ---: | ---: |
| Oturum | 240 | 9,79 | 35,04 | 72,70 | 1.886 |
| Takvim | 240 | 15,53 | 21,72 | 55,38 | 1.443 |
| Başvuru | 96 | 14,19 | 33,15 | 40,38 | 1.173 |
| Oyun teslimi | 96 | 15,21 | 19,10 | 19,56 | 1.536 |

48 farklı aday ve 48 farklı takım ikişer kez istek gönderdi. Her grupta 48 kayıt yazıldı ve 48 yinelenen istek HTTP 409 aldı. Veritabanında kalan kayıt sayıları ve yabancı anahtarlar ayrıca doğrulandı. Sonuçlar bu çalışma ortamına aittir. Ağ, kalıcı disk ve antivirüs dâhil gerçek dağıtım kapasitesi için sunucuda yeniden ölçüm gerekir.

## PDF raporunu yeniden üretme

Proje kökünde sırayla çalıştırın. Testlerden biri başarısız olursa o çalıştırmanın verileriyle rapor hazırlamayın. Rapor betiği sayıları test günlüklerinden, karşılaştırma görsellerini Chrome kayıtlarından alır.

```sh
set -e
mkdir -p tmp/teslim
npm run check
npm test > tmp/teslim/unit.log
npm run test:tls > tmp/teslim/tls.log
EVIDENCE_DIR=tmp/teslim/evidence npm run test:e2e > tmp/teslim/browser.log
npm run test:ui
npm run test:contrast
npm run test:performance > tmp/teslim/perf.log
node scripts/report.mjs
```

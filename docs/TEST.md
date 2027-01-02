# Test ve performans raporu

**2 Ocak 2027 · Jam Adası 1.1.1**
Yerel ortam macOS arm64, Node.js 22.23.4, npm 10.9.9, SQLite ve başsız Google Chrome. Yalnız sentetik kayıtlar kullanıldı. Gerçek kullanıcı veritabanına ve kurumsal hizmetlere istek yapılmadı.

| Denetim | Sonuç |
| --- | --- |
| `npm run check` | TypeScript katmanında hata yok |
| `npm test` | 113 geçti, 0 başarısız, 0 atlandı |
| `npm run test:e2e` | 17 geçti, 0 başarısız, 0 atlandı |
| `npm run test:ui` | 110 sayfa ve durum, 880 görünüm ve 67.302 metin örneği, 0 uyarı |
| `npm run test:contrast` | 126 görünümde alt bantta eşik ihlali yok. En düşük oran başlıkta 3,492∶1, metinde 5,122∶1. |
| `npm run test:tls` | 2 geçti. Yerel HTTPS, SMTP, ayrı API ve güvenli oturum |
| `npm run test:host` | 1 geçti. Caddy, ClamAV, 10 MiB PDF, 40 MiB video, yeniden başlatma ve yetki |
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

## Canlı değerlendirme

[Jam Adası](https://d30fvkaaouugk9.cloudfront.net/) 2 Ocak 2027'de dış ağdan kontrol edildi. Uygulama, imza güncelleyici ve Caddy aynı sunucuda çalışıyor. SQLite verileri kalıcı bir disk biriminde. Tarayıcıdan AWS dağıtımına HTTPS, CloudFront'tan Caddy'ye HTTP kullanılıyor. Caddy istekleri CloudFront kaynak ağları ve alan adıyla sınırlandırıyor. Gerçek öğrenci belgeleri bu ortama yüklenmemeli.

- `npm run check:live -- https://d30fvkaaouugk9.cloudfront.net` ile istemci dosyaları, güvenlik başlıkları, veritabanı, etkinlik aşamaları ve arşiv sonuçları doğrulandı.
- HTTP isteği HTTPS'ye yönlendirildi. Etkinlik seçimi, başlık ve sorgu parametresiyle denendi. Beş oturum isteğinin tamamında `private, no-store` ve `Miss from cloudfront` görüldü. Boş giriş isteği gövde doğrulamasında 422, gerekli istemci başlığı olmadan 403 aldı.
- Sunucuda yönetici ve dokuz örnek hesap denendi. Güvenli oturum çerezi, çıkış ve başlangıç parolaları kaldırıldıktan sonra yeniden giriş doğrulandı. Sahibi taranmış örnek PDF'yi açabildi, anonim istek 404 aldı. SQLite yedeği ayrı dizine geri yüklendi.
- Canlı sitede Chrome ile Jam Adası, Kış Jam’i ve 2026 arşivi açıldı. 1470 piksel genişlikte üç kapak da 803 piksel, üst menü 76 piksel yüksekliğindeydi. Gezinme bağlantıları aynı konumda kaldı. Açık ve koyu tema geçişi çalıştı.
- 30 günlük örnek takvim ilk açılışta başladı. Dış SMTP, gerçek öğrenci kaydı ve fiziksel telefonda QR testi bu doğrulamaya dahil edilmedi.

## Tarayıcı ve dağıtım

Chrome senaryoları kayıt ve profil, başvuru ve davet, etkinlik oluşturma, eğitim ve QR, albüm, bildirimler, organizasyon, arşiv, jüri ve oylama, teslim ve oyun yalıtımı, ana sayfa ve gece temasını kapsar. Düzen kontrollerinde 320–1920 piksel aralığında örnek ekranlar denendi. [Arayüz standardı](ARAYUZ.md) etkinliklerin kapak ölçülerini, menü hizasını ve tema denetimini açıklar. Tarayıcı testlerini ekran görüntüleriyle yeniden çalıştırmak için proje kökünde şu komutu kullanın.

```sh
EVIDENCE_DIR=tmp/ekranlar npm run test:e2e
```

[Üretim testi](../tests/production.test.ts) geçici disk veritabanı, ayrı yönetici ve ters vekil başlığı kullanır. Şifresiz HTTP istekleri engellendi. Üretim çerezi, demo girişinin kapanması ve kaynakların istemciye sunulmaması kontrol edildi. [Posta testi](../tests/https-mail.integration.ts) geçici sertifikayla HTTPS ve yerel TLS posta sunucusunu kullanır. Etkinleştirme iletisi alındı ve bağlantının ikinci kullanımı reddedildi. [Dağıtım testi](../tests/distribution.integration.ts) iki ayrı HTTPS sunucusunda gerçek istemci dosyalarını, yönlendirme kuralını, giriş ve çıkışı, CSRF engelini ve `check:live` komutunu sınar. Eksik ana modül ve sonucu henüz yayımlanmamış arşiv durumlarında denetimin başarısız olduğu da doğrulandı. Testler internet üzerinde bir yayın oluşturmaz.

[Değerlendirme testi](../tests/evaluation.test.ts) kalıcı test veritabanında dokuz ayrı parola ve üç etkinlik aşamasını denetler. [Arayüz incelemesi](ARAYUZ.md) sırasında masaüstünde 39 piksele sıkışan menü araçları 44 piksele çıkarıldı. Üç etkinlikteki kapak hizası, iki temadaki etkin ve üzerine gelinen menü çizgileri, sayaç rakamları ve dar ekrandaki davet ve sıralama görünümleri yeniden sınandı.

Tek alanlı ve ayrı arayüzlü Compose ayarları doğrulandı. Docker Desktop motoru başlatılamadığı için imajlar çalıştırılamadı. Caddy ve ClamAV aşağıda açıklanan yerel kurulumda sınandı. Dışarıdan HTTPS, gerçek Vercel ağı, kurumsal SMTP, canlı GitHub profil sorgusu ve fiziksel telefon kamerası ayrıca sınanmalıdır. [Teslim listesi](TESLIM.md) son kontrolleri içerir.

## Yerel sunucu denemesi

[Sunucu testi](../tests/host.acceptance.ts) iki geçici portta yalnızca `127.0.0.1` üzerinden çalışır. OpenSSL, Caddy ve güncel imzalarıyla ClamAV gerekir. Araçlar PATH içinde yoksa `CADDY_PATH` ve `CLAMSCAN_PATH` için yürütülebilir dosyaların tam yollarını verin. Test sistemin güven deposunu değiştirmez. Geçici sertifika, veritabanı ve hesaplar yalnızca bu çalıştırmaya aittir.

```sh
npm run test:host
```

- Caddy 2.11.9, ClamAV 1.5.5 ve günlük imza sürümü 28228 ile çalıştırıldı. FreshClam üç veri dosyasının testini tamamladı. `sigtool --info` ile ana, günlük ve bytecode dosyalarının doğrulama sonucu kontrol edildi.
- Üretim ayarlarında Node süreci, Caddy’nin gövde sınırı ve ters vekil kuralı ile başlatıldı. HTTPS denetiminden sonra aday hesabı 10 MiB PDF, katılımcı hesabı 40 MiB MP4 yükledi. Uygulama her iki isteğe de tarama sonrasında 201 döndürdü.
- SIGTERM ile kapanışta SQLite işlem dosyalarının kapandığı doğrulandı. İlk kurulum parolaları olmadan aynı veritabanı yeniden açıldı. Sahibi PDF’yi eksiksiz okudu. Anonim transkript ve başka hesaptan video istekleri 404 aldı. Video sahibinin ilk 64 baytlık isteği 206 döndürdü ve içerik kaynakla eşleşti.
- Ayrı bir mobil Chrome denemesinde dokuz örnek hesap ve yönetici hesabı için giriş, sayfa yenileme ve rol paneli 390 × 844 pikselde çalıştı. Yerel denemeler Vercel ağı ve internet alan adı için ölçüm sağlamaz.

## Yerel yük ölçümü

[Ölçüm aracı](../scripts/performance.ts), aynı makinede bellek içi SQLite ve geçici HTTP sunucusu kullanır. 18 ısınma isteğinden sonra her adımda en fazla 24 istek birlikte çalıştı. Ölçüm, önceden hazırlanmış oturum ve yüklenmiş örnek belge ile başladı. Dosya aktarımı ve parola türetme süreleri dahil edilmedi.

| İşlem | İstek | Ortanca (ms) | %95 (ms) | En uzun (ms) | İstek/sn |
| --- | ---: | ---: | ---: | ---: | ---: |
| Oturum | 240 | 8,84 | 40,19 | 59,58 | 2.059 |
| Takvim | 240 | 15,52 | 21,34 | 32,07 | 1.467 |
| Başvuru | 96 | 14,22 | 25,38 | 40,66 | 1.460 |
| Oyun teslimi | 96 | 12,67 | 17,97 | 20,75 | 1.699 |

48 farklı aday ve 48 farklı takım ikişer kez istek gönderdi. Her grupta 48 kayıt yazıldı ve 48 yinelenen istek HTTP 409 aldı. Veritabanında kalan kayıt sayıları ve yabancı anahtarlar ayrıca doğrulandı. Sonuçlar bu çalışma ortamına aittir. Ağ, kalıcı disk ve antivirüs dâhil gerçek dağıtım kapasitesi için sunucuda yeniden ölçüm gerekir.

## PDF raporunu yeniden üretme

Proje kökünde sırayla çalıştırın. Testlerden biri başarısız olursa o çalıştırmanın verileriyle rapor hazırlamayın. Rapor betiği sayıları test günlüklerinden, karşılaştırma görsellerini Chrome kayıtlarından alır.

```sh
set -e
mkdir -p tmp/teslim
npm run check
npm test > tmp/teslim/unit.log
npm run test:tls > tmp/teslim/tls.log
npm run test:host > tmp/teslim/host.log
EVIDENCE_DIR=tmp/teslim/evidence npm run test:e2e > tmp/teslim/browser.log
npm run test:ui
npm run test:contrast
npm run test:performance > tmp/teslim/perf.log
node scripts/report.mjs
```

# Jam Adası · BAÜN Game Jam

Balıkesir Üniversitesi Bilgisayar Mühendisliği · İleri İnternet Programlama dönem projesi

Jam Adası, bir oyun geliştirme kampını başvurudan sonuçların açıklanmasına kadar yönetir. Öğrenciler atölyelere katılır, takımlarıyla oyun geliştirir ve sürümlerini teslim eder. Jüri oyunları puanlar. Ziyaretçiler arşivden önceki yılların oyunlarını tarayıcıda oynayabilir.

**[Canlı değerlendirme](https://d30fvkaaouugk9.cloudfront.net/)** · [27 gereksinim ve teslim durumu](docs/TESLIM.md) · [Kurulum](#kurulum) · [Örnek hesaplar](docs/DEMO.md) · [Proje raporu](output/pdf/Jam-Adasi-Proje-Raporu.pdf) · [API](docs/API.md) · [Test sonuçları](docs/TEST.md)

![Jam Adası ana sayfasında İskele, Atölye, Değirmen ve Amfi duraklarını gösteren etkileşimli kamp haritası](docs/images/jam-adasi.jpg)

## Canlı değerlendirme

[Jam Adası başvuruları](https://d30fvkaaouugk9.cloudfront.net/?event=2027#/) · [Kış Jam’i](https://d30fvkaaouugk9.cloudfront.net/?event=kis#/) · [2026 arşivi](https://d30fvkaaouugk9.cloudfront.net/?event=2026#/)

Genel sayfalar herkese açık. Roller için değerlendiriciye özel olarak verilen hesapları kullanın. Bu ortamda yalnızca örnek kayıt ve belgeler kullanılır. Gerçek kayıt ve dış e-posta teslimi kapalıdır. [Yayın kontrolleri](docs/TEST.md#canlı-değerlendirme)

## Kurulum

Uygulama için Node.js 22.18 veya üzeri ve npm gerekir. Proje Node.js 22.23.4 ile test edildi.

```sh
git clone https://github.com/mehmetmasa/baun-gamejam.git
cd baun-gamejam
npm ci
npm run dev
```

[Jam Adası’nı tarayıcıda açın](http://127.0.0.1:4173/?event=2027#/). Express, arayüzü ve API’yi aynı adresten sunar. İlk açılışta örnek veriler `data/development.sqlite` içine yüklenir. Yerel deneme için `.env` dosyası gerekmez. Otomatik yeniden başlatmayı kapatmak için `npm start` kullanın.

> **Yerel demo** parolasız örnek hesaplar içerir. Yalnızca kurgusal bilgiler ve [örnek transkript](server/fixtures/sentetik-transkript.pdf) kullanın. Gerçek öğrenci belgelerini demo ortamına yüklemeyin.

## Üç etkinliği deneyin

[Giriş yap](http://127.0.0.1:4173/?event=2027#/giris) sayfasından örnek bir kişi seçin. Ana sayfadaki **Etkinlik değiştir** düğmesiyle kamp değiştirebilirsiniz. Açık veya koyu görünüm tercihiniz ve Jam Adası’nın renk paleti tüm kamplarda korunur.

| Etkinlik | İlk deneme |
| --- | --- |
| [Jam Adası 2027](http://127.0.0.1:4173/?event=2027#/) | Lale Duru ile başvuruyu izleyin. Organizatör Okan Demir ile aday inceleme ve davet adımlarını açın. |
| [Kış Jam’i](http://127.0.0.1:4173/?event=kis#/jam) | Deniz Kaya ile takımı inceleyin ve bir oyun sürümü gönderin. Örnek yarışma ilk kurulumdan 24 saat sonra kapanır. |
| [2026 arşivi](http://127.0.0.1:4173/?event=2026#/arsiv/2026) | Üç oyunu oynayın, sonuçlara göz atın ve [örnek sertifikayı](http://127.0.0.1:4173/#/belge/ADA-26-014) doğrulayın. |

[Demo rehberinde](docs/DEMO.md) tüm roller, QR yoklama, takım oluşturma ve mevcut verileri koruyarak yeni bir deneme başlatma adımları bulunur.

## Proje yapısı

| Konum | İçerik |
| --- | --- |
| [main.js](main.js) ve [pages/](pages/) | JavaScript ES modülleri, gezinme, etkinlik seçimi ve role göre açılan ekranlar |
| [styles.css](styles.css) ve [theme.css](theme.css) | Ortak bileşenler, renkler, tipografi ve açık/koyu tema |
| [server/](server/) | TypeScript, Express 5 ve SQLite ile oturum, yetkilendirme, başvuru, eğitim, jüri ve dosya işlemleri |
| [scripts/](scripts/) ve [tests/](tests/) | Yedekleme, geri yükleme, performans ölçümü ve otomatik kontroller |

## Doğrulama

| Komut | Kapsam |
| --- | --- |
| `npm run build` | İzin listesiyle yalnızca tarayıcı dosyalarını `dist/` dizinine kopyalar |
| `npm run check` | TypeScript tür denetimi |
| `npm test` | İş kuralları, API, erişim izinleri ve eşzamanlı işlemler |
| `npm run test:e2e` | Chrome’da başvurudan oyun teslimine kadar kullanıcı akışları, kapak ölçüleri ve menü hizası |
| `npm run test:ui` | Mobil ve masaüstü ekranlarında taşma, kontrast ve tema kontrolleri. Galeri `output/arayuz/index.html` dosyasına yazılır. |
| `npm run test:contrast` | Üç kampın görselli alt bandında metin piksellerini 21 genişlik ve iki temada ölçer |
| `npm run test:tls` | Yerel HTTPS, ayrı API, çerez, CSRF, SMTP ve tek kullanımlık bağlantı |
| `npm run test:host` | Yerel Caddy ve ClamAV ile HTTPS üzerinden sınır boyutlarında yükleme, yetki ve yeniden başlatma |
| `npm run test:performance` | Oturum, takvim, başvuru ve oyun teslimi için yerel yük ölçümü |

Test betikleri POSIX kabuğu kullanır. TLS testleri için Node.js 22.23.x ve OpenSSL önerilir. `test:host` ayrıca Caddy ve güncel imzaları yüklenmiş ClamAV gerektirir. [Sunucu denemesi](docs/TEST.md#yerel-sunucu-denemesi) geçici dosyalar ve ayrı portlar kullanır. Tarayıcı testleri için Google Chrome kurun veya `CHROME_PATH` ile uyumlu bir Chromium yürütülebilir dosyası belirtin.

## Dağıtım

Uygulama SQLite veritabanını ve yüklenen dosyaları kalıcı diskte saklar. Davet süreleri, posta kuyruğu ve sertifika üretimi için Node.js sürecinde zamanlanmış görevler çalışır. Mevcut kurulum [Docker Compose, Caddy ve ClamAV](docs/DAGITIM.md) kullanır. Üretim değişkenleri [.env.example](.env.example) dosyasındadır.

**Dönem projesi sunumu** için [parola korumalı değerlendirme kurulumunu](docs/DAGITIM.md#dönem-projesi-için-parola-korumalı-değerlendirme-kurulumu) kullanın. İlk kurulumda başvurusu açık bir kamp, devam eden yarışma ve sonuçları açıklanmış bir arşiv hazırlanır. Dokuz hesabın parolaları kurulumda üretilir. Yönetici hesabı ayrıdır.

**[Vercel kurulumu](docs/VERCEL.md)** arayüzü Vercel’de, sürekli çalışan API’yi kalıcı diskli sunucuda tutar. Vercel’de `JAM_API_ORIGIN`, API sunucusunda `JAM_DOMAIN` ve `JAM_PUBLIC_DOMAIN` tanımlanır. Yayından sonra `npm run check:live -- https://kamp.example.org` komutuna kendi adresinizi verin. Bu örnek URL teslim adresi olarak kullanılamaz.

## Belgeler

- [Mimari](docs/MIMARI.md) · [Veri modeli ve ER diyagramları](docs/ER.md) · [Yetki matrisi](docs/YETKILER.md)
- [Arayüz standardı](docs/ARAYUZ.md) · [24 kabul senaryosu](docs/TEST.md) · [Sürüm notları](CHANGELOG.md)
- [Güvenlik](docs/GUVENLIK.md) · [Dosya ve saklama kuralları](docs/DOSYALAR.md) · [Yedekleme](docs/YEDEKLEME.md)
- [Lucide simge lisansı](assets/lucide-LICENSE.txt) · [Yazı tipi lisansları](assets/fonts-OFL.txt)

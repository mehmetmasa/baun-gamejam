# Jam Adası

Balıkesir Üniversitesi Bilgisayar Mühendisliği · İleri İnternet Programlama

Oyun geliştirme kampı ve Game Jam için başvuru, eğitim, takım çalışması, oyun teslimi ve arşiv aynı etkinlik kaydı üzerinden yürütülür. Arayüz Türkçedir. Sunucu TypeScript, Express ve SQLite kullanır. İstemci, tarayıcının ES modüllerini yükler.

## Yerelde başlatma

Node.js 22.23.x ve npm ile doğrulandı. ZIP paketini açtıktan sonra `package.json` bulunan klasörde çalıştırın.

```sh
npm ci
npm start
```

[Jam Adası’nı açın](http://127.0.0.1:4173/). Sunucu hem arayüzü hem API’yi sunar. Kod değişikliğinde otomatik yeniden başlatma için `npm run dev` kullanılabilir. Dosya olarak açılan HTML veya statik sunucu oturum ve veritabanı işlemlerini çalıştıramaz.

İlk açılışta geçişler uygulanır, sentetik kayıtlar `data/development.sqlite` içine yüklenir. Sonraki açılışlar değişiklikleri korur. Test amaçlı yeni bir veri kümesi gerekirse boş bir dosya yolu belirleyin.

```sh
DATABASE_PATH=data/ikinci-gosterim.sqlite PORT=4174 npm start
```

**Yerel demo yalnızca sentetik veriler içindir.** Demo hesapları parolasız açılır. Deneme kayıtlarında tek kullanımlık bağlantı arayüzde görünür. Gerçek öğrencilerin kimlik bilgilerini ve transkriptlerini bu ortama yüklemeyin. Gerçek posta gönderimi için SMTP, üretim yüklemeleri için çalışan ClamAV ve güncel imzalar gerekir.

## Gösterim akışı

| Etkinlik | Nasıl denenir |
| --- | --- |
| [Jam Adası 2027](http://127.0.0.1:4173/?event=2027#/) | 25 Nisan 2027 saat 23.59’a kadar başvurular açık. Kamp 10–16 Mayıs. Başvuru sahibi Lale Duru’nun örnek transkripti ve önceki ret kaydı var. |
| [Kış Jam’i](http://127.0.0.1:4173/?event=kis#/jam) | İlk kurulum anından 24 saat önce başlar ve 24 saat sonra kapanır. Takım alanı, teslim ve jüri akışları denenebilir. Süre yeniden başlatınca uzamaz. |
| [2026 arşivi](http://127.0.0.1:4173/?event=2026#/arsiv/2026) | Üç oynanabilir oyun, sonuçlar, kamp albümü ve geçmiş etkinliğin teması. [Örnek belge](http://127.0.0.1:4173/#/belge/ADA-26-014) için doğrulama kodu `ADA-26-014`. |

[Giriş sayfasında](http://127.0.0.1:4173/#/giris) bir örnek hesap seçin. Aynı kullanıcıya birden fazla rol atanabilir. Farklı oturumları aynı anda göstermek için ayrı tarayıcı profilleri kullanın. Bir etkinlikten diğerine üst çubuktaki etkinlik adına veya ana sayfadaki **Etkinlik değiştir** düğmesine basarak geçin.

| Rol | Örnek kişi | Denenecek işlem |
| --- | --- | --- |
| Ziyaretçi | Oturum açılmaz | Haritayı keşfetme, program, oyunlar, arşiv ve belge kontrolü |
| Başvuru sahibi | Lale Duru | Başvuruyu izleme, daveti kabul veya ret |
| Katılımcı | Deniz Kaya | Yoklama, fikir kartı, takım ve Kış Jam’i için yeni oyun teslimi |
| Eğitmen | Selin Acar | Atölyede soru yanıtlama, materyal, QR ve gerçekleşen süre |
| Yardımcı eğitmen | Can Eren | Atandığı atölyeler, destek talepleri ve kendi hakedişi |
| Jüri | Nehir Kurt | Kesinleştirilen oyunları taslak olarak puanlama ve onay |
| Organizatör | Okan Demir | Aday inceleme, eğitimler, takımlar, ücretler, bütçe, raporlar ve yayın |
| Sistem yöneticisi | Ada Yel | Yeni kamp açma, ayar kopyalama, rol atama ve arşivleme |

### Başvurudan takıma

1. Yeni bir örnek başvuru için **Kampa başvur** ve **Hesap oluştur** adımlarına gidin. Yerel denemede `aday01@example.test` gibi kullanılmamış bir adres seçin. Bağlantıyı açıp parola belirleyin. `server/fixtures/sentetik-transkript.pdf` dosyasını kullanabilirsiniz.
2. Organizatör hesabında **Kamp yönetimi → Başvurular** bölümünü açın. Transkripti kontrol edin, öğrenciliği doğrulayın, değerlendirme kaydedin ve gerekçe girerek davet gönderin. Üniversite adresi doğrulaması ve öğrencilik kontrolü ayrı adımlardır. OBS bağlantısı yoktur.
3. Başvuru sahibi daveti kabul edince etkinlikteki katılımcı rolü otomatik olarak açılır. Kontenjanı hem bekleyen davetler hem kesin kayıtlar kullanır.
4. Eğitim için önce eğitmen hesabından yoklama açın. Katılımcı hesabında sekiz haneli kodu girin. QR bağlantısının fiziksel telefondan açılması için `PUBLIC_URL` telefonun erişebileceği bir adres olmalıdır.
5. Takım dağılımını yapmadan önce etkin katılımcı sayısını ve alanlarını ayarlardaki takım sayısıyla eşleştirin. Oyun teslimi başlamışsa mevcut takımlarda gerekçeli üye değişikliği kullanılabilir.

## Doğrulama

```sh
npm run check
npm test
npm run test:e2e
npm run test:ui
npm run test:performance
npm audit --omit=dev
```

Tarayıcı testleri yüklü Google Chrome’u kullanır. Başka bir uyumlu Chromium için `CHROME_PATH` tanımlanabilir. `EVIDENCE_DIR` verilirse destekleyen senaryolar ekran görüntüsü kaydeder. Test ve ölçüm komutları POSIX kabuğu ile çalışır. Üretim ayarları testi geçici dosya oluşturur, iş akışı testlerinin verileri bellekte kalır.

## Teslim belgeleri

- [Arayüz standardı ve karşılaştırma galerisi](docs/ARAYUZ.md)
- [Dönem projesi raporu](output/pdf/Jam-Adasi-Proje-Raporu.pdf) ve [test sonuçları](docs/TEST.md)
- [Mimari ve teknoloji seçimleri](docs/MIMARI.md), [veri modeli ve ER diyagramları](docs/ER.md), [API](docs/API.md), [yetki matrisi](docs/YETKILER.md)
- [Güvenlik değerlendirmesi](docs/GUVENLIK.md), [dosya ve saklama kuralları](docs/DOSYALAR.md), [yedekleme](docs/YEDEKLEME.md)
- [Docker Compose, Caddy ve HTTPS kurulumu](docs/DAGITIM.md), [sürüm notları](CHANGELOG.md)

## Kapsam ve sınırlar

Yerel teslimde dış depo veya internet adresi oluşturulmadı. Üretim için sistem yöneticisi, alan adı, posta hizmeti ve virüs tarama altyapısı ayrıca yapılandırılır. Yapılandırılmış bir SMTP sunucusu yoksa gönderim hatası kaydedilir ve ilgili işlem korunur. İzinli üniversite alanları ve örnek bölüm listeleri kurum tarafından doğrulanmalıdır.

Tema seçenekleri yerel logo ve görsel koleksiyonundan seçilir. Harita, ada görseli ve sığan başlıklarla kullanılır. Diğer etkinliklerde aynı yükseklikte bir görsel kapak kullanılır. Uzun içerikler gerektiğinde kapağı genişletir. HTML5 oyunları kaynakları içine gömülü tek HTML dosyasıyla çalışır. Diğer dağıtımlar için HTTPS indirme bağlantısı kabul edilir. Sayısal raporlar CSV ve Excel uyumlu XML olarak dışa aktarılabilir. İstatistik raporunda PDF için yazdırma ekranı, sertifikalarda doğrudan PDF üretimi kullanılır.

Yerel simgelerin lisansı [Lucide](assets/lucide-LICENSE.txt) dosyasındadır. Yazı tiplerinin lisansları [OFL](assets/fonts-OFL.txt) dosyasında yer alır.

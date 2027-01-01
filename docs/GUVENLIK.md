# Jam Adası güvenlik raporu

## Kapsam ve sınırlar

İnceleme, uygulamadaki güvenlik kontrollerini ve bunları sınayan yerel testleri kapsar. Teslim paketi tek Node.js süreci ve yerel SQLite veritabanı için hazırlanmıştır. İnternete açık sunucu, gerçek öğrenci hesabı, kurumsal posta servisi ve canlı antivirüs imzaları bu incelemede kullanılmadı. Yerel testler bağımsız bir sızma testi veya mevzuata uygunluk denetimi yerine geçmez.

**Demo ortamında yalnızca sentetik veri kullanın.** Örnek hesapların parolasız açılması ve deneme etkinleştirme bağlantısının ekranda görünmesi, yerel gösterim içindir. Üretimde `NODE_ENV=production` bu yolları kapatır. Uygulama, örnek veri içerdiğini işaretlediği bir veritabanını üretim için açmayı reddeder. `NODE_ENV=test` test verilerini bellekte tutar. İlk yönetici, HTTPS, SMTP, ClamAV ve ayrı veri birimi için [dağıtım kılavuzunu](DAGITIM.md) izleyin.

## Güven sınırları

1. **Tarayıcıdan API'ye.** Etkinlik seçimi, form alanları, dosya adı ve kaynak numaraları kullanıcı girdisidir. Tarayıcıdaki rol tercihi yalnızca görünümü belirler. Sunucu her istekte çerezden oturumu, veritabanından hesabın aktifliğini ve seçilen etkinlikteki rolleri okur. Yetki kararı sunucudadır.
2. **API'den kayda.** Rol denetiminden sonra olayın niteliğine göre etkinlik, kaynak sahibi, güncel takım üyeliği, ders ataması ve işlem süresi denetlenir. Sistem yöneticisi genel yönetim yetkisine sahiptir. Katılımcı yoklaması ve jüri puanı gibi işlemler ilgili rolün gerçekten atanmış olmasını ayrıca ister.
3. **Uygulamadan dış hizmetlere.** GitHub sorgusu yalnız geçerli kullanıcı adı için sabit API sunucusuna gider. Yönlendirme izlenmez ve üç saniyede zaman aşımı uygulanır. Posta gönderimi ayrı kuyruktadır. Oyunlar ve medya güvenilmeyen içerik olarak ele alınır.

## Tehditler ve karşılıkları

| Risk | Uygulanan kontrol | Kod ve tekrarlanabilir sınama |
|---|---|---|
| Parola denemeleri ve oturumun yeniden kullanılması | Parolalar 16 baytlık rastgele tuzla asenkron scrypt kullanılarak özetlenir. 15 dakikada hesap başına 8, IP başına 50 başarısız giriş sınırı vardır. Etkin olmayan hesapların oturumları kabul edilmez. | [Kimlik doğrulama](../server/auth.ts) · [Testler](../tests/auth.test.ts) |
| Hesap ele geçirme ve bağlantının tekrar kullanılması | Etkinleştirme 24 saat, parola yenileme 30 dakika geçerlidir. Yeni bağlantı eskisini iptal eder. Kullanım anında kayıt yazma kilidi altında tekrar okunur. Aynı işlemde önceki oturumlar ve anahtarlar silinir. | [Kimlik doğrulama](../server/auth.ts) · [Eş zamanlı tüketim testi](../tests/auth.test.ts) |
| Sahte öğrenci veya mükerrer başvuru | Alan adı izin listesi ve e-posta doğrulamasından sonra organizatör güncel transkripti inceler. Belge incelemesi tamamlanmadan davet verilemez. Etkinlik içinde hesap ve öğrenci numarası için ayrı benzersizlik kısıtları bulunur. Güncelleme, önceki incelemeyi ve puanları sıfırlar. | [Başvuru](../server/admission.ts) · [Veri modeli](../server/admission-store.ts) · [Testler](../tests/admission.test.ts) |
| Başka etkinliğe veya başka kişiye ait kayda erişim | Organizasyon, rapor, işlem ve dosya sorgularında etkinlik sınırı uygulanır. Eğitmen kişisel hakedişini görebilir. Kendi tarifesini ve ödemesini yönetemez. Jüri kimliği oturumdan alınır. Kendi takımının oyununu puanlayamaz. | [Ücret](../tests/pay.test.ts) · [Yetki](../tests/auth.test.ts) · [Jüri](../tests/games.test.ts) · [Rapor](../tests/stats.test.ts) |
| Eski ekip yetkisi, erken tema ve süre dışı teslim | Etkin takım üyeliği sorgulanır. Fikir kartları yalnız sahibine ve takım kurulduğunda aynı ekibe görünür. Tema ve teslim takvimi sunucu saatine bağlıdır. Sürüm, jüri kilidi ve yayın onayı ayrı kayıt adımlarıdır. | [Takımlar](../tests/teams.test.ts) · [Teslim](../tests/submission.test.ts) · [Arşiv](../tests/archive.test.ts) |
| Aynı anda gelen işlemler | SQLite `BEGIN IMMEDIATE` ile kritik kontrol ve güncelleme tek işlemde yapılır. Benzersiz anahtarlar aynı etkinlikte yinelenen oyu ve aynı derste ikinci yoklamayı engeller. Ödemelerde kayıt sürümü ve onaylı tarife saklanır. | [İşlemler](../server/base.ts) · [Yoklama](../tests/learn.test.ts) · [Oy](../tests/games.test.ts) · [Ödeme](../tests/pay.test.ts) |
| İstenmeyen istekler ve veri enjeksiyonu | Yazma istekleri özel başlık gerektirir. Tarayıcının gönderdiği `Origin` ve `Sec-Fetch-Site` kontrol edilir. Zod giriş doğrulaması, parametreli SQL, sınırlı filtre ve sıralama seçenekleri, HTML çıkışında `esc` ve metin ataması kullanılır. Uygulama betikleri ana sayfada aynı kaynakla sınırlıdır. | [HTTP katmanı](../server/app.ts) · [İstemci](../client.js) · [Form ve oturum](../tests/auth.test.ts) · [Dışa aktarma](../tests/stats.test.ts) |
| Sahte belge, özel dosyanın ifşası veya onaysız medya | Dosya doğrulaması ve erişim kuralları aşağıda açıklanır. Sertifika doğrulaması kod ile yapılır. İptal edilen kod geçersizdir ve doğrulama yanıtı kişisel bilgi vermez. PDF'yi yalnız belge sahibi indirebilir. | [Dosya](../tests/files.test.ts) · [Albüm](../tests/album.test.ts) · [Sertifika](../tests/docs.test.ts) |
| E-posta hizmetinin kesilmesi | Kabul ve bildirim kaydının yazılması tek işlemdir. Gönderim hatası kabulü silmez. SMTP yapılandırılmışsa kuyruk en fazla üç otomatik deneme yapar. Organizatör kendi etkinliğindeki başarısız genel gönderimleri yeniden kuyruğa alabilir. | [Posta kuyruğu](../server/alerts-mail.ts) · [Kesinti testi](../tests/alerts.test.ts) |

## Oturumlar, trafik ve gizli bilgiler

- Oturum 12 saatte sona erer. Çerez `HttpOnly`, `SameSite=Lax` ve `Path=/` ile ayarlanır. Üretimde adı `__Host-ada` olur ve `Secure` kullanılır. Sunucu oturum ve parola bağlantıları için 32 bayt rastgele değer üretir. Oturum ve anahtar tablolarında yalnız SHA-256 özetleri tutulur.
- Üretim HTTPS gerektirir. Önerilen kurulumda TLS bağlantısını Caddy sonlandırır. `TRUST_PROXY=1` yalnız bu tek vekil üzerinden erişilen uygulama içindir. API sınırı test dışında IP başına dakikada 360 istektir. Sağlık denetimi bu sınırın dışında kalır. JSON gövdesi en fazla 256 KiB olabilir.
- Helmet başlıkları, içerik türünün tarayıcı tarafından yeniden yorumlanmasını ve ana sayfanın başka bir çerçevede açılmasını sınırlar. API yanıtları normalde `private, no-store` ile döner. Uygulama kökünden yalnız tanımlanmış giriş dosyaları ile `assets` ve `pages` dizinleri sunulur.
- Özel e-posta kuyruğunda alıcı ve tek kullanımlık bağlantı içeren ileti AES-256-GCM ile şifrelenir. Anahtar `MAIL_SECRET` değerinden türetilir. Özel işlerin gövdesi organizatör ekranına gitmez. Gönderilen iletinin gövdesi temizlenir. Normal bildirim metinleri veritabanında okunabilir.
- `audit_log` kritik işlemlerin zamanını, etkinliğini, varsa işlemi yapan kullanıcıyı ve sınırlı işlem ayrıntısını saklar. Transkript okumaları da kayıt altındadır. Parola, çerez, bağlantı anahtarı ve belge içeriğini loglara, ekran görüntülerine veya destek mesajlarına eklemeyin. Genel hata yanıtlarında yığın izi gösterilmez.

## Dosya yükleme ve oyun yalıtımı

[Dosya denetimi](../server/file-checks.ts) uzantı, bildirilen MIME türü, içerik ve yükleme amacını doğrular. Bir istekte bir dosya kabul edilir. Sunucu aynı anda en çok dört yüklemeyi işler. Her kullanıcı için etkinlik başına toplam 200 MiB ve 500 dosya sınırı vardır.

| İçerik | Uygulanan sınır |
|---|---|
| Transkript ve PDF materyal | 10 MiB. PDF ayrıştırması ayrı iş parçacığında yapılır. Belge 1–500 sayfa içermelidir. Şifreli belgeler, betik, ek dosya ve belirlenen etkin işlem türleri reddedilir. |
| JPEG, PNG ve WebP | 10 MiB ve en fazla 36 megapiksel girdi. Görsel 1920 × 1920 sınırında WebP olarak yeniden kodlanır. Özgün fotoğraf meta verileri taşınmaz. |
| MP4 ve WebM | 40 MiB. İmza ve kapsayıcı yapısı denetlenir. Video yeniden kodlanmaz. |
| Düz metin materyal ve bağımsız HTML5 oyunu | 10 MiB. UTF-8 doğrulaması yapılır. Oyun dosyası için HTML belge yapısı da kontrol edilir. |

[Dosya servisi](../server/files.ts) yüklemeyi UUID ile veritabanında tutar. Yükleyen kişinin yetkisini taramadan sonra yeniden kontrol eder. Kullanıcıdan gelen dosya adı disk yolu olarak kullanılmaz. Transkript sahibine ve başvuruya bağlandıktan sonra ilgili etkinliğin yetkili yöneticilerine açılır. Albümde herkese açık erişim için onay ve genel görünürlük birlikte gerekir. Dosya adresi bilinse bile her indirmede erişim kuralı tekrar uygulanır.

Üretimde ClamAV olumsuz sonuç verirse veya tarama tamamlanamazsa yükleme kaydedilmez. Yerelde `CLAMSCAN_PATH` tanımlı olmadığında gerçek antivirüs taraması yapılmaz. Yerel dosya kontrolleri ile zararsız test işaretinin reddi, gerçek antivirüs taramasının kapsamını karşılamaz.

[Oyun sunumu](../server/submission.ts) normal indirmede HTML dosyasını ikili ek olarak verir. Oynatma yolu yalnız yetkili iframe isteğine HTML döndürür. Hem yanıt başlığı hem [oynatıcı](../pages/submission.js) sadece `allow-scripts` izni verir. Aynı kaynak ayrıcalığı verilmez. Oyunun ağ bağlantıları, form gönderimleri ve dış nesneleri içerik güvenlik politikasıyla sınırlandırılır. [Tarayıcı testi](../tests/submission.e2e.ts) oyun betiğinin çalıştığını, üst sayfa belgesinin, yerel depolamanın ve oturum API'sinin okunamadığını kontrol eder. Bu denetim, oyun kodunun işlemci tüketimini veya harici bir indirme bağlantısının içeriğini garanti etmez.

## Kişisel veriler ve saklama

**Herkese açık içerik.** Genel arşiv katılımcı toplamını, ekiplerin ad ve büyüklüklerini, görevli adlarının baş harflerini, yayımlanan oyunları ve onaylı genel medyayı sunar. Herkese açık albümde yazarın ilk adı ve sonraki adlarının baş harfleri gösterilir. Geçerli belge kodunu bilen kişi belge sahibinin adı ve belge ayrıntılarını görebilir. Bu nedenle belge kodunu ve karekodunu yalnız doğrulama amacıyla paylaşın.

**Özel veriler.** Başvuru, telefon, öğrenci numarası, not, transkript, özel değerlendirme ve ücret verileri genel arşive girmez. Yöneticiler dışa aktardıkları raporları sınırlı erişimli bir klasörde tutmalıdır. Yorumlar, medya açıklamaları, oyun kredileri ve harici bağlantılar yayın öncesinde kişisel bilgi açısından incelenmelidir. SQLite dosyası, işlem günlüğü ve yedeklerin tamamı uygulama düzeyinde şifrelenmez. Veri birimini ve yedekleri ayrıca koruyun.

**Tarayıcıda kalan bilgiler.** Yeni arayüz görünüm, rol tercihi ve oyun yer imleri için yerel depolamayı kullanır. Önceki prototip ile aynı adreste çalıştırıldığında eski tarayıcı kayıtları sunucuya taşınmaz. Paylaşılan cihazlarda eski başvuru taslaklarını ve indirilen raporları ayrıca kontrol edin.

**Temizlik.** Sunucu başlangıçta ve günde bir kez, iş kaydına veya başvuru taslağına bağlanmamış 24 saatten eski dosyaları temizler. [Arşiv temizleme aracı](../scripts/purge-private.ts) varsayılan olarak bitişinin üzerinden 365 günden fazla geçen arşivleri kapsar. Kurumun belirlediği gün sayısı `PRIVATE_RETENTION_DAYS` ile değiştirilebilir. Aracı doğru `DATABASE_PATH` ile bakım sırasında çalıştırın. Önce aday etkinlikleri ve kayıt sayılarını kontrol edin.

```sh
node --import tsx scripts/purge-private.ts
```

Yalnız silme kararı verildiğinde aynı komuta `--apply` eklenir. Bu işlem ilgili taslak ve transkriptleri siler, başvuruların dosya bağını kaldırır ve sayıları denetim kaydına yazar. Başvurunun diğer alanları, geçmiş kararlar, hesaplar, finans ve denetim kayıtları kalır. Eski yedekler bu işlemle değişmez. Bu kayıtlar ve yedekler için ayrıca saklama ve imha takvimi belirlenmelidir.

## Teslimde doğrulama ve kalan sınırlar

Proje kökünde `npm run check` ve `npm test` çalıştırın. HTML5 yalıtımını yüklü Chrome ile ayrıca sınayın.

```sh
NODE_ENV=test node --import tsx --test tests/submission.e2e.ts
```

- Üniversite e-posta alanlarının güncelliği kurum tarafından doğrulanmalıdır. OBS bağlantısı yoktur. Aktif öğrenciliği organizatör belgeden kontrol eder.
- Kısa ömürlü yoklama kodu fiziksel konumu kanıtlamaz. Halk oylamasının benzersizlik sınırı etkinlik ve doğrulanmış hesap çiftidir. Bir kişinin birden fazla doğrulanmış adrese sahip olması otomatik olarak saptanmaz.
- Tek uygulama süreci için tutulan genel hız ve eş zamanlı yükleme sayaçları ayrı sunucular arasında paylaşılmaz. Yükü birden fazla örneğe dağıtmadan önce ortak kota ve görev koordinasyonu gerekir.
- Gerçek sunucuda alan adı ve TLS, örnek hesapların kapalı olması, postanın doğru kişiye ulaşması, güncel imzalarla virüs taraması ve ayrı ortamda geri yükleme ayrıca doğrulanmalıdır. Bağımlılıkları kilit dosyasıyla kurun ve sürüm değişikliklerinde `npm audit --omit=dev` denetimini tekrarlayın.

# Jam Adası güvenlik raporu

## Kapsam ve sınırlar

İnceleme, uygulamadaki güvenlik kontrollerini ve bunları sınayan yerel testleri kapsar. Teslim paketi tek Node.js süreci ve yerel SQLite veritabanı için hazırlanmıştır. İnternete açık sunucu, gerçek öğrenci hesabı, kurumsal posta servisi ve canlı antivirüs imzaları bu incelemede kullanılmadı. Yerel testler bağımsız bir sızma testi veya mevzuata uygunluk denetimi yerine geçmez.

## Ortamlar ve değerlendirme hesapları

| Ortam | Veritabanının varsayılan yolu | Giriş ve kullanım |
| --- | --- | --- |
| Yerel gösterim | `data/development.sqlite` | Yalnız sentetik kayıtlar. Hızlı rol seçimi ve ekranda deneme bağlantısı yerel demoya özgüdür. |
| Otomatik test | Bellek içi SQLite | Üretim ve kurtarma senaryolarında ayrıca geçici disk dosyaları kullanılır. |
| `JAM_MODE=production` | `data/production.sqlite` | İlk yönetici ve bir başlangıç etkinliği ile açılır. Örnek hesap eklenmez. |
| `JAM_MODE=evaluation` | `data/evaluation.sqlite` | Üç sentetik etkinlik ve ayrı parolalı rol hesapları oluşturulur. Yönetici ayrıca kurulur. |

İki sunucu kurulumunda da `NODE_ENV=production` kullanılır. HTTPS, güvenli oturum çerezi, rol denetimi ve dosya taraması geçerlidir. Parolasız giriş kapalıdır. [Uygulama](../server/app.ts) ve [yedekleme aracı](../scripts/backup.ts), veritabanının ortam işaretini kontrol eder. Değerlendirmeyi ayrı bir sunucu adresinde, ayrı veri biriminde ve yalnız örnek verilerle yürütün. Gerçek öğrencilerin kayıtlarını veya belgelerini bu ortama taşımayın.

1. [Dağıtım kılavuzundaki](DAGITIM.md) alan adı, yönetici, posta ve tarama ayarlarını hazırlayın. Değerlendirme sunucusunun `.env` dosyasında `JAM_MODE=evaluation` kalmalıdır. İlk kurulum için güvenilir bir makinede, eşitlenmeyen şifreli bir dizinde çalışın.

   ```sh
   umask 077
   npm run evaluation:prepare
   docker compose --env-file .env --env-file data/evaluation-setup/bootstrap.env up -d --wait --build
   ```

2. [Hazırlık aracı](../scripts/evaluation.ts) yalnız sahibine açık iki dosya üretir. `data/evaluation-setup/hesaplar.tsv` dokuz hesabın **açık parolalarını** içerir. `bootstrap.env` ilk yüklemede kullanılan parola özetlerini taşır. İkisini de Git'e, dağıtım paketine, destek kayıtlarına veya veritabanı yedeğine eklemeyin. Bu komut mevcut hesapların parolasını değiştirmez.
3. Yönetici hesabıyla ve örnek bir rolle ayrı tarayıcı profillerinde giriş yapın. Örnek hesaplar sistem yöneticisi yetkisi almaz. Başvuru için yalnız önceden tanımlanan iki örnek aday `@example.test` istisnasından yararlanır. Bu alan adıyla genel kayıt yapılamaz. Bu adreslere SMTP ile posta gönderilmez. Daveti uygulama içindeki **Başvuru durumum** ekranından yanıtlayın.
4. Girişleri doğruladıktan sonra `ADMIN_EMAIL`, `ADMIN_PASSWORD` ve varsa `EVALUATION_HASHES` değerlerini çalışma ayarlarından çıkarın. İlk yükleme dosyasını kullanmadan `docker compose --env-file .env up -d --force-recreate --no-deps --wait app` çalıştırın. Aynı üç etkinlik ve rol hesaplarının korunduğunu doğrulayın.
5. Yalnız gereken hesapları değerlendiriciye özel, süreli bir paylaşım üzerinden iletin. Yönetici kimlik bilgilerini listeden ayrı tutun. Teslim alındığı doğrulanınca açık listeyi, yükleme dosyasını ve geçici kopyalarını kaldırın. Çöp kutusu, eşitlenmiş klasör, sürüm geçmişi ve anlık görüntüleri de kontrol edin. Silinen bir dosyanın tüm fiziksel kopyalarının yok olduğu varsayılamaz. Sızıntı şüphesinde ilgili hesapları devre dışı bırakın, oturumları iptal edin ve yeniden erişim vermeden önce parolaları değiştirin.

`EVALUATION_DAYS` ilk kurulumdaki başvuru ve yarışma takvimini belirler. Varsayılanı 30 gündür. Bu süre hesapları kapatmaz ve verileri silmez. Gösterim bitince sistem yöneticisi erişimi ayrıca sonlandırmalıdır.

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
- Hesap etkinleştirme bağlantısı ile [etkinlik katılım daveti](../server/admission.ts) ayrı kayıtlardır. Davetin süresi etkinliğin yanıt süresine bağlıdır. Bağlantı yalnız davet edilen doğrulanmış adayın oturumuyla kullanılabilir. Katılım onayı etkinlik rolünü açar. Yanıt veya süre aşımı eski davet bağlantısını geçersiz kılar.
- Özel e-posta kuyruğunda alıcı ve tek kullanımlık bağlantı içeren ileti AES-256-GCM ile şifrelenir. Anahtar `MAIL_SECRET` değerinden türetilir. Organizatör davetin konusunu ve teslim durumunu görebilir. Bağlantı ve özel ileti gövdesi bu ekrana gitmez. Gönderilen iletinin gövdesi temizlenir. Normal bildirim metinleri veritabanında okunabilir.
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

### Saklama ve silme planı

Kurum, veri grubuna göre saklama süresini ve istisnaları onaylar. Aşağıdaki süreler yazılımın davranışı veya önerilen işletim uygulamasıdır. Kurumun onayladığı süreleri, sorumluları ve sonraki kontrol tarihini işletim kaydında tutun.

| Veri grubu | Zaman ve sorumlu | Uygulama ve işlem |
| --- | --- | --- |
| Bağlantısız yüklemeler | Sunucu başlangıcında ve günde bir kez | Sunucu hiçbir kayda veya sahibinin başvuru taslağına bağlı olmayan, 24 saatten eski dosyaları temizler. |
| Posta kuyruğu | Posta görevi çalıştıkça | Süresi dolan özel hesap işleri silinir. Süresi biten iletilerin gövdeleri temizlenir. Normal gönderim ve davet geçmişi 180 gün sonra silinir. Uygulama içi bildirimler ayrı tutulur. |
| Transkript ve başvuru taslağı | Sistem yöneticisi, arşiv bitiş tarihinden itibaren varsayılan 365 gün geçince | Aşağıdaki bakım komutu ile ön izleme ve onaylı silme yapılır. Otomatik zamanlayıcı yoktur. |
| Başvuru bilgisi, iletişim, puanlar, hesap ve medya | Organizatör her dönem sonunda kullanım amacını ve erişimleri gözden geçirir | Gereksiz erişimleri kapatır. Süresi dolan kayıtlar için yetkili işletmeci, arşiv ve tekrar başvuru ilişkilerini kontrol ederek silme veya anonimleştirme planlar. Toplu otomatik silme yoktur. |
| Ücret, ödeme ve denetim kayıtları | Mali işler ve sistem yöneticisi kurumun saklama takvimine göre inceler | Süre dolana kadar erişim yetkili kişilerle sınırlıdır. İmha kararı ayrıca kaydedilir. Arşiv temizleme komutu bu satırları korur. |
| Dışa aktarımlar ve yedekler | Raporu alan kişi iş bitiminde, yedek sorumlusu her yedek çevriminde | Geçici indirmeleri kaldırın. [Yedek takvimine](YEDEKLEME.md) göre süresi dolan bağımsız kopyaları ve geri yükleme öncesi kopyaları ayrıca imha edin. |
| Değerlendirme verileri | Sunucu sorumlusu gösterim sonunda | Örnek hesapları kapatın ve paylaşım bağlantılarını iptal edin. Gerekli inceleme süresi dolunca yalnız bu ortama ait veritabanı, dosyalar, geçici kopyalar ve yedekleri imha edin. |

### Arşiv bakımının doğrulanması

[Arşiv temizleme aracı](../scripts/purge-private.ts) için kurumun onayladığı gün sayısını `PRIVATE_RETENTION_DAYS` ile belirtin. Bakım sırasında önce `DATABASE_PATH` ve ortamı kontrol edin. Compose kurulumunda aşağıdaki komut yalnızca etkilenecek etkinlikleri ve kayıt sayılarını listeler.

```sh
docker compose exec -T -e PRIVATE_RETENTION_DAYS=365 app node --import tsx scripts/purge-private.ts
```

Silme kararı kayıtlıysa ve listedeki tüm etkinlikler kapsama giriyorsa aynı komutun sonuna `--apply` ekleyin. İşlem başvuruların dosya bağını kaldırır, taslaklarla transkriptleri siler ve sayıları `retention.purge` kaydına yazar. Ön izlemeyi tekrarlayın. İmha kaydına kişi bilgisi yerine tarih, sorumlu, veri grubu, etkinlik ve işlem sayısını yazın. Eski yedekler değişmez. Geri yüklemede aynı silme kararlarını yeniden uygulayın.

## Teslimde doğrulama ve kalan sınırlar

Proje kökünde `npm run check` ve `npm test` çalıştırın. [Değerlendirme testi](../tests/evaluation.test.ts) özel dosya izinlerini, farklı rol parolalarını, üç etkinliği, kapalı hızlı girişi ve ortam ayrımını denetler. [Yerel TLS testi](../tests/https-mail.integration.ts) geçici sertifikayla HTTPS ve SMTPS üzerinden kayıt ve etkinleştirmeyi sınar. [Yerel sunucu denemesi](TEST.md#yerel-sunucu-denemesi) dosya taramasını ve yeniden başlatma sonrasındaki erişim kararlarını sınar. Oyun yalıtımı testi için Chrome gerekir.

```sh
npm run test:tls
NODE_ENV=test node --import tsx --test tests/submission.e2e.ts
```

- Üniversite e-posta alanlarının güncelliği kurum tarafından doğrulanmalıdır. OBS bağlantısı yoktur. Aktif öğrenciliği organizatör belgeden kontrol eder.
- Kısa ömürlü yoklama kodu fiziksel konumu kanıtlamaz. Halk oylamasının benzersizlik sınırı etkinlik ve doğrulanmış hesap çiftidir. Bir kişinin birden fazla doğrulanmış adrese sahip olması otomatik olarak saptanmaz.
- Tek uygulama süreci için tutulan genel hız ve eş zamanlı yükleme sayaçları ayrı sunucular arasında paylaşılmaz. Yükü birden fazla örneğe dağıtmadan önce ortak kota ve görev koordinasyonu gerekir.
- Gerçek sunucuda alan adı ve TLS, parolasız girişin kapalı olması, yetkili deneme adresine posta teslimi, güncel imzalarla virüs taraması ve ayrı ortamda geri yükleme ayrıca doğrulanmalıdır. Bağımlılıkları kilit dosyasıyla kurun ve sürüm değişikliklerinde `npm audit --omit=dev` denetimini tekrarlayın.

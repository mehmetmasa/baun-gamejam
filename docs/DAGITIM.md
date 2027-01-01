# Jam Adası’nı HTTPS ile yayımlama

Bu kurulum tek sunucuda bir uygulama örneği çalıştırır. Caddy, HTTPS isteklerini iç ağdaki Node.js uygulamasına iletir. Uygulama SQLite veritabanını ve yüklenen dosyaları `database` biriminde tutar. Ayrı bir FreshClam hizmeti, ClamAV imzalarını `definitions` biriminde günceller. Uygulama bu birimi salt okunur bağlar.

Arayüzü ayrı yayımlamak için önce [Vercel kurulumundaki](VERCEL.md) iki alan adını belirleyin. Değerlendirme kurulumu için aşağıdaki üretim başlatma komutları yerine sayfanın sonundaki ilk açılış adımlarını kullanın.

## İlk kurulum

1. Docker Engine ve Docker Compose bulunan bir sunucuda proje klasörünü açın. Alan adının DNS kayıtlarını sunucuya yönlendirin. Caddy için TCP 80 ve 443’ü, HTTP/3 kullanılacaksa UDP 443’ü açın. Uygulamanın 4173 portunu dışarıya açmayın.
2. Sunucudan paket kayıtlarına, ClamAV imza sunucularına, sertifika sağlayıcısına ve SMTP hizmetine çıkışa izin verin. SQLite birimi için kalıcı yerel disk ayırın. Yüklenen dosyalar, geçici veritabanı kayıtları ve yedeklerin boyutunu hesaba katın.
3. İlk kurulumda aşağıdaki komutları çalıştırın. Var olan bir `.env` dosyasını koruyun. Üretilen anahtarı `MAIL_SECRET` alanına yazın ve güvenli bir yerde ayrı yedekleyin.

```sh
umask 077
cp -n .env.example .env
chmod 600 .env
openssl rand -hex 32
```

| Değişken | Değer ve kullanım |
| --- | --- |
| `JAM_DOMAIN` | Yalnızca sunucu adı. Caddy bu alanı dinler. |
| `JAM_PUBLIC_DOMAIN` | Ayrı arayüzün alan adı. Boşsa Compose, `PUBLIC_URL` için `JAM_DOMAIN` kullanır. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | İlk açılışta sistem yöneticisinin e-posta adresi ve en az 12 karakterli benzersiz parolası. İlk girişten sonra kaldırılır. |
| `STUDENT_DOMAINS` | BAÜN tarafından onaylanan öğrenci e-posta alanları. Birden fazla alan için virgül kullanın. Örnek dosyadaki alanı kurumla doğrulayın. |
| `MAIL_FROM`, `SMTP_URL` | Göndermeye yetkili olduğunuz adres ve sağlayıcının TLS bağlantı adresi. Örnek biçim `smtps://kullanici:parola@smtp.example.org:465`. Kullanıcı adı ve paroladaki özel karakterleri URL için kodlayın. |
| `MAIL_SECRET` | En az 32 karakterli şifreleme anahtarı. Değişirse önceki anahtarla şifrelenmiş, bekleyen doğrulama ve sıfırlama iletileri açılamaz. |

Compose `.env` değerlerini çalışma anında ilgili hizmete aktarır. Parolalarda `$` gibi karakterler varsa değeri tek tırnak içine alın. Ortam dosyasını, tam Compose çıktısını ve sunucu yedeklerini paylaşmayın.

## Başlatma ve kabul kontrolü

```sh
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
docker compose logs --tail=50 signatures app caddy
docker compose exec -T app clamscan --version
```

İlk indirme sırasında uygulama, ana ve günlük imza dosyalarının oluşmasını bekler. Dört gündür yenilenmemiş günlük imza dosyası sağlık denetimini geçemez. Caddy de uygulamanın sağlık denetimini geçmesini bekler. İndirme başarısız olursa `signatures` günlüklerini ve sunucunun ağ çıkışını inceleyin. Sorun giderildikten sonra başlatma komutunu tekrarlayın.

- Tarayıcıda kendi alan adınız üzerinden `/api/health` yolunu açın. Geçerli bir TLS sertifikası ve `{"ok":true}` yanıtı beklenir.
- İlk yönetici hesabıyla giriş yapın. Üretimde örnek roller devre dışıdır. İlk etkinliğin başvuru ve yarışma tarihlerini, iletişim bilgilerini ve kontenjanlarını başvuruları duyurmadan önce kontrol edin.
- Kurumun deneme hesabıyla doğrulama e-postasını, bağlantının doğru alanda açıldığını ve zararsız bir örnek PDF yüklemesini kontrol edin. E-posta kuyruğunun teslim kaydını inceleyin. Virüs taraması başarısız olursa dosya yüklemesi durur.
- Giriş doğrulandıktan sonra `ADMIN_EMAIL` ve `ADMIN_PASSWORD` değerlerini `.env` dosyasından kaldırın. `docker compose up -d --force-recreate --no-deps --wait app` komutuyla uygulamayı yeniden oluşturun ve tekrar giriş yapın. Veritabanında etkin yönetici olduğu sürece ilk kurulum parolası gerekmez.

## İşletim ve güncelleme

- FreshClam günde 12 kez güncelleme denetler. `docker compose logs signatures` ve `docker compose exec -T app clamscan --version` ile imza tarihini izleyin. İmza dosyasının varlığı, güncelliğini tek başına göstermez.
- `database` biriminin disk doluluğunu, başarısız e-postaları ve HTTPS sağlık denetimini izleyin. Üretim verileri ve yedeklere yalnızca yetkili personel erişmelidir.
- Her yükseltmeden önce veritabanını yedekleyin. Uygulama çalışırken SQLite dosyasını tek başına kopyalamak son işlemleri dışarıda bırakabilir. Yedekleme aracını kullanın. Yedeği şifreleyip başka bir depolama alanına aktarın ve geri yüklemeyi ayrı bir ortamda sınayın.
- Yeni sürümü yüklerken `docker compose build --pull` ve `docker compose up -d --wait` çalıştırın. Uygulama açılışta eksik şema geçişlerini uygular. Sağlık denetimini, oturum açmayı ve başvuru durumlarını tekrar kontrol edin.
- `docker compose down` hizmetleri durdurur. `-v` seçeneği kalıcı veritabanını ve TLS anahtarlarını da siler. Güncelleme sırasında bu seçeneği kullanmayın.

### Kapsayıcıdan yedek alma

Aşağıdaki komutlar zaman damgalı bir kopyayı önce veri birimine, ardından sunucudaki özel bir klasöre kaydeder. Kopyanın şifrelenmiş hâlini sunucu dışında saklayın. Yedek dizinini proje dışında tutun.

```sh
umask 077
mkdir -p "$HOME/jam-yedek"
dosya="jam-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
docker compose exec -T app npm run backup -- "/app/data/$dosya"
docker compose cp "app:/app/data/$dosya" "$HOME/jam-yedek/$dosya"
```

Geri yüklemeden önce uygulamayı durdurun, mevcut veriyi ayrıca yedekleyin ve doğru sürümü seçtiğinizi kontrol edin. Veri birimindeki bir yedeği geri yüklemek için `docker compose run --rm --no-deps app npm run restore -- "/app/data/$dosya"` kullanın. Uygulamayı `docker compose up -d --wait` ile tekrar başlatın. Önce ayrı bir deneme ortamında kayıt sayılarını ve dosya erişimini doğrulayın.

## Compose dışındaki ortamlar

Ortam değişkenlerini hizmet yöneticisi üzerinden sağlayın. Uygulama kendi başına `.env` okumaz. Node.js 22.23 veya aynı ana sürümün daha güncel bir sürümüyle `npm ci --omit=dev` ve `npm start` çalıştırın. ClamAV ve güncel imzalarını ayrıca kurun.

| Değişken | Compose kurulumundaki değer |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST`, `PORT` | Kapsayıcı içinde `0.0.0.0` ve `4173`. Aynı makinede bir ters vekil kullanılıyorsa yalnızca `127.0.0.1` üzerinde dinleyin. |
| `TRUST_PROXY` | `1`. Uygulamaya erişen tek katman, istemcinin ilettiği başlıkları güvenli biçimde yenileyen ters vekil olmalıdır. |
| `PUBLIC_URL` | Uygulamanın dışarıdan erişilen tam HTTPS adresi. Doğrulama bağlantıları ve QR kodları bu adresi kullanır. |
| `DATABASE_PATH` | `/app/data/production.sqlite`. Yazılabilir, kalıcı bir dizin seçin. Geliştirme ve üretim veritabanlarını ayrı tutun. |
| `CLAMSCAN_PATH` | `/usr/bin/clamscan`. Tarama süreci uygulama kullanıcısıyla çalışır. |

## Dönem projesi için parola korumalı değerlendirme kurulumu

Bu kurulumda uygulama üretim ayarlarıyla çalışır. Değerlendiriciye dokuz örnek hesabın parolaları ayrı olarak verilir. Yönetici ilk kurulumda kendi kimliğiyle açılır. Ziyaretçiler oturum açmadan genel sayfaları görebilir. Gerçek öğrencilerin kayıtları için ayrı bir sunucu ve veri birimi kullanın.

1. Yukarıdaki ilk kurulum adımlarını tamamlayın. İlk açılıştan **önce** `.env` içinde `JAM_MODE=evaluation` ayarlayın. `EVALUATION_DAYS` için sunum tarihini kapsayan 1–120 gün arasında bir değer seçin. Varsayılan 30 gündür.
2. Proje kökünde Node.js ve npm ile aşağıdaki komutları çalıştırın. Üretim ortamı değişkenlerini kabuk geçmişine yazmayın.

```sh
umask 077
npm ci
npm run evaluation:prepare
docker compose --env-file .env --env-file data/evaluation-setup/bootstrap.env config --quiet
docker compose --env-file .env --env-file data/evaluation-setup/bootstrap.env up -d --build --wait
```

3. Oluşturulan `data/evaluation-setup/hesaplar.tsv` dosyasını özel bir parola kasasına aktarın. İlk kurulumdaki `bootstrap.env` yalnızca parola özetlerini içerir. İkisini de gizli tutun. Hazırlama komutu var olan dosyaların üzerine yazmaz. Bu dosyaları GitHub’a veya teslim ZIP’ine eklemeyin.
4. Yönetici ve örnek hesaplardan biriyle oturum açın. `ADMIN_EMAIL` ve `ADMIN_PASSWORD` değerlerini `.env` içinden çıkarın. **JAM_MODE=evaluation kalmalı.** `docker compose up -d --force-recreate --no-deps --wait app` komutuyla ilk açılış özetlerini kaldırın. Tekrar giriş yapıp kayıtların korunduğunu doğrulayın. Özel kopyaları güvenle sakladıktan sonra sunucudaki ilk kurulum dosyalarını kaldırın.
5. Gerçek HTTPS adresinizle `npm run check:live -- https://kamp.example.org` komutunu çalıştırın. Komutu sunucudaki sürümle aynı kaynak kodundan çalıştırın. Genel sayfa, HTTPS başlıkları, tarayıcı modülleri, stil dosyaları, seçili kapak, API, etkinlik tarihleri ve ziyaretçiye gösterilen arşiv puanları sınanır. Özel rol akışları için [demo adımlarını](DEMO.md) uygulayın. Posta ve dosya taramasını ayrıca doğrulayın.

Bu modda veritabanı `/app/data/evaluation.sqlite` olur. Jam Adası başvurusu ve Kış Jam’i teslim penceresi ilk kurulum tarihine göre açılır. Kış Jam’i ilk açılışta bir gündür sürmektedir. Varsayılan kurulumda toplam 31 günün 30 günü kalır. Yeniden başlatma bunları uzatmaz. Örnek kullanıcılar için `@example.test` alanına posta gönderilmez. Uygulama içi bildirimleri ve **Başvuru durumum** ekranını kullanın. Gerçek posta teslimini yalnızca kurumun yetkilendirdiği bir deneme adresinde ve sentetik belgelerle kontrol edin.

Gerçek kamp kurulumunda `JAM_MODE=production` ve `/app/data/production.sqlite` kullanılır. Bu ortamın başlangıç verisi tek etkinlikten oluşur. Her iki üretim seçeneğinde de parolasız giriş kapalıdır. Hatalı veritabanı seçimi açılış, yedekleme, geri yükleme ve özel belge temizlemede reddedilir.

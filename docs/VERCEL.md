# Arayüzü Vercel’de yayımlama

Jam Adası iki şekilde çalışır. [Tek sunucu kurulumu](DAGITIM.md) tüm siteyi Caddy üzerinden sunar. Bu sayfadaki kurulumda ise ziyaretçi Vercel adresini açar. Vercel statik arayüzü sunar ve `/api/*` isteklerini HTTPS üzerinden kalıcı diskli sunucuya iletir. Tarayıcı tek adres kullandığı için mevcut oturum çerezi, CSRF denetimi ve dosya izinleri korunur.

SQLite bu projenin ilişkisel veri tabanıdır. Dosya yüklemeleri de aynı veri tabanında saklanır. Node süreci sıradaki e-postaları, süre dolumlarını ve sertifikaları işler. Vercel Functions dosya sistemi kalıcı SQLite depolaması sunmaz. [Dosya sistemi](https://vercel.com/docs/functions/runtimes#file-system-support) Fonksiyonların varsayılan 4,5 MB gövde sınırı da 10 MiB transkript ve 40 MiB video için yetersizdir. [İstek ve yanıt sınırları](https://vercel.com/docs/functions/limitations#request-body-size)

## 1. Adresleri belirleyin

Aşağıdaki örneklerdeki alanları kendi adreslerinizle değiştirin. Önce Vercel projesinin kalıcı üretim alanını seçin. Geçici ön izleme alanlarını canlı API’ye bağlamayın.

| Nerede | Ayar | Örnek değer |
| --- | --- | --- |
| API sunucusunda `.env` | `JAM_DOMAIN` | `api.example.org` |
| API sunucusunda `.env` | `JAM_PUBLIC_DOMAIN` | `kamp.example.org` |
| API sunucusunda `.env` | `JAM_MODE` | Dönem projesi sunumu için `evaluation` |
| Vercel projesinde Production | `JAM_API_ORIGIN` | `https://api.example.org` |

Vercel’de yalnızca `JAM_API_ORIGIN` gerekir. Değerde yol, `/api`, parola veya sorgu bulunmamalıdır. Tarayıcının açtığı alanı buraya girerseniz yönlendirme döngüsü oluşur. Sunucudaki Compose, `PUBLIC_URL` değerini `https://kamp.example.org` olarak üretir. Bu değer uygulama bağlantıları, QR kodları ve yazma isteklerindeki kaynak denetimi için kullanılır. Caddy sertifikayı API alanı için alır.

## 2. API’yi kurun

1. Kalıcı diski olan sunucuda [kurulum ve değerlendirme hesapları](DAGITIM.md) adımlarını izleyin. DNS, SMTP, ClamAV ve yönetici hesabını burada hazırlayın. Parolaları, `MAIL_SECRET`, SMTP ayarlarını, veritabanını ve `data/evaluation-setup` dizinini Vercel’e yüklemeyin.
2. API alanında `/api/health` yolunu açın. Geçerli bir TLS sertifikası ve `{"ok":true}` yanıtını doğrulayın. Örnek etkinliklerle giriş denemesini aşağıdaki adımlardan sonra **arayüz adresinden** yapın.
3. Üretim ortamını güncellerken önce [yedek alın](YEDEKLEME.md). İstemci ile API için aynı sürümü kullanın.

## 3. Arayüzü kurun

Vercel’e [GitHub deposunu](https://github.com/mehmetmasa/baun-gamejam) aktarın. Proje kökünü depo kökü, çerçeveyi **Other** olarak bırakın. Yukarıdaki üretim değişkenini ekleyin. Kök dizindeki [vercel.mjs](../vercel.mjs) derleme için `npm run build`, çıktı için `dist` kullanır. [Programlanabilir yapılandırma](https://vercel.com/docs/project-configuration/vercel-ts) Dosya aynı zamanda `/api/:path*` isteklerini başka bir HTTPS adresine yönlendirir. [Harici yönlendirmeler](https://vercel.com/docs/routing/rewrites)

İsterseniz sadece istemciyi içeren dağıtım paketini açıp içindeki proje kökünü aynı ayarlarla kullanabilirsiniz. `dist` tek başına API yönlendirmesini içermez. Derleme adımından sonra çıktı dizinine sadece [izin verilen arayüz dosyaları](../scripts/build-client.mjs) gelir. Sayfalar `#/` ile açıldığı için genel bir SPA yönlendirmesi eklemeyin. Hedef değiştiğinde yeniden derleyin. API’si olmayan bir ön izleme derlemesi eksik yapılandırma hatası verir.

## 4. Canlı adresi sınayın

Yayına aldığınız sürümün tam kaynak deposunda `npm ci` yaptıktan sonra ziyaretçinin gördüğü adresle çalıştırın. Komut yerel modülleri, stil dosyalarını ve seçili kapağı yayımlanan dosyalarla bayt bayt karşılaştırır.

```sh
npm run check:live -- https://kamp.example.org
```

Bu salt okunur kontrol HTTPS sertifikasını, güvenlik başlıklarını, ana sayfayı, API’yi, oturum önbelleğini ve üç örnek aşamayı denetler. Arşivde sonuçların ve puanlı bir oyunun ziyaretçiye açık olmasını da kontrol eder. Devamında aşağıdaki işlemleri sentetik kayıtlarla doğrulayın.

- Oturum açın, sayfayı yenileyin ve çıkış yapın. Yazma işlemlerinde 403 alırsanız `JAM_PUBLIC_DOMAIN` ile adres çubuğunu karşılaştırın.
- İki ayrı ağdan oturum ve istek sınırlarını kontrol edin. Caddy arkasındaki uygulama bir vekile güvenir. Ek vekil, istemcileri aynı IP’den gelmiş gibi gösterebilir. Başlıkları ve gerçek ağ yolunu denetlemeden güvenilen vekil sayısını artırmayın.
- 10 MiB sınırının hemen altında bir PDF ve 40 MiB sınırının hemen altında bir video deneyin. Vekil boyut ve zaman sınırlarını, tarama sonucunu, özel dosya yetkisini ve oyun çerçevesini sınayın. Aktarım engellenirse [tek sunucu seçeneği](DAGITIM.md) aynı istemciyi Caddy’den sunar.
- Deneme postasının doğru alana ulaştığını ve tek kullanımlık bağlantının arayüz adresini açtığını doğrulayın. Veriyi kaybetmeden API’yi yeniden başlatın. Doğrulanan kalıcı adresi teslim kaydına ekleyin.

`npm run test:tls` geçici sertifikalarla yerel HTTPS trafiğini, yönlendirmeyi ve posta teslimini sınar. Vercel ağı, alan adı ve kurumun servisleri için canlı kontrol ayrıca yapılır.

# Veritabanını yedekleme ve geri yükleme

Uygulama verileriyle yüklenen dosyalar aynı SQLite veritabanındadır. Yedekleme aracı, çalışan sunucudaki tamamlanmış işlemleri SQLite yedekleme API’si ile tutarlı bir kopyaya alır. İşlem günlüğündeki (WAL) kayıtlar da bu kopyaya girer. Sunucu çalışırken ana dosyayı doğrudan kopyalamak son işlemleri atlayabilir.

## Yedek alma

Proje dizininde uygulamayla aynı `NODE_ENV`, `DEMO` ve `DATABASE_PATH` ayarlarını kullanın. Varsayılan dosya geliştirmede `data/development.sqlite`, üretimde `data/production.sqlite` olur. Compose üzerinden çalıştırma adımları [dağıtım rehberinde](DAGITIM.md) yer alır.

```sh
umask 077
dosya="$HOME/jam-yedek/jam-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
npm run backup -- "$dosya"
```

- Yeni bir dosya adı seçin. Araç mevcut dosyanın üzerine yazmaz. Geçici kopya hedef dizininde oluşturulur. Son dosya, yalnız sahibine okuma ve yazma izniyle kaydedilir.
- Araç SQLite bütünlüğünü, yabancı anahtarları, temel geçiş kaydını, etkinlik ve dosya tablolarını, ayrıca örnek veri ortamının eşleştiğini kontrol eder. Başarısız doğrulamada yeni yedek yayımlanmaz.
- Kopyayı şifreli saklayın. Yedekler öğrenci belgelerini, hesap ve ücret kayıtlarını içerebilir. Uygulama bunları tek bir şifreli arşive dönüştürmez. Yedek dizinini proje dışında ve web erişimine kapalı tutun. Başka bir depolama alanına aktarırken dosyanın bütünlüğünü güvenilir bir kaynaktaki sağlama toplamıyla karşılaştırın.
- Kodu, uygun Git sürümünü, çalışma ayarlarını ve gizli anahtarları ayrıca saklayın. Proje arşivlerine canlı veritabanı ve gizli değerleri eklemeyin. Eski yedekler için saklama süresi belirleyin.

## Geri yükleme

1. Güvenilir bir kaynaktan gelen yedeği aynı uygulama sürümüyle ayrı bir ortamda deneyin. Üretim verisini örnek hesaplarla açmayın. Yedekleme ile geri yükleme arasında eklenen kayıtların nasıl korunacağını planlayın.
2. Uygulamayı ve diğer SQLite bağlantılarını durdurun. Görev zamanlayıcısının veya kapsayıcı yöneticisinin işlem sırasında uygulamayı yeniden başlatmayacağından emin olun. Hedefte mevcut veritabanı, güvenlik kopyası ve hazırlanacak yeni kopya için yeterli alan bırakın.
3. Doğru veritabanını seçip komutu çalıştırın. Aşağıdaki örnekte `dosya` önceki adımda oluşturulan yedeğin yolunu içerir.

```sh
npm run restore -- "$dosya"
```

4. Araç, kaynak veya hedefin yanında `-wal`, `-shm` ya da `-journal` uzantılı işlem dosyası bulursa durur. Bu dosyaları elle silmeyin. Beklenmedik kapanmadan sonra veritabanını önce SQLite ile kurtarıp bağlantıları düzgün kapatın. Dosya kontrolü bakım süresince yeniden bağlantı kurulmasını engellemez.
5. Hedef varsa araç önceki durumu `<hedef>.before-<benzersiz-kimlik>.sqlite` adıyla doğrulayıp korur. Sağlam bir güvenlik kopyası alınamazsa hedef değiştirilmez. Hasarlı bir veritabanını ve günlüklerini ayrı saklayıp temiz ve boş bir `DATABASE_PATH` seçin. Hazırlanan veritabanı, kontroller tamamlandığında aynı dosya sistemi üzerinde tek işlemle hedefe alınır.
6. Geri yüklenmiş veritabanında önceki oturumlar, aktivasyon ve parola bağlantıları, özel posta işleri ve geçici yoklama kodları temizlenir. Bekleyen ve gönderimi süren diğer postalar çift gönderimi sınırlamak için başarısız durumuna alınır. Kullanıcılar yeniden giriş yapar. Gerekli bağlantıları yeniden oluşturun ve posta kuyruğundan yalnızca gerçekten gönderilmemiş iletileri tekrar deneyin.
7. Yeniden başlatmadan önce yedek tarihinden sonra değişen parolaları, kapatılan hesapları, rol iptallerini, belge iptallerini ve silinen kişisel verileri gözden geçirin. Gerekli düzeltmelerden sonra sistemi açın. Sağlık yanıtını, başvuru ve teslim sayılarını, yetkili belge indirmeyi ve arşivdeki sonuçları kontrol edin. Güvenlik kopyasına da aynı erişim ve saklama kurallarını uygulayın.

## Kurtarma testi

```sh
NODE_ENV=test node --import tsx --test tests/backup.test.ts
```

Bu sınama, ayrı bir geçici dizinde sentetik veritabanı oluşturur. Açık WAL kaydı ile PDF içeriğinin taşınmasını, aynı adlı yedeğin korunmasını, ortam uyuşmazlığı ve açık bağlantının reddini, güvenlik kopyasını, geçici erişim kayıtlarının iptalini, boş hedefe kurtarmayı ve bozuk yabancı anahtarların reddini kontrol eder.

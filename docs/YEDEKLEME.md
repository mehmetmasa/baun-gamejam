# Veritabanını yedekleme ve geri yükleme

Uygulama verileriyle yüklenen dosyalar aynı SQLite veritabanındadır. Yedekleme aracı, çalışan sunucudaki tamamlanmış işlemleri SQLite yedekleme API’si ile tutarlı bir kopyaya alır. İşlem günlüğündeki (WAL) kayıtlar da bu kopyaya girer. Sunucu çalışırken ana dosyayı doğrudan kopyalamak son işlemleri atlayabilir.

## Ortamı seçme

Uygulama ile [yedekleme aracı](../scripts/backup.ts) aynı [ortam ayarlarını](../server/environment.ts) kullanır. `DATABASE_PATH` verilmişse varsayılan yolun yerini alır. Komutları doğrudan çalıştırırken ayarları kabuğa aktarın. npm komutları Compose için hazırlanan `.env` dosyasını kendiliğinden okumaz.

| Ortam | Ayarlar | Varsayılan dosya |
| --- | --- | --- |
| Yerel gösterim | `NODE_ENV=development`, `DEMO=true` | `data/development.sqlite` |
| Değerlendirme | `NODE_ENV=production`, `JAM_MODE=evaluation` | `data/evaluation.sqlite` |
| Gerçek kamp | `NODE_ENV=production`, `JAM_MODE=production` | `data/production.sqlite` |

Compose içinde veritabanı `/app/data` altındadır. Yedek ve geri yükleme işlemlerinde aynı Compose projesini ve aynı `JAM_MODE` değerini kullanın. [Dağıtım rehberi](DAGITIM.md) kapsayıcıdan yedek alma komutlarını içerir. Ortam işaretleri uyuşmazsa işlem durur. Bu durumda dosya yolunu ve seçilen ortamı kontrol edin. Veritabanının işaretlerini elle değiştirmeyin.

**Değerlendirme ortamında** ilk kurulumdan sonra `.env` içinde `JAM_MODE=evaluation` kalır. Mevcut veritabanının açılması veya geri yüklenmesi için `npm run evaluation:prepare` komutunu tekrarlamak gerekmez. Parola özetleri veritabanındadır. `data/evaluation-setup/hesaplar.tsv` ve `bootstrap.env` dosyalarını yedek paketine eklemeyin. [Değerlendirme hesaplarını koruma adımlarını](GUVENLIK.md) izleyin.

## Yedek alma

Aşağıdaki örnek, proje kökünde ve ortamı seçilmiş bir kabukta çalışır. Kopyayı yalnız yedek sorumlusunun eriştiği şifreli bir depolama alanına yazın.

```sh
umask 077
dosya="$HOME/jam-yedek/${JAM_MODE:-development}/jam-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
npm run backup -- "$dosya"
```

- Yeni bir dosya adı seçin. Araç mevcut dosyanın üzerine yazmaz. Geçici kopya hedef dizininde oluşturulur. Son dosya, yalnız sahibine okuma ve yazma izniyle kaydedilir.
- Araç SQLite bütünlüğünü, yabancı anahtarları, temel geçiş kaydını, etkinlik ve dosya tablolarını, ayrıca örnek veri ortamının eşleştiğini kontrol eder. Başarısız doğrulamada yeni yedek yayımlanmaz.
- Kopyayı şifreli saklayın. Yedekler öğrenci belgelerini, hesap ve ücret kayıtlarını içerebilir. Uygulama bunları tek bir şifreli arşive dönüştürmez. Yedek dizinini proje dışında ve web erişimine kapalı tutun. Başka bir depolama alanına aktarırken dosyanın bütünlüğünü güvenilir bir kaynaktaki sağlama toplamıyla karşılaştırın.
- Yedekle birlikte ortam adını, zamanı, kodun Git sürümünü ve bütünlük denetiminin sonucunu kaydedin. Çalışma ayarlarını ve gizli anahtarları erişimi sınırlı bir kasada ayrı tutun.

## Yedek takvimi ve imha

Yedek zamanlaması ve eski kopyaların silinmesi işletmecinin sorumluluğundadır. Yazılım kendiliğinden yedek almaz. Kurumun onayına sunulabilecek örnek plan aşağıdadır.

| Ne zaman | Sorumlu | İşlem |
| --- | --- | --- |
| Her gece ve sürüm yükseltmeden önce | Sunucu işletmecisi | Yedek alır, sonucu doğrular ve ayrı şifreli depoya aktarır. Başarısız işlemde önceki sağlam kopyayı korur. |
| Her hafta | Yedek sorumlusu | Son yedeği ayrı bir dizinde, doğru ortam ayarıyla ve dışarıya posta göndermeden geri yükler. Kayıt sayıları, dosya erişimi ve eski oturumların iptalini kontrol eder. |
| Her yedek çevriminde | Yedek sorumlusu | Örnek olarak son 30 günlük kopyaları tutar. Onaylı süreyi aşan kopyaları, geçici aktarım dosyalarını, `.before-*` kopyalarını ve depolama hizmetindeki eski sürümleri kontrol eder. |
| Değerlendirme sona erince | Sistem yöneticisi | Örnek hesapları kapatır. Değerlendirme için onaylanmış süre bitince bu ortama ait bağımsız kopyaları kaldırır. Gerçek kamp yedeklerini ayrı yönetir. |

İmha öncesi saklanması gereken istisnaları ve en az bir geçerli kurtarma noktasının kaldığını kontrol edin. Kapatılan bir ortamın tümüyle kaldırılması ayrı bir karardır. Süresi biten yedekleri ilgili depolama hizmetinin imha yöntemiyle kaldırın. Silme koruması olan kopyalar için erişimi sınırlayın ve son silme tarihini izleyin. İşlem sonunda kopya kimliğini, tarihi, sorumluyu ve sonucu kaydedin. Kişisel verileri veya gizli anahtarları bu kayda yazmayın.

## Geri yükleme

1. Güvenilir bir kaynaktan gelen yedeği aynı uygulama sürümüyle ayrı bir ortamda deneyin. Üretim verisini örnek hesaplarla açmayın. Yedekleme ile geri yükleme arasında eklenen kayıtların nasıl korunacağını planlayın.
2. Uygulamayı ve diğer SQLite bağlantılarını durdurun. Görev zamanlayıcısının veya kapsayıcı yöneticisinin işlem sırasında uygulamayı yeniden başlatmayacağından emin olun. Hedefte mevcut veritabanı, güvenlik kopyası ve hazırlanacak yeni kopya için yeterli alan bırakın.
3. Doğru veritabanını seçip komutu çalıştırın. Aşağıdaki örnekte `dosya` önceki adımda oluşturulan yedeğin yolunu içerir.

```sh
npm run restore -- "$dosya"
```

4. Araç, kaynak veya hedefin yanında `-wal`, `-shm` ya da `-journal` uzantılı işlem dosyası bulursa durur. Bu dosyaları elle silmeyin. Beklenmedik kapanmadan sonra veritabanını önce SQLite ile kurtarıp bağlantıları düzgün kapatın. Dosya kontrolü bakım süresince yeniden bağlantı kurulmasını engellemez.
5. Hedef varsa araç önceki durumu `<hedef>.before-<benzersiz-kimlik>.sqlite` adıyla doğrulayıp korur. Sağlam bir güvenlik kopyası alınamazsa hedef değiştirilmez. Hasarlı bir veritabanını ve günlüklerini ayrı saklayıp temiz ve boş bir `DATABASE_PATH` seçin. Hazırlanan veritabanı, kontroller tamamlandığında aynı dosya sistemi üzerinde tek işlemle hedefe alınır.
6. Yeniden başlatmadan önce yedek tarihinden sonra değişen parolaları, kapatılan hesapları, rol iptallerini, belge iptallerini ve silinen kişisel verileri gözden geçirin. Gerekli düzeltmeleri ve [arşiv temizliğini](GUVENLIK.md) tekrarlayın. Eski bir yedek, sonradan kaldırılan kayıtları ve eski parola özetlerini içerebilir.
7. Erişimi yeniden açmadan önce sağlık yanıtını, başvuru ve teslim sayılarını, yetkili belge indirmeyi ve arşivdeki sonuçları kontrol edin. Güvenlik kopyasına da aynı erişim ve saklama kurallarını uygulayın.

### Geri yükleme sonrası erişim

- **Oturumlar ve bağlantılar.** Araç önceki oturumları, hesap etkinleştirme ve parola sıfırlama anahtarlarını, geçici yoklama kodlarını ve özel kimlik doğrulama postalarını siler. Kullanıcılar yeniden giriş yapar. Gereken hesap bağlantılarını ve yoklama kodlarını yeniden oluşturun.
- **Kamp davetleri.** Araç katılım bağlantılarının doğrulama özetlerini temizler. Bekleyen davet postalarının gövdelerini siler ve sürelerini sona erdirir. Eski e-posta bağlantısı kullanılamaz. Davetin kendi yanıt süresi hâlâ açıksa doğrulanmış aday, hesabına giriş yapıp **Başvuru durumum** ekranından yanıt verebilir. Önceden onaylanmış katılım kaydı korunur.
- **Posta kuyruğu.** Bekleyen veya gönderimi süren işler çift gönderimi sınırlamak için başarısız durumuna alınır. Teslim kayıtlarını denetleyin. Yalnızca teslim edilmediği doğrulanan ve hâlâ geçerli olan iletileri yeniden deneyin.

## Kurtarma testi

```sh
NODE_ENV=test node --import tsx --test tests/backup.test.ts tests/evaluation.test.ts
```

[Kurtarma testi](../tests/backup.test.ts) geçici dizinde sentetik veritabanı kullanır. Açık WAL kaydı ile PDF içeriğinin taşınmasını, aynı adlı yedeğin korunmasını, ortam uyuşmazlığı ve açık bağlantının reddini, güvenlik kopyasını, geçici erişim kayıtlarının iptalini, boş hedefe kurtarmayı ve bozuk yabancı anahtarların reddini kontrol eder. [Değerlendirme testi](../tests/evaluation.test.ts) rol hesaplarını, ilk yükleme özetleri olmadan tekrar açılışı ve aynı dosyanın yanlış ortamda açılmamasını denetler.

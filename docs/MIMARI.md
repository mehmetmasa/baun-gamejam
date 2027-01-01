# Jam Adası · Yazılım mimarisi

Jam Adası tek bir Node.js sürecinde çalışan modüler bir web uygulamasıdır. Bir kişi aynı hesapla bir kampta eğitmen, başka bir kampta jüri üyesi olabilir. Bu nedenle her işlemde kimlik, seçili etkinlik ve işlem yapılacak kaynağın sahibi ayrı ayrı değerlendirilir.

```mermaid
flowchart LR
    UI["Tarayıcı<br/>main.js ve pages"] -->|"Aynı kökten HTTP"| HTTP["Express<br/>app.ts"]
    HTTP -->|"Oturum ve etkinlik"| AUTH["auth.ts ve base.ts"]
    HTTP -->|"Zod ile doğrulama"| DOMAIN["Başvuru, eğitim, takım,<br/>oyun ve diğer modüller"]
    AUTH --> DB[("SQLite")]
    DOMAIN -->|"Parametreli SQL ve tx"| DB
    DOMAIN -->|"İsteğe bağlı profil sorgusu"| GH["GitHub API"]
    DOMAIN --> FILES["Dosya inceleme<br/>PDF iş parçacığı, Sharp, ClamAV"]
    JOBS["index.ts<br/>Zamanlanmış görevler"] --> DB
    JOBS -->|"mail_outbox"| SMTP["SMTP sunucusu"]
```

## Kodda yol bulma

| Katman | Başlangıç noktası | Sorumluluğu |
| --- | --- | --- |
| Sayfa ve etkileşim | `index.html`, `main.js`, `pages/*.js` | Adresteki `#/…` bölümüne göre sayfa modülünü yükler. Varsa `load` veriyi alır, `render` görünümü üretir, `mount` olayları bağlar. Yeni bir geçiş başladığında eski isteğin görünümü ekrana yazılmaz. |
| Ortak arayüz | `core.js`, `styles.css`, `theme.css` | Metin kaçışını, diyalogları, bildirimleri, tipografiyi ve renkleri paylaşır. Etkinlik görünümü oturum yanıtındaki izinli ayarlardan gelir. |
| İstemci bağlantısı | `client.js` | JSON isteklerini, dosya yükleme ilerlemesini ve indirme bağlantılarını yönetir. Etkinlik seçimini istek başlığına taşır. |
| HTTP sınırı | `server/app.ts` | Her rotadan önce güvenlik başlıklarını, istek sınırlarını, etkinlik kapsamını ve oturumu kurar. Ortak hata işleyicisi istemciye Türkçe mesaj döndürür. |
| İş kuralları | `server/admission.ts`, `learn.ts`, `teams.ts`, `submission.ts`, `games.ts` ve diğer alan modülleri | Yetkiyi, girdileri ve izinli durum geçişlerini doğrular. Birbiriyle ilişkili değişiklikleri aynı veritabanı işleminde uygular. |
| Veri erişimi | `server/base.ts`, `server/migrations/`, `admission-store.ts`, `learn-data.ts` | Bağlantıyı, parametre bağlamayı, işlem sınırlarını ve temel şemayı sağlar. Alan sorgularının bir bölümü ilgili modülün içindedir. |
| Çalıştırma | `server/index.ts` | Dinleme adresini, ilk yönetici kurulumunu, zamanlanmış görevleri ve kapanış işlemini yönetir. Testler doğrudan `app.ts` içindeki Express uygulamasını kullanabilir. |

Arayüz tarayıcının yerel ES modüllerini kullanır. Tek sunucuda ayrı bir istemci derlemesi gerekmez. [Vercel kurulumu](VERCEL.md) için `npm run build` izin listesindeki istemci dosyalarını `dist` dizinine kopyalar. Bu kurulumda yalnızca API sunucusu SQLite dosyasını açar ve zamanlanmış görevleri çalıştırır. Tarayıcıda görünüm tercihleri, seçilen rol ve oyun yer imleri tutulabilir. Rol tercihi yalnızca oturumla gelen rol listesi içindeyse kullanılır. Başvuru, yoklama, puan, dosya, belge ve ücret kayıtlarının kaynağı sunucudur.

Sunucuda TypeScript, `strict` açıkken `npm run check` ile denetlenir. HTTP girdileri çalışırken Zod ile doğrulanır. `one<T>` ve `all<T>` sorgu sonuçları için tür belirtmeye izin verir. SQL sütun adlarının ve tüm dönüş tiplerinin doğruluğu derleyici tarafından garanti edilmez. Şema ile kod arasındaki uyumu entegrasyon testleri denetler.

## Bir başvurunun işlem sınırı

1. Öğrenci, izinli alan adındaki adresine gönderilen tek kullanımlık bağlantıyla hesabını etkinleştirir. Organizatör ayrıca transkripti inceleyerek öğrenciliği doğrular. OBS bağlantısı yoktur. Yerel denemede sentetik hesaplar ve deneme bağlantıları kullanılır.
2. PDF önce `files` tablosuna yüklenir. Başvuru gönderilirken sunucu aynı etkinliğe, doğru dosya türüne ve o oturumun sahibine ait olduğunu yeniden kontrol eder. Öğrenci açık dönemde incelemedeki başvuruyu güncellerse önceki doğrulama ve değerlendirmeler kaldırılır.
3. Her organizatörün puanı ve notu ayrı kaydedilir. Sıralama, ağırlıklı puanların ortalamasına yapılandırılmış sınıf ve önceki yıl ret önceliklerini ekler. Eşit puanda önce gönderilen başvuru, sonra düşük kayıt kimliği öne çıkar. Liste sorgusu sunucuda filtrelenir ve 12 satırlık sayfalara bölünür.
4. Organizatör davet gönderdiğinde `tx` önce yazma kilidini alır. Aynı alan için `invited` ve `accepted` durumlarının toplamını kontenjanla karşılaştırır. Yer varsa adayın hesabına bağlı bekleyen etkinlik üyeliğini, tek kullanımlık bağlantının özetini, yanıt süresini ve bildirim kaydını birlikte yazar. Son yer için bekleyen ikinci işlem güncel sayıyı görür.
5. Aday kendi hesabıyla bağlantıdan veya durum sayfasından yanıt verir. Kabul ederse üyelik etkinleşir, anahtar tüketilir ve mevcut hesaba bu etkinliğin `katilimci` rolü eklenir ve `aday` rolü kaldırılır. İkinci hesap açılmaz. Ret veya süre bitiminde aynı alandaki uygun yedeklerin sırası kontrol edilir. SMTP hatası gerçekleşmiş kabulü geri almaz.

Bu akışın kaynakları [başvuru işlemleri](../server/admission.ts), [sorgular](../server/admission-store.ts), [eş zamanlılık testleri](../tests/admission.test.ts) ve [tarayıcı testi](../tests/admission.e2e.ts) dosyalarındadır.

## Veritabanı ve eş zamanlılık tercihleri

SQLite tek sunuculu kamp kurulumu için ayrı bir veritabanı hizmeti gerektirmeden ilişkisel kısıtlar ve işlemler sunar. Dosyalar da aynı veritabanında tutulur. Böylece geri yüklenen bir başvuru, yedeğin alındığı andaki transkriptine erişebilir. Büyük videolar depolama ve yedek boyutunu artırır.

- `foreign_keys=ON` ilişkileri denetler. Dosya tabanlı veritabanında `WAL`, `synchronous=FULL` ve beş saniyelik kilit bekleme süresi kullanılır.
- `tx`, dış işlemi `BEGIN IMMEDIATE` ile açar. İç içe çağrılarda `SAVEPOINT` kullanır. Hata olursa ilgili işlemi geri alır. Ağ çağrıları ve uzun dosya incelemeleri yazma kilidi dışında yürütülür.
- Etkinlik ayarları okunurken bir `revision` değeri üretilir. Başka bir düzenleyici ayarı değiştirdiyse eski sürüme dayanan yazma isteği reddedilir. Bütçe ve ödeme kayıtlarında benzer amaçla sürüm sayacı kullanılır.
- Takımların dağılımı, ön izlemeden sonra kaydetme sırasında güncel kadroyla tekrar doğrulanır. Oyun teslimleri yeni sürüm olarak eklenir. Takım başına yalnız bir sürüm kesinleşebilir. Her kullanıcının bir etkinlikte tek halk oyu olabilir.
- Arşivlemede etkinliğin görünümü korunur ve görevli özeti kaydedilir. Etkinliğin asıl satırını değiştirme veya silme girişimini SQLite tetikleyicileri durdurur. İlişkili tabloların yazma izinlerini ayrıca API denetler.

İlişkileri ve veritabanı kısıtlarının ayrıntılarını [ER diyagramlarında](ER.md) inceleyebilirsiniz.

## Hesaplama örnekleri

**Devam.** Kesinleşmiş üç oturumda bir tam katılım, bir geç katılım ve bir mazeret olsun. Geç katılım kredisi 50 ise mazeret paydadan çıkar ve oran `(100 + 50) / 2 = %75` olur. Devam koşulu tüm oturumlar kesinleştikten sonra değerlendirilir. Belge için etkinliğe ayrı bir alt sınır tanımlanabilir.

**Hakediş.** Saatlik 45.000 kuruş ve onaylı 90 dakika için tutar 67.500 kuruştur. Onay sırasında tarife ve süre ödeme kaydına alınır. SQLite tutarı bu değerlerden hesaplar. Sonraki tarife güncellemesi geçmiş onayı değiştirmez. Gerekçeli bir süre düzeltmesi kaydın geçmişinde izlenebilir.

**Jüri.** Bir ölçütün katkısı `(puan − alt sınır) × ağırlık / (üst sınır − alt sınır)` ile hesaplanır. Kesin puan kartlarının ortalaması sonuç puanıdır. Oyunun ekibinde görev almış kişiler o oyun için jüri hesabının dışında kalır. Puanlanmamış oyunlara sıra verilmez. Eşitlikte seçilen ölçütün ortalaması, ardından erken teslim zamanı ve teslim kimliği kullanılır. Genel sonuçlar duyuru saati geldiğinde sorguda hesaplanır. Arka plan hizmetinin bir sonuç satırı yazmasını beklemez.

## Uzun işlemler ve dış bağımlılıklar

| İş | Uygulama davranışı |
| --- | --- |
| Davet ve belgeler | Başlangıçta ve her 60 saniyede süre aşımı ile belge uygunluğu taranır. İptal edilen belgenin benzersiz kaydı saklandığı için tarama aynı belgeyi tekrar üretmez. |
| Duyuru ve e-posta | Başlangıçta ve her 30 saniyede duyuru, hatırlatma ve posta kuyruğu işlenir. Bir gönderim kısa işlemle sahiplenilir. SMTP çağrısı işlem dışında yapılır. Kesintiye uğrayan gönderim 15 dakikalık süre sonunda yeniden ele alınabilir. |
| Dosyalar | PDF içeriği ayrı bir iş parçacığında incelenir. Görseller Sharp ile WebP biçimine dönüştürülür. Üretimde ClamAV taraması başarılı olmadan kayıt yapılmaz. Bağlantısız ve 24 saatten eski dosyalar başlangıçta ve günlük taramada temizlenir. |
| GitHub | Organizatör istediğinde herkese açık profil bilgileri üç saniyelik zaman aşımıyla alınır. Yanıt gelmezse bağlantı üzerinden incelemeye devam edilebilir. Karar ve puan kayıtları korunur. |
| HTML5 oyunları | Bağımsız bir HTML dosyası, tarayıcıda kısıtlanmış bir iframe içinde çalışır. İlgili yanıtta ayrı bir içerik güvenlik ilkesi uygulanır. Oyun dosyası sunucuda çalıştırılmaz. |

## Ortamlar ve geçişler

- Geliştirmede varsayılan dosya `data/development.sqlite` olur. Yerel örnekler boş geliştirme veritabanına demo açıkken yüklenir. `kis` etkinliğinin yarışma aralığı ilk yükleme zamanına göre belirlenir. Yeniden başlatma bu süreyi sıfırlamaz.
- `NODE_ENV=test` süreç başına bellek içi SQLite kullanır. Testler SMTP sunucusuna bağlanmadan gönderim davranışını sınayabilir.
- Üretimde varsayılan dosya `data/production.sqlite` olur. Boş veritabanına başlangıç etkinliği eklenir ve yönetici ortam değişkenlerinden kurulur. Demo kimlikleri açılmaz. `DATABASE_PATH` ile kalıcı dosya seçilebilir. Uygulama demo işaretli veritabanını üretim için açmayı reddeder.
- Değerlendirmede `NODE_ENV=production` ve `JAM_MODE=evaluation` ile ayrı `data/evaluation.sqlite` açılır. Yalnız ilk kurulumda üç etkinlik eklenir. Örnek hesaplar için ayrı parola özetleri gerekir. Parolasız giriş kapalıdır. [Kurulum](DAGITIM.md) ve [hesaplar](DEMO.md) bu ortamı açıklar.
- Açılışta `server/migrations/` altındaki numaralı SQL dosyaları ad sırasıyla işlenir. Uygulananlar `migrations` tablosuna yazılır. Alan modülleri eksik tabloları ve indeksleri `install` içinde oluşturur. Mevcut tablo yapısını değiştirmek için yeni numaralı bir geçiş eklenmelidir. `CREATE TABLE IF NOT EXISTS` var olan tabloya sütun eklemez.

## İşletim sınırları

Sunucu, zamanlayıcılar ve SQLite bağlantısı aynı süreçtedir. Bir seferde bir yazıcı çalışır. Uzun süren eşzamanlı SQL sorguları diğer HTTP işlemlerini geciktirebilir. Büyük ölçekli bir dağıtımdan önce rapor süreleri, dosya boyutları ve yazma beklemeleri ölçülmelidir. Uygulama durduğunda zamanlayıcılar da durur. Gönderimden hemen sonra süreç kapanırsa SMTP sağlayıcısının kabul ettiği bir ileti tekrar gönderilebilir.

Yerel testler bir kurumun gerçek SMTP, öğrenci alan adı, ClamAV imza güncelliği veya dışarıdan HTTPS erişimini doğrulamaz. Bunlar için [dağıtım kılavuzundaki](DAGITIM.md) kontroller uygulanır. İstek sözleşmeleri [API başvuru kaynağında](API.md), rol ve sahiplik kuralları [yetki matrisinde](YETKILER.md) yer alır.

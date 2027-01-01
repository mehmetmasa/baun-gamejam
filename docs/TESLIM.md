# Jam Adası · Dönem projesi teslim kontrolü

Bu belge, Balıkesir Üniversitesi Bilgisayar Mühendisliği İleri İnternet Programlama dönem projesindeki yedi sayfayı ve 27 maddeyi uygulama, kaynak kodu ve sınamalarla eşleştirir. Her satırdaki bağlantı ilgili davranışı incelemek veya yeniden sınamak içindir. Ölçülen sonuçlar [test raporunda](TEST.md) yer alır.

| Teslim kalemi | Durum |
| --- | --- |
| Kaynak kodu | [mehmetmasa/baun-gamejam](https://github.com/mehmetmasa/baun-gamejam) · [Sürüm notları](../CHANGELOG.md) |
| Çalıştırma ve gösterim | [Kurulum](../README.md) · [Örnek kişiler ve akışlar](DEMO.md) · [Sunucu kurulumu](DAGITIM.md) · [Vercel ve ayrı API](VERCEL.md) |
| Teknik belgeler | [Mimari](MIMARI.md) · [ER diyagramları](ER.md) · [Yetki matrisi](YETKILER.md) · [API](API.md) · [Yedekleme ve kurtarma](YEDEKLEME.md) |
| Raporlar | [Proje raporu](../output/pdf/Jam-Adasi-Proje-Raporu.pdf) · [Test ve performans](TEST.md) · [Güvenlik ve tehdit analizi](GUVENLIK.md) · [Arayüz standardı](ARAYUZ.md) |
| Canlı HTTPS adresi | **Bekliyor.** Yayın sonrasında dış ağdan erişilen adres ve kontrol tarihi teslim bilgilerine eklenmeli. |

## 01–04 · Kimlik, etkinlik ve başvuru · sayfa 1

| No | Uygulamadaki karşılığı | İnceleme |
| --- | --- | --- |
| 01 | Ziyaretçi genel sayfaları görür. Başvuru sahibi, katılımcı, eğitmen, yardımcı eğitmen, jüri ve organizatör rolleri etkinliğe atanır. Bir kişi birden fazla rol, bir kamp birden fazla organizatör alabilir. Sistem yöneticisi hesapları ve rolleri yönetir. Kullanıcı profilini düzenleyebilir, parolasını değiştirebilir veya sıfırlayabilir. Pasifleştirme oturumları iptal eder. | [Hesaplar](../server/auth.ts) · [Yetki sınamaları](../tests/auth.test.ts) |
| 02 | Aynı yıl içinde birden fazla kamp açılabilir. Yıl başlangıç tarihinden gelir. Ad, yer, açıklama, iletişim, kurallar, tarihler, iki alanın kontenjanı, taslak/yayın/arşiv durumu ve başvuru/eğitim/yarışma/sonuç aşaması yönetilir. Önceki ayarlar kopyalanabilir. Logo, kapak, arka plan, yazı tipi ve düzen seçenekleri, renk, SSS, geri sayım ve yayın ön izlemesi bulunur. Rehberde görevli ekip ve sponsorlar gösterilir. | [Ayarlar](../pages/events.js) · [Rehber](../pages/guide.js) · [Arşiv koruması](../tests/events.test.ts) |
| 03 | Ad soyad, öğrenci numarası, telefon, doğrulanmış e-posta, fakülte/yüksekokul, bölüm, sınıf, ortalama, programcı/tasarımcı seçimi ve en fazla 10 MiB PDF transkript gerekir. GitHub, portfolyo, deneyim, araç ve motivasyon varsayılan olarak isteğe bağlıdır. Listeler, zorunluluklar ve ek sorular ayarlanır. Tekrarlı başvuru engellenir. Aday açık dönemde incelemedeki kaydını günceller, sonucunu izler ve bildirim alır. | [Form](../pages/apply.js) · [Kurallar](../server/admission-store.ts) · [Başvuru akışı](../tests/admission.e2e.ts) |
| 04 | Organizatör filtreli listeden transkripti, portfolyoyu ve GitHub profilini inceler. Puan ve özel not kişiye aittir. Ağırlıklar, öncelikli sınıflar (başlangıçta 2 ve 3) ve önceki yıl ret puanı ayarlanır. Puan sırası, asil/yedek listesi, gerekçeli karar ve CSV çıktısı vardır. Belge güncellenirse eski inceleme geçersizleşir. | [Seçim](../server/admission.ts) · [Eş zamanlı kabul ve GitHub kesintisi](../tests/admission.test.ts) |

**Öğrencilik doğrulaması** iki adımlıdır. Üniversite adresi doğrulandıktan sonra organizatör transkriptten güncel öğrenci durumunu denetler. OBS bağlantısı yoktur. Kurumun geçerli öğrenci alan adları dağıtımda doğrulanmalıdır. Örnek kişiler sentetiktir.

**Görsel tercih** üç örnek etkinlikte de Jam Adası sarısıdır (`#ffd05b`). Etkinlik değişimi otomatik bir vurgu rengi atamaz. Yönetici özel renk kaydederse okunabilirlik denetlenir. Arşiv kendi kaydedilmiş görünümünü korur.

## 05–09 · Davet ve eğitim · sayfa 2

| No | Uygulamadaki karşılığı | İnceleme |
| --- | --- | --- |
| 05 | Kabul, doğrulanmış aday hesabına bağlı etkinlik üyeliğini otomatik açar. Süreli tek kullanımlık bağlantı kabul postasına eklenir. Yalnız davetli aday yanıt verebilir. Onay katılımcı rolünü açar. Ret ve zaman aşımında uygun yedek davet edilir. Gönderim durumu ve yeniden deneme kaydı izlenir. | [Üyelik ve davet](../server/admission.ts) · [Posta kuyruğu](../tests/alerts.test.ts) |
| 06 | Takvimde gün, saat, salon, başlık, açıklama, süre ve birden fazla eğitmen/yardımcı atanır. Program değişiklikleri bildirilir. Not, PDF biçiminde sunum veya belge, metin biçiminde kaynak kodu, video ve bağlantı paylaşılabilir. Katılımcılar materyalleri açar, soru sorar, yanıtı görür ve eğitimi değerlendirir. | [Eğitim](../server/learn.ts) · [Materyal ve takvim sınamaları](../tests/learn.test.ts) |
| 07 | Kişi, eğitim ve görev için ayrı tarife, planlanan ve gerçekleşen süre, organizatör onayı, dakika üzerinden hakediş, kişi toplamları ve etkinlik maliyeti vardır. Bekleyen, onaylanan ve ödenen kayıtlar ayrılır. Ödeme tarihi ve açıklaması saklanır. Onaylı tarife korunur, süre düzeltmeleri gerekçelidir. Eğitmen kendi kaydını, organizatör filtreli ödeme ve maliyet çıktılarını alır. | [Hakediş](../server/pay.ts) · [Tutar ve yetki sınamaları](../tests/pay.test.ts) |
| 08 | Oturumda manuel veya süreli QR/kod ile tek yoklama alınır. Geç geliş, mazeretli ve mazeretsiz devamsızlık, devam eşiği ve geç katılım kredisi hesaba katılır. Katılımcı kendi oranını görür. Yönetim risk listesini ve değişiklik geçmişini izler. Eşik altına düşenlere uyarı gider. | [Yoklama](../server/learn.ts) · [Tarayıcı akışı](../tests/learn.e2e.ts) |
| 09 | Varsayılan fikir kartında iki kavram, iki renk seçici ve bir cümle bulunur. Tür, sayı, ek sorular ve son tarih değiştirilebilir. Yönetici eksikleri izler. İçeriği önce sahibi, dağıtımdan sonra ilgili takım görür. | [Kart kuralları](../server/teams.ts) · [Görünürlük ve süre](../tests/teams.test.ts) |

## 10–14 · Takım, yarışma ve iletişim · sayfa 3

| No | Uygulamadaki karşılığı | İnceleme |
| --- | --- | --- |
| 10 | Takım sayısı ve alan başına üye sayısı büyüklüğü belirler. 16 programcı ve 8 tasarımcıyla 8 adet 2+1 takım kurulabilir. Rastgele dengeli ön izleme, yeniden dağıtım, ayrılma, gerekçeli taşıma veya takas ve geçmiş bulunur. Özel takım alanında ad, logo, profil ve üyeler yer alır. | [Takım yönetimi](../pages/team-admin.js) · [Dağıtım ve ayrılma](../tests/teams.test.ts) |
| 11 | Tema sunucu saatine göre açılır. Öncesinde genel yanıtlarda gizlidir. Kurallar, sayaç, gerekçeli süre uzatımı, görev paylaşımı, geliştirme günlüğü, GitHub deposu ve eğitmen/yardımcı destek talepleri bulunur. Yönetici görev, günlük, destek ve teslim ilerlemesini izler. | [Yarışma işlemleri](../server/teams.ts) · [Tarayıcı akışı](../tests/teams.e2e.ts) |
| 12 | Kayıtta ad, açıklama, tür, motor, teknolojiler, kapak, ekran görüntüleri, tanıtım videosu, kaynak adresi, oyun veya indirme adresi, oynanış, üyeler ve görevler bulunur. Görüntüler ve video isteğe bağlıdır. Video dosya veya bağlantı olabilir. Zaman damgalı sürümler, son tarih, jüri sürümü kilidi, organizatör yayın onayı ve kalıcı oyun sayfası uygulanır. Tarayıcıda oynatma tek dosyalı bağımsız HTML5 için yalıtılmıştır. | [Sürüm ve yayın](../server/submission.ts) · [Oyun yalıtımı](../tests/submission.e2e.ts) |
| 13 | Etkinlik jürisi ölçüt, aralık ve ağırlıkla bağımsız puan kartı hazırlar. Taslak, geri bildirim, eksik değerlendirme, çıkar çatışması, onay kilidi, nihai ortalama, eşitlik kuralı, birden fazla ödül ve zamanlı sonuçlar desteklenir. Halk oyunda doğrulanmış hesap başına etkinlikte tek oy vardır. | [Jüri ve sonuçlar](../server/games.ts) · [Oyların tutarlılığı](../tests/games.test.ts) |
| 14 | Etkinlik ve role göre duyuru, ileri tarihli yayın, okunma kaydı, uygulama içi bildirim, e-posta ve düzenlenebilir şablonlar vardır. Son 24 saatte başvuru, davet yanıtı, eğitim, teslim ve eksik jüri görevi için hatırlatmalar üretilir. | [Hatırlatmalar](../server/alerts-reminders.ts) · [Bildirim sınamaları](../tests/alerts.test.ts) |

## 15–20 · Sosyal alan ve organizasyon · sayfa 4

| No | Uygulamadaki karşılığı | İnceleme |
| --- | --- | --- |
| 15 | Katılımcı ve organizatör fotoğraf/video paylaşabilir. Açıklama, beğeni, yorum, kişi/takım etiketi, şikâyet ve moderasyon bulunur. Albüm etkinlik ve tarihe göre süzülür. Etkinliğe özel içerik genel duvara çıkmaz. Görseller yeniden boyutlandırılıp WebP olarak kaydedilir. | [Albüm](../server/album.ts) · [Görünürlük](../tests/album.test.ts) |
| 16 | Katılımcı, eğitmen, yardımcı, jüri ve ödül için ayrı belge metinleri, koşula bağlı otomatik tanımlama, kişisel PDF, benzersiz kod ve QR doğrulaması, geçmiş ve iptal vardır. Başarı koşulları etkinlik ve role göre düzenlenir. | [Belgeler](../server/docs.ts) · [Belge sınamaları](../tests/docs.test.ts) |
| 17 | Sponsorun adı, logosu, bağlantısı, kategorisi, nakdi ve ayni katkısı tutulur. Kategorili gelir/giderler ve onaylı eğitmen maliyeti bütçeye yansır. Ekipman stoğu, kısmi tahsis ve iade, çalışma alanları, ikram planı, organizatör görevleri ve durumları izlenir. Maliyet raporu yönetimdedir. | [Kaynaklar](../server/ops.ts) · [Maliyet ve stok](../tests/ops.test.ts) |
| 18 | Yıl ve aramayla bulunan arşiv sayfasında kendi teması, bilgiler, tarih, katılımcı sayısı, takımlar, görevli künyesi, jüri, sponsorlar, program, yarışma teması, oyunlar, kazananlar, ödüller, sonuçlar, genel medya ve sayılar bulunur. Görevliler baş harflerle sunulur. Özel kayıtlar gizlidir. Yeni etkinlik oluşturma geçmişi değiştirmez. | [Arşiv](../server/archive.ts) · [Gizlilik ve kayıt koruması](../tests/archive.test.ts) |
| 19 | Başvuru, kabul/ret, fakülte, bölüm, sınıf, alan ve tekrar başvurular grafik, tablo ve filtrelerle incelenir. Devam, eğitim saati, hakediş, teslim, jüri ilerlemesi, sonuçlar, bütçe ve yetkili yıllar arası karşılaştırma sunulur. Çıktılar CSV, Excel XML ve tarayıcıdan Yazdır / PDF biçimindedir. | [Rapor ekranı](../pages/admin.js) · [Sayılar ve dışa aktarma](../tests/stats.test.ts) |
| 20 | Etkinlik ayarları tarih, kontenjan ve görünümü yönetir. Başvuru ayarları alanları ve öncelikleri, eğitim ekranı devamı, takım yönetimi dağılım ve fikir türlerini belirler. Tarife, jüri ölçütleri ve belge koşulları kendi panellerindedir. Önceden onaylanmış kayıtları etkileyen değişikliklere kısıt uygulanır. | [Yönetim paneli](../pages/admin.js) · [Ayarların kopyalanması](../server/events.ts) |

## 21–24 · Mimari, veritabanı ve güvenlik · sayfa 5

**21 · Mimari ve veri.** PDF ilişkisel bir veritabanı ister ve ürün adı belirtmez. [SQLite şeması](ER.md) yabancı anahtar, indeks, benzersizlik ve bütünlük kısıtları kullanır. [İşlemler](../server/base.ts) kritik güncellemelerde önce yazma kilidini alır. Kayıt sürümü denetimleri eski formların yeni veriyi ezmesini önler. [Numaralı geçişler](../server/migrations/), örnek veriler ve [yedek geri yükleme testi](../tests/backup.test.ts) depodadır.

Tarayıcı JavaScript modülleri, sunucu TypeScript ve Express kullanır. [Ortak HTTP katmanı](../server/app.ts) hataları yönetir. Veri erişim yardımcıları ortak, bazı sorgular iş modülündedir. PDF taraması ayrı iş parçacığında, posta kuyrukta çalışır. GitHub sorgusu süreyle sınırlıdır. [Mimari](MIMARI.md) ortamları ve seçim gerekçelerini açıklar. Tek uygulama örneği ve kalıcı yerel disk gerekir. SQLite bir anda bir yazıcıya izin verir. Uzun eşzamanlı sorgular diğer istekleri geciktirebilir.

**22 · Kimlik ve yetki.** [Kimlik modülü](../server/auth.ts) tuzlu scrypt parola özetleri, süreli ve iptal edilebilir oturumlar, tek kullanımlık doğrulama/sıfırlama ve giriş denemesi sınırları kullanır. [Yetki matrisi](YETKILER.md) sunucuda etkinlik, rol ve kaynak sahipliğinin birlikte denetlendiği işlemleri gösterir.

**23 · Web ve API.** Parametreli sorgular, izinli sıralama alanları, çıktı kaçışı, form ve Zod doğrulaması, istek kaynağı ve özel başlık kontrolü, API hız sınırı, HTTPS ve güvenlik başlıkları uygulanır. Kritik işlemler denetim kaydına girer. Gizli değerler sunucu ortamında tutulur. [Güvenlik raporu](GUVENLIK.md) tehditleri, sınamaları ve sınırları açıklar. Bağımlılık taraması `npm audit --omit=dev` ile tekrarlanır.

**24 · Dosya ve kişisel veri.** [Dosya kuralları](DOSYALAR.md) içerik, tür, boyut, kota, sunucunun ürettiği kimlik ve dosyayı isteyen kişinin erişim hakkını kapsar. Üretimde ClamAV taraması başarısız olursa yükleme durur. Oyun kodu yalnız tarayıcıdaki kısıtlı çerçevede çalışır. Transkript, iletişim, öğrenci numarası ve ücretler genel arşive girmez. [Saklama planı](GUVENLIK.md) geçici yüklemeleri, süreli belge temizliğini, yedekleri ve yetkili imhayı ayırır. [Dosya testleri](../tests/files.test.ts) sentetik içerik kullanır.

## 25–27 · Kalite, kabul ve teslim · sayfa 6

**25 · Arayüz ve performans.** [Yerleşim testleri](../tests/layout.e2e.mjs) üç etkinlikte kapak, tarih, düğme ve etkinlik seçici ölçülerini, menüde etkin bağlantı, fare ve klavye çizgilerini karşılaştırır. [Ekran denetimi](../scripts/ui-audit.mjs) açık/koyu görünümde 320, 390, 768 ve 1466 piksel genişliklerinde taşmayı, görünen kontrol adlarını, diyalog odağını ve düz zemin kontrastını inceler. Görsel inceleme için `npm run test:ui` sonrası `output/arayuz/index.html` açılır. Bu ölçümler ayrıntılı bir erişilebilirlik sertifikası sağlamaz.

Rol panelleri, form yanıtları, boş ve yükleniyor durumları, kritik işlem onayları, mobil başvuru ve yoklama [tarayıcı senaryolarında](../tests/) incelenebilir. Sunucuda filtreleme, sıralama ve sayfalama, statik varlık önbelleği, sayfa modüllerinin gerektikçe yüklenmesi, görsel dönüştürme ve dosya yükleme ilerlemesi kullanılır. [Yük ölçümü](../scripts/performance.ts) eş zamanlı başvuru ve oyun teslimini içerir. Sonuçlar yerel ortamı temsil eder.

**26 · Kritik kabul senaryoları.** [Test raporu](TEST.md) 24 davranışı ayrı ayrı test dosyalarına bağlar. `npm test` sunucu ve iş kurallarını, `npm run test:e2e` tarayıcıdaki akışları, `npm run test:tls` yerel güvenli bağlantıları sınar.

| Senaryo | Denetlenecek davranışlar |
| --- | --- |
| 01–04 | Mükerrer başvuru, son koltuğa eş zamanlı kabul, önceki ret, posta hatasında kararın korunması ve yeniden gönderim |
| 05–09 | Tek kullanımlık erişim, başkasının transkripti, yetkisiz etkinlik, süresi dolan QR ve mükerrer yoklama |
| 10–13 | Eksik tasarımcı, erken tema erişimi, ayrılan üyenin izinleri ve geç teslim |
| 14–18 | Jüri kartlarının bağımsızlığı, geçersiz ağırlık, onaylı ücret, denetimli süre düzeltmesi ve başkasının ücretine erişim |
| 19–24 | İzinsiz veya zararlı dosya, eski temanın korunması, GitHub kesintisi, belge iptali, HTML5 yalıtımı ve eş zamanlı oylar |

**27 · Git ve canlıya alma.** [Ana dalın geçmişi](https://github.com/mehmetmasa/baun-gamejam/commits/main/) geliştirme ve birleştirme kayıtlarını içerir. [Git dışlama kuralları](../.gitignore) yerel verileri ve sırları kapsam dışı bırakır. Üretim ayarlarıyla gösterim için [değerlendirme kurulumunu](DAGITIM.md) kullanın. `JAM_MODE=evaluation` altında başvurusu açık Jam Adası, yarışması süren Kış Jam’i ve sonuçları açıklanmış 2026 arşivi oluşturulur. [Kurulum testi](../tests/evaluation.test.ts) dokuz ayrı parola ile rol girişlerini denetler. Yönetici ayrıca kurulur. Parolalar özel kanaldan iletilir. Normal üretim kurulumu tek başlangıç etkinliğiyle açılır.

### Canlı teslimden önce

- [ ] Kalıcı disk, veritabanı, öğrenci e-posta alanları, posta hizmeti, tarayıcı ve API adresleriyle sunucuyu kurun. Gösterim tarihinin başvuru ve teslim pencerelerinde kaldığını kontrol edin.
- [ ] İnternetten gerçek HTTPS adresini açın. `npm run check:live -- https://kamp.example.org` komutunda örnek adresi gerçek adresle değiştirin. [Kontrol aracı](../scripts/check-live.ts) tarayıcı dosyalarını yerel sürümle karşılaştırır. HTTPS başlıklarını, üç aşamayı ve arşivde yayımlanmış oyun sonuçlarını denetler.
- [ ] Rol oturumlarını, kurumsal deneme adresine posta teslimini, güncel ClamAV imzalarıyla örnek PDF yüklemeyi, telefonda QR akışını ve ayrı ortamda geri yüklemeyi sınayın. Genel HTTPS kontrolü bu özel adımları kapsamaz.
- [ ] Doğrulanan canlı adresi, GitHub bağlantısını ve raporları teslim edin. Erişim bilgilerini herkese açık depodan ve raporlardan ayrı tutun.

## Değerlendirme ve bireysel savunma · sayfa 7

| Ölçüt | Azami puan | Gösterim önerisi |
| --- | ---: | --- |
| İşlevler | 30 | Adayı davet edin, onayı ve yoklamayı gösterin. Kış Jam’i ile teslim ve jüriye, arşivle sonuç ve belgelere geçin. |
| Mimari ve veritabanı | 15 | Son koltuğun nasıl korunduğunu ve benzersiz anahtarların yerini ER diyagramında açıklayın. |
| Güvenlik | 20 | Başkasının transkriptine ve başka kampın yönetimine erişimin reddedildiği sınamaları açıklayın. |
| UI/UX | 10 | Üç etkinlikte kapakları ve menüyü karşılaştırın. Mobil ve koyu görünümde aynı işlemi gösterin. |
| Test ve performans | 10 | Eş zamanlı başvuru ve teslimlerde yazılan kayıtları, reddedilen tekrarları ve gecikmeleri yorumlayın. |
| Git, belgeler ve yayın | 5 | Git geçmişi 1, teknik belgeler 2, çalışan canlı uygulama 2 puandır. |
| Bireysel savunma ve canlı kod | 10 | Mimari, veri modeli ve güvenlik açıklamaları 2’şer puandır. Canlı düzeltme veya yeni gereksinim 4 puandır. |

Toplam 100 puanlık dağılım dersin değerlendirme tablosudur. Puanı değerlendirici belirler. Öğrenci kodun, iş kurallarının ve güvenliğin tamamından sorumludur. Savunmada beklenmeyen bir değişikliği uygulayıp ilgili testi tekrar çalıştırmaya hazır olmalıdır.

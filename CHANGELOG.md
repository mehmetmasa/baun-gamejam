# Sürüm notları

## 1.1.1 · 2 Ocak 2027

- Yeni kurulumlarda Kış Jam’i atölyeleri yarışmadan önce tamamlanır. Ana sayfadaki atölye sayısı programdan gelir. İki günden uzun ve tam gün süren yarışmalar gün cinsinden gösterilir. Mevcut etkinlik kayıtları korunur.
- `npm run check:live` istemci dosyalarını ve seçili kapağı yerel sürümle karşılaştırır. Ziyaretçinin görebildiği bir arşiv oyununun puanını iki ayrı genel sayfanın verileriyle doğrular.
- Docker giriş komutu Node’u doğrudan başlatır. [Yerel sunucu denemesi](docs/TEST.md#yerel-sunucu-denemesi) Caddy ve ClamAV üzerinden 10 MiB PDF ile 40 MiB video yükler, süreci durdurup yeniden açar ve yetkileri denetler.

## 1.1.0 · 2 Ocak 2027

- Başvuru alanlarının zorunluluğu yönetilebilir. Değişen transkript için yeniden inceleme gerekir. Davetlerde tek kullanımlık süreli üyelik bağlantısı ve yedek akışı bulunur.
- Atölye materyalleri, devam uyarıları, hakediş filtreleri, fikir kartı alanları, takım geçmişi, video yükleme ve sürüm teslimi genişletildi.
- Jüri ilerlemesi, raporlar ve sertifikalarda ekip üyeliği denetleniyor. Bildirimler, sertifika eşikleri, albüm moderasyonu ve envanter tahsisi güncellendi.
- Örnek kamplar Jam Adası paletini koruyor. Etkinlik ayarlarına isteğe bağlı, kontrast denetimli vurgu rengi eklendi. Menü düğmeleri, sayaç, alt bant ve dar ekrandaki sıralama ile davet penceresi düzeltildi.
- [Parolalı değerlendirme kurulumu](docs/DAGITIM.md), [Vercel istemci paketi](docs/VERCEL.md), HTTPS ve SMTP sınamaları, [27 maddelik kontrol listesi](docs/TESLIM.md) eklendi. Kalıcı veritabanı güncellenirken önce [yedek alın](docs/YEDEKLEME.md). 002–005 geçişleri açılışta uygulanır.

## 1.0.2 · 1 Ocak 2027

- Jam Adası paleti tüm etkinliklerde ve arşivde sabitlendi. Etkinlik ayarlarından renk seçimi kaldırıldı. Eski kayıtların görselleri ve arşiv verileri korundu.
- Üç etkinlikte ve iki temada ana düğme, başlık çizgisi ve arşiv renkleri için otomatik kontroller eklendi.
- GitHub için [kurulum](README.md) ve [örnek hesaplarla deneme](docs/DEMO.md) rehberleri hazırlandı.

## 1.0.1 · 1 Ocak 2027

- Üç etkinlik kapağının yüksekliği ve ana eylem konumu eşitlendi. Etkinlik ayarları ön izlemesi ana sayfa ile aynı kuralları kullanıyor.
- Üst menü sayfalar arasında sabit kalıyor. Seçili, üzerine gelinen ve klavye odağındaki bağlantılar aynı çizgiyi kullanıyor.
- Açık ve koyu tema renkleri, mobil rol sekmeleri, başvuru ve yönetim filtreleri, dosya alanları, oyun ve albüm denetimleri düzenlendi.
- [Arayüz standardı](docs/ARAYUZ.md), piksel ölçen üç tarayıcı testi ve yerel karşılaştırma galerisi eklendi.

## 1.0.0 · 1 Ocak 2027

- Tarayıcıda çalışan tasarım, kalıcı SQLite kayıtları ve etkinlik bazında yetkilendirilmiş TypeScript API’si ile birleştirildi. Önceki prototipin tarayıcı kayıtları gerçek hesap veya başvuru olarak içe aktarılmaz.
- Ada haritası, yönlendirmeler, etkinlik seçimi, mobil formlar ve açık/koyu görünüm yenilendi. Sayfa modülleri ile ihtiyaç duyulan stil dosyaları gezinme sırasında yüklenir.
- Hesap etkinleştirme, başvuru, kontenjan, yedek daveti, eğitim, yoklama, hakediş, takım, sürümlü teslim ve jüri akışları birbirine bağlandı.
- Duyurular, e-posta kuyruğu, moderasyon, sertifikalar, kaynaklar, bütçe ve etkinlik karşılaştırmaları eklendi.
- Üç örnek kamp, yetki ve eşzamanlılık testleri, gerçek tarayıcı senaryoları, ölçüm aracı, yedekleme ve dağıtım dosyaları eklendi.
- Bu sürüm yerelde doğrulandı. Canlı HTTPS yayını, GitHub aktarımı, gerçek posta teslimi ve harici virüs tarama hizmeti doğrulaması yerel teslimin dışında kaldı.

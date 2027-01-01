# Roller ve erişim sınırları

Sunucu her istekte oturum çerezini, hesabın etkinliğini ve doğrulama durumunu kontrol eder. Etkinliği `?event=` parametresi veya `X-Event` başlığı seçer. Aynı hesap bir etkinlikte eğitmen ve jüri, başka bir etkinlikte yalnız katılımcı olabilir. Etkinlik değişince yetkiler yeniden hesaplanır. Tarayıcıdaki rol seçimi yalnızca gösterilen menüyü değiştirir.

## Yetki matrisi

Tablo tek rolü olan hesapları gösterir. Birden çok rolü olan hesaplar ilgili satırlardaki yetkileri birlikte kullanır. Kaynak sahipliği, süre, durum ve çıkar çatışması kontrolleri ayrıca uygulanır. Son sütundaki kısıtlar sistem yöneticisi için de geçerlidir.

| İşlem | Kim yapabilir? | Kapsam ve sınır |
| --- | --- | --- |
| Etkinlik, program, sponsor, duyuru, oyun ve arşiv inceleme | Ziyaretçi dahil herkes | Yayımlanmış veya arşivlenmiş etkinlikler. Duyurularda hedef rol ve yayın saati, oyunlarda yayın onayı, sonuçlarda açıklanma zamanı aranır. |
| Hesap ve bildirimler | Oturum açmış herkes | Kendi profili, şifresi, oturumu, erişebildiği duyuruların okunma durumu ve kendi bildirimleri. |
| Hesap daveti, rol atama, hesap kapatma, oturum iptali | Sistem yöneticisi | Etkinlik rolleri seçilen kampla sınırlıdır. Hesabı pasifleştirme ve oturum iptali tüm kampları etkiler. Yönetici kendi hesabını kapatamaz. |
| Etkinlik oluşturma, önceki ayarları kopyalama ve arşivleme | Sistem yöneticisi | Arşivleme için etkinlik yayında ve sonuç aşamasında olmalıdır. Jam süresinin bitmesi ve sonuçların açıklanması gerekir. |
| Taslağı görme, etkinliği düzenleme ve yayımlama | Organizatör, sistem yöneticisi | Organizatör atandığı etkinlikleri yönetir. Taslaklar genel kataloğa girmez. |
| Başvuru, taslak ve güncelleme | Uygun öğrenci hesabı | Doğrulanmış üniversite e-postası, açık başvuru dönemi ve o etkinlikte henüz katılımcı olmama şartı aranır. Başvuru sahibi yalnız kendi başvurusunu ve davetini yönetir. |
| Öğrenci belgesini inceleme, puanlama, sıralama ve seçim | Organizatör, sistem yöneticisi | Öğrencilik durumu transkript üzerinden doğrulanır. Kişi kendi başvurusunu değerlendiremez. Özel puan kartı ve notlar değerlendiren kişiye aittir. |
| Eğitim takvimi, eğitmen atamaları, devam koşulu | Organizatör, sistem yöneticisi | Etkinliğin oturumları ve devam ayarları. |
| Materyal paylaşma, soru yanıtlama, QR üretme ve yoklama yönetimi | Eğitmen, yardımcı eğitmen, organizatör, sistem yöneticisi | Eğitmen ve yardımcısı ilgili oturuma aynı rolle atanmış olmalıdır. Organizatör etkinliğin tüm oturumlarını yönetebilir. |
| Ders içeriği, soru, geri bildirim ve QR ile katılım | Katılımcı | Kendi yoklama durumu, kendi geri bildirimi ve etkinlik içindeki dersler. Soru ve yanıtlar derse erişenlere görünür. |
| Hakediş ve gerçekleşen süre | Eğitmen, yardımcı eğitmen, organizatör, sistem yöneticisi | Eğitmen ve yardımcısı yalnız kendi kayıtlarını görür ve bekleyen süreyi bildirir. Yönetim aynı etkinliğin kayıtlarını görebilir. |
| Tarife, onay, gerekçeli düzeltme, ödeme ve maliyet çıktısı | Organizatör, sistem yöneticisi | Yönetici kendi ücretini belirleyemez, onaylayamaz veya ödenmiş işaretleyemez. Süre düzeltmesi yalnız onaylı ve ödenmemiş kayıtta yapılır. |
| Fikir kartı ve takım çalışma alanı | Katılımcı | Kartı yalnız sahibi süre içinde değiştirir. Takım oluşunca üyeler birbirinin kartını görebilir. Görev, profil, depo ve günlük yalnız mevcut takıma açıktır. |
| Takım kurma, üyeleri değiştirme, temayı hazırlama ve süre uzatma | Organizatör, sistem yöneticisi | Yönetim kartların tamamlanma durumunu görür. Genel Jam ekranı temayı başlangıç saatinde açıklar. Üye değişikliğinde gerekçe kaydedilir. |
| Takım desteği | Katılımcı, eğitmen, yardımcı eğitmen, sistem yöneticisi | Katılımcı kendi takımı adına talep açar. Eğitim ekibi etkinliğin açık taleplerini yanıtlar. |
| Oyun sürümü gönderme | Takım üyesi katılımcı | Jam açıkken kendi takımı adına gönderir. Kesinleşmiş teslim yeni sürüme kapanır. |
| Jüri sürümü kesinleştirme ve yayımlama | Takım üyesi katılımcı, organizatör, sistem yöneticisi | Takım yalnız teslim süresinde kesinleştirir. Yönetim sonuçlar açıklanana kadar mevcut sürümü kesinleştirebilir. Yayın onayını yalnız yönetim verir. |
| Jüri atama, ölçütler, ödüller ve sonuç takvimi | Organizatör, sistem yöneticisi | Organizatör, takım üyesi olmayan uygun etkinlik görevlileri arasından jüri seçer. İlk puan kaydı ölçütleri kilitler. |
| Puanlama ve yazılı değerlendirme | Etkinliğe atanmış jüri | Üye yalnız kendi taslağını değiştirebilir. Kendi takımını veya katkı sahibi olduğu sürümü puanlayamaz. Kesin puan kilitlenir. |
| Halk oyu | Oturum açmış herkes | Oylama açıkken yayımlanmış bir jüri sürümüne etkinlik ve hesap başına tek oy verilir. |
| Etkinliğe özel albüm, yorum, beğeni ve uygunsuz içerik bildirimi | Katılımcı, eğitmen, yardımcı eğitmen, jüri, organizatör, sistem yöneticisi | Etkileşim yalnız onaylı içerikte açıktır. Başvuru sahibi ve ziyaretçi yalnız genel paylaşımları görür. Canlı duvar da sadece genel paylaşımları gösterir. |
| Medya paylaşma ve moderasyon | Katılımcı, organizatör, sistem yöneticisi | Paylaşımı katılımcı veya yönetim ekler. Yönetim yayın durumunu belirler ve yorum kaldırabilir. Üye onaylı paylaşımda kendi yorumunu silebilir. |
| Belge doğrulama, geçmiş ve PDF | Ziyaretçi dahil herkes doğrulayabilir | Kodla doğrulama etkinlikler arası çalışır. Kişi tüm etkinliklerdeki kendi belgelerini görür. Yalnız belge sahibi geçerli PDF’yi indirir. |
| Belge koşulları, düzenleme ve iptal | Organizatör, sistem yöneticisi | Belge uygunluk koşulları kontrol edilir. İptal için gerekçe gerekir. |
| Duyuru, posta şablonları ve yeniden gönderme | Organizatör, sistem yöneticisi | Posta paneli alıcı adresini maskeler. Özel etkinleştirme ve şifre sıfırlama iletileri panelde görünmez. |
| Bütçe, envanter, sponsorlar, görevler ve raporlar | Organizatör, sistem yöneticisi | Yıllar arası karşılaştırma organizatörün yetkili olduğu etkinliklerle sınırlıdır. Sistem yöneticisi tüm etkinlikleri karşılaştırabilir. |

## Özel durumlar

- **Sistem yöneticisi** yetkisini `users.admin` alanından alır. `requireRole` bu hesaba genel rol kontrolünde geçiş verir. Takım üyeliği, kişisel belge sahipliği, gerçek jüri veya katılımcı rolü gibi ek koşullar ilgili işlemde ayrı kontrol edilir.
- **Başvuru sahibi** daveti zamanında kabul edince ilgili etkinlikte `aday` rolü kaldırılır ve `katilimci` eklenir. Diğer rolleri korunur. Başvuru için üniversite e-postasının doğrulanması ve seçim öncesi öğrenci durumunun denetlenmesi iki ayrı adımdır.
- **Özel dosyalarda** sunucu dosya kimliğini, etkinliği ve dosyanın bağlı olduğu kaydı denetler. Transkripti sahibi ve başvuruya bağlandıktan sonra ilgili etkinliğin yönetimi indirebilir. Takıma bağlı logo aktif takım üyelerine açıktır. Yayımlanmamış oyun dosyalarına takım, yönetim ve kesin sürüm için jüri erişebilir.
- **Arşivde** etkinlik kayıtları salt okunurdur. Belge iptali, kişisel okunma durumu, bağımsız yeni etkinlik oluşturma ve hesap işlemleri ayrı ele alınır. Arşivlenmiş etkinliğin rol atamaları değiştirilemez.
- **Yerel demo** örnek oturumu doğrudan başlatabilir. Üretimde bu yol kapalıdır. Demo veritabanı gerçek öğrenci bilgileri için kullanılmamalıdır.

## Savunmada gösterilebilecek kontroller

| Deneme | Beklenen sonuç | Tekrarlanabilir test |
| --- | --- | --- |
| Aynı hesaba bir etkinlikte ek rol ver, diğer etkinliği aç | İkinci etkinlikteki rol kümesi korunur. | [auth.test.ts](../tests/auth.test.ts) |
| Kendi dosyasını başka etkinlikten veya başkasının transkriptini öğrenci hesabıyla iste | Dosya bulunamadı yanıtı gelir. | [files.test.ts](../tests/files.test.ts) |
| Eğitmen hesabından başka bir eğitmenin ücretini iste | Erişim reddedilir. | [pay.test.ts](../tests/pay.test.ts) |
| Üyeyi takımdan çıkarıp özel çalışma alanını yeniden aç | Önceki takıma erişim sona erer. | [teams.test.ts](../tests/teams.test.ts) |
| Arşivdeki bir belgeyi iptal edip kodu tekrar doğrula | Belge geçersiz görünür. | [docs.test.ts](../tests/docs.test.ts) |

Ortak kontrol [app.ts](../server/app.ts), [auth.ts](../server/auth.ts) ve [base.ts](../server/base.ts) dosyalarında yer alır. Sayfa bazında bağlantılar ve rol seçimi [main.js](../main.js) ile [core.js](../core.js) dosyalarından izlenebilir. Kayıt düzeyindeki kurallar için [API başvuru kılavuzundaki](API.md) ilgili modüle bakılabilir.

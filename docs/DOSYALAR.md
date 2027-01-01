# Dosya erişimi ve saklama

## Yükleme ve indirme

İstemci, oturum ve etkinlik bilgilerini `client.js` üzerinden gönderir. `POST /api/files?kind=transcript` isteği tek bir `multipart/form-data` alanı (`file`) alır. Başarı yanıtı HTTP 201 ile `id`, `size` ve `mime` alanlarını döndürür. Sonraki işlemde bu kimliği ilgili kayda bağlamak için dosyanın türü, etkinliği ve sahibi doğrulanır.

`GET /api/files/{id}?event={eventId}` ve `HEAD` isteklerinde sunucu o andaki rol, üyelik, onay ve görünürlük durumuna bakar. İzin yoksa veya dosya bulunamazsa HTTP 404 döner. Tek bir geçerli `Range` isteği HTTP 206, karşılanamayan aralık HTTP 416 üretir.

| Amaç | Kabul edilen içerik | Bağlı kaydı kim okuyabilir? |
| --- | --- | --- |
| `transcript` | PDF | Başvuru sahibi, o etkinliğin organizatörü ve sistem yöneticisi. Okumalar denetim kaydına girer. |
| `material` | Not ve kaynak kodu için UTF-8 TXT, sunum için PDF, ders videosu için MP4 veya WebM | Katılımcılar, oturuma atanmış eğitim ekibi, organizatör ve sistem yöneticisi |
| `image` | Takım logosu | Etkin takımın güncel üyeleri |
| `sponsor` | Sponsor logosu | Yayında ya da arşivdeki etkinliğin ziyaretçileri. Taslak ön izlemesine yalnızca yetkili ekip erişir. |
| `media` (albüm) | Fotoğraf, MP4 veya WebM | Paylaşım sahibi ve yönetim ekibi. Onaydan sonra gönderinin görünürlüğüne göre etkinlik üyeleri veya herkes. |
| `cover`, `game`, `media` (teslim) | Oyun kapağı ve ekran görüntüleri, tek dosyalı UTF-8 HTML5 oyunu, MP4 veya WebM tanıtım videosu | Aktif takım üyeleri ve yönetim ekibi. Kesinleşen sürüme jüri, yayımlanan sürüme herkes erişir. |

Oyun tesliminde `video` alanı boş bırakılabilir. Bir HTTPS bağlantısı girilebilir veya `kind=media` ile yüklenen videonun kimliği gönderilebilir. Dış bağlantı yeni sekmede açılır. Yüklenen video, ait olduğu oyun sürümünün izinleriyle sunulur. Aynı takım bir videoyu sonraki sürümde tekrar kullanabilir. Bir albüm gönderisinin ve bir teslimin aynı dosyayı paylaşması engellenir. Bu sayede albüm onayı, yayımlanmamış oyun videosunun erişim iznini değiştirmez.

Bağlanmamış dosyayı yalnızca yükleyen kişi okuyabilir. Sunucu, JPG, PNG ve WebP görselleri döndürüp en uzun kenarı en çok 1920 piksele indirir. WebP çıktısında fotoğrafın konum ve kamera meta verileri tutulmaz. Video dosyalarının kapsayıcı yapısı denetlenir. Video yeniden kodlanmaz ve meta verileri ayıklanmaz.

PDF, görsel, HTML ve metin dosyalarının üst sınırı 10 MiB, videolarınki 40 MiB’tır. Her kullanıcı her etkinlikte en fazla 500 dosya ve 200 MiB saklayabilir. Sunucu aynı anda en çok dört yüklemeyi işler. Kota kontrolü ile veritabanına yazma aynı işlemde gerçekleşir. Dosyalar özgün adlarıyla kaydedilmez. SQLite içindeki ikili içerik, uygulamanın statik dosya dizinlerinin dışında tutulur. Yedekleme ve geri yükleme dosya içeriklerini de kapsar.

## Güvenlik ve işletim

- Sunucu uzantıyı, bildirilen MIME türünü ve içeriği karşılaştırır. PDF ayrı bir iş parçacığında açılır. Parolalı dosyalar, betik, ek dosya ve otomatik eylem içeren PDF’ler reddedilir. HTML oyunu dosya uç noktasında ek olarak indirilir. Oyun oynatma uç noktası ayrı bir erişim ve tarayıcı yalıtımı uygular.
- Üretimde ClamAV taraması zorunludur. `CLAMSCAN_PATH` verilmezse uygulama `clamscan` çalıştırır. Zararlı içerik saptanırsa HTTP 400, tarayıcı kullanılamazsa veya 60 saniyede tamamlanamazsa HTTP 503 döner. Geliştirme ve testte `CLAMSCAN_PATH` ayarlanmadığında harici tarama yapılmaz. İmza güncellemeleri ve kabul kontrolü için [dağıtım rehberini](DAGITIM.md) izleyin.
- Süreç açılışta ve her 24 saatte bir en az 24 saat önce yüklenmiş, hiçbir kaydın veya sahibine ait başvuru taslağının kullanmadığı dosyaları temizler.
- Arşivdeki başvuruların transkriptleri ve başvuru taslakları için ayrı bir bakım komutu vardır. Örnek saklama süresi etkinlik bitiminden sonra 365 gündür. Kurumun belirlediği süreyi `PRIVATE_RETENTION_DAYS` ile gün cinsinden ayarlayın. Sunucuya erişim yetkisi olan işletmeci, hedef veritabanı yolunu kontrol ederek önce sayıları incelemelidir.

```sh
docker compose exec -T -e PRIVATE_RETENTION_DAYS=365 app node --import tsx scripts/purge-private.ts
```

Aynı komutun sonuna `--apply` eklendiğinde seçilen arşiv etkinliklerinin transkriptleri ve başvuru taslakları tek işlemde silinir. Denetim kaydına etkinlik başına silinen kayıt sayıları yazılır. Başvuru kararları, kullanıcı hesapları, diğer başvuru alanları ve yayımlanmış içerikler korunur. Bu işlem mevcut yedekleri değiştirmez. Yedek erişimini, yenileme ve imha sürelerini ayrıca yönetin. Geri yüklemeden sonra eski dosyaların yeniden erişime açılmasını önlemek için saklama kontrolünü tekrarlayın.

## Doğrulama

```sh
NODE_ENV=test node --import tsx --test tests/files.test.ts tests/retention.test.ts tests/submission.test.ts
NODE_ENV=test node --import tsx --test tests/submission.e2e.ts
```

Testler sentetik belgeler ve sessiz, düz renkli kısa video örnekleri kullanır. Bunlar dosya türünü, 10 MiB sınırını, kotayı, erişim değişikliklerini, tarayıcı kesintisini, parça indirmeyi ve arşiv temizliğini denetler. Chrome testi mobil teslimi, tanıtım videosunun yayın sonrasında açılmasını ve HTML5 oyun yalıtımını kontrol eder. Üretim ortamında ayrıca güncel imzalarla gerçek tarama çalıştırılmalıdır.

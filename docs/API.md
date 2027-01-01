# Jam Adası HTTP API’si

Tüm yollar `/api` altında çalışır. Örneğin `GET /session` için yerel adres `http://127.0.0.1:4173/api/session` olur. İstemci [client.js](../client.js) içindeki `api`, `upload` ve `download` yardımcılarını kullanır. Erişim koşulları [yetki matrisinde](YETKILER.md) ayrıntılıdır.

## İstek ve yanıt kuralları

- Etkinliği `X-Event` başlığı veya `?event=kis` sorgusuyla belirtin. İkisi birlikte verilirse sorgu geçerlidir. Oturum çerezi aynı kalır. Sunucu her istekte seçilen etkinliğin rollerini yeniden okur. Etkinliği belirtmek özellikle arşiv bağlantıları ve indirmeler için önemlidir.
- Oturum açıldığında sunucu 12 saatlik `HttpOnly`, `SameSite=Lax` çerezi verir. Üretimde HTTPS ve `Secure` kullanılır. İstekleri aynı kökenden gönderin. Her POST isteğinde `X-Requested-With: JamAdasi` zorunludur. `Origin` ve `Sec-Fetch-Site` başlıkları geldiyse aynı kökeni göstermelidir.
- Dosya yükleme dışında POST gövdesi `application/json` biçimindedir ve en çok 256 KiB olabilir. Alan gerekmiyorsa `{}` gönderin. Aşağıdaki tablolarda `?` isteğe bağlı alanı, `[]` diziyi, yol içindeki `:id` değişkeni gösterir. Bir satırda birden çok yol varsa alanlar aynı sıradadır.
- Tarihler `YYYY-MM-DD`, program saatleri `HH:mm` ve saat dilimi Türkiye saatidir. Sayısal zaman damgaları Unix milisaniyesidir. Para alanları tam sayı kuruş, eğitim süreleri dakikadır.
- Yanıtlar çoğunlukla JSON ve durum kodu 200’dür. Yeni dosya, etkinlik, teslim, materyal ve soru oluşturma gibi işlemler 201 dönebilir. CSV, PDF, dosya indirme ve izole oyun gösterimi farklı içerik türleri kullanır.

| HTTP | İstemcinin izleyeceği yol |
|---|---|
| 400, 422 | `message` alanındaki açıklamaya göre iş kuralını, veri biçimini veya alanları düzeltin. |
| 401, 403 | Oturumu, seçili etkinlikteki yetkiyi ve istek başlıklarını denetleyin. |
| 404 | Kaynak yoktur veya çağıran kişiye görünmüyordur. |
| 409 | Kayıt değişmiş, süre kapanmış veya tekillik kuralı devreye girmiş olabilir. Güncel veriyi okuyup işlemi yeniden değerlendirin. |
| 410 | QR kodu veya hesap bağlantısı geçersizdir. Yeni kod ya da bağlantı alın. |
| 413, 416 | Gövde boyutunu, kotayı veya istenen bayt aralığını denetleyin. |
| 429 | İstek veya eş zamanlı yükleme sınırına gelindi. Bekleyip yeniden deneyin. |
| 500, 503 | Sunucu veya tarama hizmeti işlemi tamamlayamadı. Yazma işlemini yinelemeden önce kayıt durumunu okuyun. |

## Örnek oturum

Yerel örnek verilerle aşağıdaki Bash komutları organizatör hesabını açar, incelemedeki başvuruları okur ve oturumu kapatır. Üretimde demo yolları kapalıdır.

```bash
base=http://127.0.0.1:4173/api
jar=$(mktemp)
headers=(-H 'X-Event: 2027' -H 'X-Requested-With: JamAdasi' -H 'Content-Type: application/json')
curl --fail-with-body -c "$jar" "${headers[@]}" -d '{"id":8}' "$base/auth/demo"
curl --fail-with-body -b "$jar" "${headers[@]}" "$base/admission/list?status=sent&sort=score&page=1"
curl --fail-with-body -b "$jar" "${headers[@]}" -d '{}' "$base/auth/logout"
unlink "$jar"
```

## Kimlik, kullanıcı ve etkinlik

| Yöntem ve yol | Alanlar ve sonuç |
|---|---|
| GET `/health` | Veritabanının yanıt verdiğini `{"ok":true}` ile gösterir. |
| GET `/session` | `user` veya `null`, seçili `event`, erişilen `events`, genel `config`, `demo` ve okunmamış bildirim sayısı `unread`. |
| GET / POST `/auth/demo` | Demo hesaplarının listesi ve seçilen `{id}` ile giriş. |
| POST `/auth/register`, `/auth/forgot` | Sırasıyla `{name,email}`, `{email}`. Uygun hesap için etkinleştirme veya sıfırlama bağlantısı posta kuyruğuna eklenir. Yalnız demoda yanıtta `link` bulunabilir. |
| POST `/auth/reset` | `{token,password}`. Tek kullanımlık etkinleştirme 24 saat, etkin hesap için parola sıfırlama 30 dakika geçerlidir. Yeni parola 12–128 karakterdir. |
| POST `/auth/login`, `/auth/logout`, `/auth/password` | `{email,password}`, `{}`, `{current,password}`. Parola değişikliği önceki oturumları iptal eder ve yeni oturum açar. |
| GET / POST `/auth/profile` | Kişisel profil ve `{name,bio,avatar}` güncellemesi. Avatar 1–8 arasındadır. |
| GET `/auth/users` | `q` ile ad veya e-posta araması, `page` ile 20’şer kayıt. Yanıtta `users` ve `total` bulunur. |
| POST `/auth/invite`, `/auth/users`, `/auth/revoke` | `{name,email,roles[]}` ile davet, `{id,active,roles[]}` ile hesap ve etkinlik yetkileri, `{id}` ile oturum ve anahtar iptali. |
| POST `/events` | `{name,place,start,end,deadline,source?}`. Yeni taslağın `id` değeri döner. `source` ayarları kopyalanacak etkinliktir. |
| GET `/events/manage` | Düzenlenebilir etkinlik, `config` ve değişiklik denetimi için `revision`. |
| POST `/events/settings` | `{name,place,start,end,deadline,phase,state,config,revision}`. Okunan `id` gövdeye konmaz. Eski `revision` ile kayıt reddedilir. |
| GET `/events/:id/public`, `/events/:id/staff` | Yayımdaki veya arşivdeki etkinliğin genel kataloğu ve görevli listesi. |

`state` alanı `draft`, `published`, `archived` değerlerinden birini alır. `phase` alanı `application`, `camp`, `jam`, `results` olabilir. `config` nesnesinde `color` alanı isteğe bağlıdır. Tek geçerli değer Jam Adası sarısıdır (`#ffd05b`). Bu alan gönderilmezse sunucu aynı değeri kullanır. Geri kalan alanların tamamını gönderin. Bu nesne açıklama, iletişim, kurallar, SSS, görünüm, kontenjanlar, yanıt süresi ve `jamStart`, `jamEnd` zamanlarını taşır. Yarışmanın gizli teması `/teams/settings` üzerinden yönetilir.

## Dosyalar ve kabul süreci

Önce `POST /files?kind=transcript` isteğinde `multipart/form-data` ile tek `file` alanı gönderin. Yanıttaki `{id,size,mime}` nesnesinin `id` alanını başvuruda `transcript` olarak kullanın. `GET /files/:id?event=2027` dosyanın ait olduğu etkinliği, sahibini ve kullanım yerini denetler. İzin verilen dosyalarda bayt aralığı isteği 206 dönebilir.

| `kind` | Kabul edilen içerik |
|---|---|
| `transcript` | PDF |
| `image`, `sponsor`, `cover` | Takım logosu, sponsor logosu veya oyun görseli için JPEG, PNG, WebP |
| `media` | JPEG, PNG, WebP, MP4 veya WebM |
| `material` | PDF, UTF-8 TXT, MP4 veya WebM |
| `game` | Tek dosyalık UTF-8 HTML5 oyunu |

Video sınırı 40 MiB, diğer dosyaların sınırı 10 MiB’dir. Kişi ve etkinlik başına en fazla 500 dosya ve 200 MiB saklanır.

| Yöntem ve yol | Alanlar ve sonuç |
|---|---|
| GET `/admission/mine` | `application`, `draft`, `rules`, `open`, `eligible`. Oturum yoksa kişisel kayıtlar boştur. |
| POST `/admission/draft` | `{step,data}` ile 0–2 arasındaki adımı saklar. `{clear:true}` taslağı siler. |
| POST `/admission/apply`, `/admission/update` | Tam başvuru gövdesini gönderir. İncelemedeki başvuru güncellenirse önceki doğrulama ve değerlendirmeler kaldırılır. |
| GET `/admission/list`, `/admission/export` | `status`, `track`, `search`, `sort=score` veya `recent` ve `page`. Liste 12’şer kayıt, sayılar ve kontenjanları verir. CSV dışa aktarımı tüm eşleşmeleri kapsar. |
| GET / POST `/admission/rules` | `criteria`, `classBonus`, `priorBonus`, `priorityYears`, `faculties`, `fields`. Ölçüt ağırlıkları toplamı 100 olmalıdır. |
| GET `/admission/:id/github` | Profil özeti. Dış hizmet kesintisinde `available:false` ve açıklama döner. |
| POST `/admission/:id/verify`, `/admission/:id/review` | `{verified}` ile belge kontrolü, `{ratings[],note?}` ile her ölçüt için 0–100 puan ve kişisel not. |
| POST `/admission/:id/decision` | `{status,reason}`. Gerekçeli karar `invited`, `waitlist` veya `rejected` olabilir. |
| POST `/admission/rank` | `{}` ile doğrulanmış, puanlanmış adayları kontenjana göre davet eder veya yedek listeye koyar. `{invited,waitlisted}` sayılarını döndürür. |
| POST `/admission/reply` | `{accept:true}` katılımcı rolü verir. `{accept:false}` boş koltuk için uygun yedeğe davet çıkarır. |

Başvuru gövdesi `name`, `student_no`, `phone`, `faculty`, `department`, `year` (0–6), `gpa` (0–4), `track` (`programmer` veya `designer`) ve `transcript` içerir. E-posta doğrulanmış hesaptan alınır. `github`, `portfolio`, `experience`, `tools` ve `motivation` isteğe bağlıdır. `extras` dizisindeki yanıtların sayısı ve sırası `rules.fields` ile eşleşmelidir.

## Eğitim, yoklama ve hakediş

| Yöntem ve yol | Alanlar ve sonuç |
|---|---|
| GET `/learn`, `/learn/manage` | Program, devam ayarları ve kişisel özet. Yönetim yanıtı ekip ve katılımcı listesini de içerir. |
| POST `/learn/settings` | `{threshold,lateCredit,qrSeconds}`. İlk iki değer yüzde, son değer 15–900 saniyedir. |
| POST `/learn/activity`, `/learn/lesson` | `{id?,title,room,day,time}`. Ders için ayrıca `minutes`, `description`, `staff:[{id,role}]` zorunludur. |
| POST `/learn/activity/:id/delete`, `/learn/lesson/:id/delete` | `{}` ile belirtilen program kaydını kaldırır. Yoklama veya hakediş bağlantısı silmeyi kısıtlar. |
| GET `/learn/lesson/:id`, `/learn/lesson/:id/staff` | Katılımcıya materyal, soru ve kendi geri bildirimi verilir. Görevli görünümü listeleri, değişiklik geçmişini ve açık QR kodunu içerir. |
| POST `/learn/lesson/:id/material` | `{title,body?,url?,fileId?}`. Metin, HTTPS adresi ve dosyadan en az biri gereklidir. |
| POST `/learn/lesson/:id/question`, `/learn/lesson/:id/answer`, `/learn/lesson/:id/feedback` | `{body}`, `{id,body}`, `{rating,body?}`. Yanıttaki `id` soru numarasıdır. Değerlendirme 1–5 arasındadır. |
| POST `/learn/lesson/:id/qr`, `/learn/lesson/:id/check-in` | `{open:true}` yeni kod üretir, `{open:false}` kapatır. Katılımcı `{code}` ile sekiz rakamlı metni gönderir. |
| POST `/learn/lesson/:id/attendance`, `/learn/lesson/:id/finalize` | `{id,previous,status,reason}` ile manuel değişiklik. `id` öğrenci hesabıdır, `previous` ilk kayıtta `null` olur. Durumlar `present`, `late`, `excused`, `absent`. `{}` ile kapanış kalanları yok sayar. |
| GET `/pay`, `/pay/history`, `/pay.csv` | Liste için `userId` filtresi isteğe bağlıdır. Geçmiş için `userId` ve `lessonId` gerekir. CSV yalnızca yönetime açıktır. |
| POST `/pay/rate` | `{userId,role?,rate,version?}` ile kişiye ve göreve ait saatlik tarife. |
| POST `/pay/actual`, `/pay/override` | Ortak anahtara sırasıyla `{minutes,rate?}` veya `{rate}` eklenir. `rate:null` derse özel tarifeyi kaldırır. |
| POST `/pay/approve`, `/pay/correct`, `/pay/paid` | Onay için ortak anahtar yeterlidir. Düzeltmeye `{minutes,reason}`, ödemeye `{paidOn,note}` eklenir. |

Hakediş satırının ortak anahtarı `{userId,lessonId,version}` biçimindedir. Her değişiklikte son `version` değerini kullanın. Onaylı satırın tarifesi sabittir. Ödenmiş satır kilitlidir.

## Takım, yarışma ve jüri

| Yöntem ve yol | Alanlar ve sonuç |
|---|---|
| GET `/jam`, POST `/jam/card` | Takvim, sunucu saati ve erişilebilir fikirler. Açıklama öncesi `theme:null` döner. Kartta `{concepts[],colors[],sentences[]}` uzunlukları ayarlarla eşleşir. |
| GET `/teams/admin`, POST `/teams/settings` | Takımlar, kadro, eksik kartlar ve geçmiş. Ayarlar `{theme,teamCount,programmers,designers,concepts,colors,sentences,ideaDeadline}`. |
| POST `/teams/preview`, `/teams/generate` | `{}` ile dengeli rastgele öneri alın. Dönen `groups` dizisini gerekçeyle birlikte `{groups:[[1,2,3],[4,11,12]],reason:"Kadro onayı"}` biçiminde gönderin. Sunucu dağılımı tekrar doğrular. |
| POST `/teams/move`, `/teams/extend` | `{userId,teamId,swapId?,reason}` taşır veya değiştirir. `teamId:null` üyeyi ayırır. `{end,reason}` teslim süresini uzatır. |
| GET `/teams` | Kişinin takımı, üyeler, görevler, günlük, ekipman, talepler ve son teslim kaydı. Takımı yoksa `team:null`. |
| POST `/teams/profile`, `/teams/task`, `/teams/log`, `/teams/support` | Her gövdeye `teamId` eklenir. Diğer alanlar sırasıyla `{name,repo,bio,logo}`, `{id?,member,title,done}`, `{text}`, `{title,text}`. |
| GET `/teams/support`, POST `/teams/reply` | Eğitim ekibinin talep listesi ve `{id,text}` ile yanıtı. |
| GET `/submissions`, `/submissions/manage` | Takımın teslim zamanı ve sürümleri veya yönetimde tüm takımların sürümleri. |
| POST `/submissions` | Yeni sürüm için aşağıdaki alanlar gönderilir. Başarıda `{id,version}` döner. |
| POST `/submissions/:id/final`, `/submissions/:id/publish` | `{}` ile takımın jüri sürümü kesinleştirilir. Organizatör yalnızca kesinleşen sürümü yayımlar. `:id` teslim kaydıdır. |
| GET `/submissions/:id/play` | HTML5 sürümü, izinli görüntüleyici için yalnızca izole iframe içinde açılır. |
| GET `/games`, POST `/games/vote` | Yayımlanan oyunlar, kişinin oyu ve zamanı gelince sonuçlar. `{submission}` ile etkinlik başına tek oy. |
| GET `/jury`, POST `/jury/review` | Jürinin oyunları, politikası ve kendi formları. `{submission,criteria,ratings,note,final}` güncel ölçütleri taşır. Taslakta eksik puan `null` olabilir. Onaylı form kilitlenir. |
| GET / POST `/jury/manage` | İlerleme ve adaylar okunur. Yazmada `{criteria:[{name,min,max,weight}],resultsAt,tie,awards:[{name,by}]}` gönderilir. `tie` sıfır tabanlı ölçüt indeksidir. `by` için `total`, `votes` veya metin biçiminde ölçüt indeksi kullanılır. |
| POST `/jury/assign` | `{id,assign}` ile jüri ataması yapılır veya kaldırılır. |

Teslimde `baseVersion` ilk kayıtta sıfır, sonra son sürüm numarasıdır. Gövdeye `title`, `description`, `genre`, `engine`, `technologies`, `cover`, `source`, `controls` ve `members:[{id,duty}]` ekleyin. Oyun için `file` veya HTTPS `url` gerekir. `video` ve en fazla altı `screenshots` isteğe bağlıdır. Ekran görüntülerini de `kind=cover` ile yükleyin. Oyunun sunucuda kaydedilen kimliği ile takım içi sürüm numarası farklı alanlardır.

## Duyurular, medya ve belgeler

| Yöntem ve yol | Alanlar ve sonuç |
|---|---|
| GET `/news`, `/alerts` | Etkinlikte görülebilen duyurular ve kişisel bildirimler. `page` ile 20’şer kayıt döner. Duyurularda `label` ve `id` filtreleri de desteklenir. |
| POST `/news/read`, `/alerts/read` | `{id}` tek kaydı, `{}` tüm erişilebilir kayıtları okundu yapar. Duyuru kimliği metin, bildirim kimliği sayıdır. |
| POST `/news`, `/news/cancel` | `{title,text,label,role,email,publish_at}` ile anlık veya planlı duyuru. `role:"all"` herkesi hedefler. `{id}` ile bekleyen yayın iptal edilir. |
| GET `/alerts/manage` | Planlı duyurular, posta şablonları, SMTP yapılandırma durumu ve gönderim geçmişi. `newsPage`, `mailPage` ve `status` ile listeler süzülür. |
| POST `/alerts/templates`, `/alerts/retry` | `{category,subject,body}` içinde gövde tam bir kez `{{mesaj}}` içerir. `{id}` başarısız gönderimi yeniden kuyruğa koyar. |
| GET `/album`, `/album/:id` | Liste filtreleri `category`, `day`, `liked=1`, `page`, `archive`, `wall=1`. Ayrıntıda `before` eski yorumları getirir. |
| GET `/album/options`, POST `/album` | Etiket seçenekleri ve yeni paylaşım. `{title,story,alt?,day,category,visibility,personId?,teamId?}` ile birlikte `art` veya `fileId` gönderilir. Görünürlük `public` ya da `event` olur. |
| GET `/album/review`, POST `/album/:id/review` | Moderasyon listesi ve `{status}` ile `pending`, `approved` veya `rejected` kararı. |
| POST `/album/:id/like`, `/album/:id/comments`, `/album/:id/comments/:cid/remove`, `/album/:id/report` | `{liked}`, `{text}`, `{}`, `{reason,commentId?}`. |
| GET `/docs/verify/:code`, `/docs/mine`, `/docs/pdf/:code` | Herkese açık doğrulama, kişinin tüm etkinliklerdeki belgeleri ve geçerli belgenin sahibine PDF indirme. İptal edilen kodda `valid:false`, `revoked:true` döner. |
| GET `/docs/manage`, POST `/docs/settings` | Uygun kişiler, belgeler ve ayarlar. `{minimum,automatic,templates}` içinde `minimum:null` etkinliğin devam eşiğini kullanır. |
| POST `/docs/issue`, `/docs/revoke` | `{}` uygun kişilere belgeleri düzenler ve `count` döner. `{code,reason}` iptal kaydı oluşturur. |

## Organizasyon ve raporlar

`GET /ops/sponsors` genel sponsor bilgilerini döndürür. `GET /ops` yönetim için bütçe, ekipman, ikram, görevler, sponsorlar, görevliler, takımlar ve toplamları verir. Aşağıdaki POST yolları yeni kayıt için `name`, düzenleme için ayrıca `id` ve okunan `version` değerini alır. Her koleksiyonun silme yolu aynı adresin sonuna `/remove` eklenerek çağrılır ve gövdesi `{id,version}` olur.

| POST yolu | Ek alanlar |
|---|---|
| `/ops/sponsors` | `category, cash, in_kind?, url?, logo?` |
| `/ops/budget` | `category, kind, amount`. Tür `Gelir` veya `Gider`. |
| `/ops/inventory` | `kind, qty, team_id, location`. Tür `equipment` veya `workspace`. Tahsis yoksa `team_id:null`. |
| `/ops/meals` | `date, time, menu, qty` |
| `/ops/tasks` | `date, person, done`. `person` organizatör hesabıdır. |

`GET /stats?view=summary` yönetim özeti verir. `view=details` ayrıntılı rapordur ve varsayılandır. `faculty`, `department`, `year` ve `track` filtreleri başvuru dağılımına uygulanır. Rapor sayfası CSV ve Excel XML dosyalarını bu özetlerden üretir. PDF çıktısı tarayıcının yazdırma işlevini kullanır.

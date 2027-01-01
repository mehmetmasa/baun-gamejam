# Jam Adası · İlişkisel veri modeli

Şema, okunabilirlik için iş alanlarına ayrılmıştır. Birden çok diyagramda aynı adla görünen kutular aynı tabloyu temsil eder. Çizgilerin üzerindeki adlar yabancı anahtar sütunlarını gösterir. `||` tam bir kayıt, `o|` (solda `|o`) sıfır veya bir kayıt, `o{` sıfır veya daha fazla kayıt anlamına gelir. Örneğin bir kullanıcının birçok oturumu olabilir ve her oturum tek bir kullanıcıya aittir.

Kimlikler çoğunlukla tamsayıdır. Etkinlik anahtarı `events.id` metindir. Yıl benzersiz anahtar değildir. Etkinlik ve ders günleri `YYYY-MM-DD` olarak, süre sonları ve kayıt zamanları Unix zamanından itibaren milisaniye olarak tutulur. Para alanları kuruştur.

## 1. Hesap, etkinlik ve erişim

```mermaid
erDiagram
    users ||--o| profiles : user_id
    users ||--o{ auth_sessions : user_id
    users ||--o| auth_keys : user_id
    users ||--o{ roles : user_id
    events ||--o{ roles : event_id
    events ||--o{ files : event_id
    users ||--o{ files : user_id
    events ||--o{ audit_log : event_id
    users |o--o{ audit_log : user_id
    events ||--o| archive_credits : event_id
    users {
        INTEGER id PK
        TEXT email UK
        TEXT password
        INTEGER active
        INTEGER verified
        INTEGER admin
    }
    events {
        TEXT id PK
        TEXT name
        TEXT state
        TEXT phase
        TEXT config
    }
    roles {
        TEXT event_id PK, FK
        INTEGER user_id PK, FK
        TEXT role PK
    }
    files {
        TEXT id PK
        TEXT event_id FK
        INTEGER user_id FK
        TEXT kind
        TEXT mime
        INTEGER size
        BLOB content
    }
```

- `users.email` büyük ve küçük harf ayrımı olmadan benzersizdir. Oturum ve işlem anahtarları özetleriyle tutulur. `auth_keys.user_id` benzersiz olduğundan aynı hesabın bir etkinleştirme veya sıfırlama anahtarı bulunabilir.
- `roles` çoktan çoğa üyeliği taşır. Birincil anahtarın üç alanı birlikte benzersizdir. Bir etkinliğin birden çok organizatörü ve bir kullanıcının birden çok rolü olabilir. Sistem yöneticiliği `users.admin` alanındadır.
- `events` üzerinde `deadline <= start <= end` koşulu vardır. `freeze_archived_event` ve `keep_archived_event` tetikleyicileri arşivlenen etkinlik satırının güncellenmesini ve silinmesini engeller. `archive_credits` arşiv anındaki katılımcı sayısını ve görevli özetini saklar.
- `events.config` içinde `customColor` ve `color` etkinliğin vurgu rengini belirler. Varsayılan değerler `false` ve `#ffd05b` olur. Bu ayar gizli yarışma konusundan bağımsızdır.
- İki bağımsız tablo başka kayda bağlanmaz. `auth_limits.bucket` deneme sayacının anahtarıdır. `migrations.name` uygulanmış şema geçişlerini tutar. Örnek veritabanlarında ayrıca `demo` veya `evaluation` işareti bulunur. Bu iki işaret gerçek üretim veritabanında bulunmaz.
- `files` için birincil anahtar sunucunun ürettiği kimliktir. `length(content) = size` ve `1 <= size <= 41943040` denetlenir. Sunucu kullanım amacına göre daha düşük sınırlar uygular.

## 2. Başvuru, doğrulama ve bağımsız inceleme

```mermaid
erDiagram
    events ||--o| admission_rules : event_id
    events ||--o{ admission_drafts : event_id
    users ||--o{ admission_drafts : user_id
    events ||--o{ applications : event_id
    users ||--o{ applications : user_id
    files |o--o{ applications : transcript
    applications ||--o| admission_memberships : application_id
    applications ||--o{ admission_reviews : application_id
    users ||--o{ admission_reviews : reviewer
    applications {
        INTEGER id PK
        TEXT event_id FK
        INTEGER user_id FK
        TEXT student_no
        TEXT track
        REAL gpa
        TEXT transcript FK
        INTEGER verified
        TEXT status
        INTEGER expires_at
        INTEGER revision
    }
    admission_memberships {
        INTEGER application_id PK, FK
        TEXT activation_hash UK
        INTEGER created_at
        INTEGER activated_at
    }
    admission_reviews {
        INTEGER application_id PK, FK
        INTEGER reviewer PK, FK
        TEXT ratings
        REAL score
        TEXT note
    }
```

| Tablo | Veritabanının koruduğu kural |
| --- | --- |
| `admission_drafts` | `(event_id, user_id)` başına tek taslak. Form aşaması ve tamamlanmamış cevaplar JSON olarak saklanır. |
| `applications` | Hem `(event_id, user_id)` hem de `(event_id, student_no)` benzersizdir. Aynı öğrenci farklı yıllarda veya aynı yıldaki başka bir etkinlikte başvurabilir. |
| `applications` | Not ortalaması 0–4, sınıf 0–6 aralığındadır. `track` yalnız `programmer` veya `designer` olabilir. Transkript silinirse bağlantı `NULL` olur ve geçmiş karar korunur. |
| `applications.revision` | Başvuru sürümü 1’den başlar. Aday her güncelleme gönderdiğinde sunucu sürümü artırır. Önceki sürüme yönelik doğrulama, değerlendirme veya karar reddedilir. |
| `admission_memberships` | Başvuru başına en fazla bir katılım kaydı bulunur. Başvuru silinirse kayıt da silinir. Etkinleşme tarihi ve anahtar özeti aynı anda dolu olamaz. |
| `admission_reviews` | Aynı organizatör aynı başvuruya ikinci bir inceleme satırı ekleyemez. Tek inceleme puanı 0–100 aralığındadır. Öncelik puanları sıralama sorgusunda eklenir. |

`users.verified` e-posta hesabının doğrulanmasını, `applications.verified` organizatörün öğrenci durumunu incelemesini gösterir. Kontenjan birden fazla satırın toplamına bağlıdır. Sunucu, davet işlemi içinde ilgili alandaki davet ve kesin kayıtları birlikte sayar.

[Başvuru geçişi](../server/migrations/005_admission.sql) eski açık davetleri de katılım kaydına bağlar. `activation_hash` davet anahtarının 64 karakterlik SHA-256 özetidir. Süre sonu `applications.expires_at` alanındadır. Kabulde özet temizlenir ve `activated_at` yazılır. Ret veya zaman aşımında bekleyen katılım kaydı silinir. Anahtarı iptal edilmiş açık davet, doğrulanmış aday hesabından yanıtlanabilir.

## 3. Eğitim, yoklama ve hakediş

```mermaid
erDiagram
    events ||--o| learning_settings : event_id
    events ||--o{ activities : event_id
    events ||--o{ lessons : event_id
    lessons ||--o{ lesson_staff : lesson_id
    users ||--o{ lesson_staff : user_id
    lessons ||--o| lesson_credits : lesson_id
    lessons ||--o| lesson_qr : lesson_id
    lessons ||--o{ attendance : lesson_id
    users ||--o{ attendance : user_id
    attendance ||--o{ attendance_history : "lesson_id, user_id"
    users ||--o{ attendance_history : actor_id
    lessons ||--o{ lesson_materials : lesson_id
    users ||--o{ lesson_materials : user_id
    lesson_materials ||--o| lesson_material_types : material_id
    lessons ||--o{ lesson_questions : lesson_id
    users ||--o{ lesson_questions : user_id
    users |o--o{ lesson_questions : answered_by
    lessons ||--o{ lesson_feedback : lesson_id
    users ||--o{ lesson_feedback : user_id
```

`activities` programdaki ders dışı etkinlikleri, `lessons` yoklamaya tabi oturumları tutar. Her iki tabloda kendi içinde `(event_id, day, time, room)` benzersizdir. `lesson_staff`, `attendance` ve `lesson_feedback` tablolarında anahtar `(lesson_id, user_id)` çiftidir. Bir kişi aynı derste ikinci kez yoklama kaydı oluşturamaz. Düzeltmeler, aynı çifte bağlı `attendance_history` satırlarına önceki durum, yeni durum, işlemi yapan kişi ve gerekçeyle yazılır.

Bir materyalin `lesson_material_types.kind` alanı `note`, `source`, `slides`, `pdf`, `video` veya `link` olabilir. Tür kaydı olmayan eski materyaller `note` olarak okunur. Materyal silinirse türü de silinir. `lesson_materials.file_id` benzersizdir. Dosya, etkinlik ve sahip eşleşmesini sunucu kontrol eder.

`lesson_qr.lesson_id` birincil anahtardır. Yeni QR aynı dersin önceki kodunu değiştirir. `learning_settings` QR süresini 15–900 saniye, devam eşiğini ve geç katılım kredisini 0–100 aralığında sınırlar. `lesson_credits` arşivlenen bir ders için görevli adlarının baş harflerini ve rollerini saklar.

```mermaid
erDiagram
    events ||--o{ pay_rates : event_id
    users ||--o{ pay_rates : user_id
    events ||--o{ payments : event_id
    users ||--o{ payments : user_id
    lesson_staff ||--o{ payments : "lesson_id, user_id"
    events ||--o{ pay_history : event_id
    lessons |o--o{ pay_history : lesson_id
    users ||--o{ pay_history : user_id
    users ||--o{ pay_history : actor_id
    payments {
        TEXT event_id PK, FK
        INTEGER lesson_id PK, FK
        INTEGER user_id PK, FK
        TEXT role
        INTEGER minutes
        INTEGER rate
        INTEGER amount
        TEXT status
        INTEGER version
    }
```

`pay_rates` anahtarı `(event_id, user_id, role)` olduğundan aynı kişinin eğitmen ve yardımcı tarifeleri ayrılabilir. `payments` satırı `(lesson_id, user_id)` ile ders atamasına, `event_id` ile etkinliğe bağlanır. Dersin aynı etkinliğe ait olduğunu ve görev eşleşmesini sunucu denetler. Onaydan itibaren süre ve tarife zorunludur. `amount` veritabanının hesapladığı saklanan sütundur. Bekleyen kayıtta sıfırdır. Diğer durumlarda `(minutes × rate + 30) / 60` tamsayı bölmesiyle en yakın kuruşa yuvarlanır. Ödendi durumunda tarih ve açıklama bulunmalıdır.

## 4. Fikirler ve takımlar

```mermaid
erDiagram
    events ||--o| jam_settings : event_id
    events ||--o{ jam_extensions : event_id
    users ||--o{ jam_extensions : actor_id
    events ||--o{ idea_cards : event_id
    users ||--o{ idea_cards : user_id
    events ||--o{ teams : event_id
    teams ||--o{ team_members : "event_id, team_id"
    users ||--o{ team_members : user_id
    events ||--o{ team_history : event_id
    users ||--o{ team_history : actor_id
    teams ||--o{ tasks : team_id
    users |o--o{ tasks : member
    teams ||--o{ devlog : team_id
    users ||--o{ devlog : author
    teams ||--o{ team_support : team_id
    users ||--o{ team_support : author
    users |o--o{ team_support : responder
```

- `jam_settings.theme` gizli yarışma konusudur. Etkinliğin herkese açık görsellerinden ayrı tutulur. `idea_cards` anahtarı `(event_id, user_id)` çiftidir.
- [Fikir alanları geçişi](../server/migrations/002_jam_prompts.sql) ile `jam_settings.prompts` en fazla altı özel alan içeren bir JSON dizisidir. En az bir standart ya da özel alan gerekir. `idea_cards.payload` içindeki `answers` yanıtları alan UUID’sine göre tutar.
- `team_members` aynı çifti birincil anahtar olarak kullanır. `(event_id, team_id)` ikilisi `teams(event_id, id)` kaydına bağlanır. Böylece başka etkinliğin takımıyla ilişki kurulamaz. `active_team_name` yalnız etkin takımların aynı etkinlikte aynı adı almasını engeller.
- Katılımcı rolü kaldırılınca `revoke_membership` ilgili takım üyeliğini siler. `unassign_departed_tasks` ayrılan üyeye atanmış görevleri tekrar sahipsiz hâle getirir. `team_history` oluşturma ve değişiklik anındaki kadroyu saklar.

## 5. Teslim, jüri ve halk oylaması

```mermaid
erDiagram
    events ||--o{ submissions : event_id
    teams ||--o{ submissions : "event_id, team_id"
    users ||--o{ submissions : created_by
    submissions ||--o{ submission_credits : submission_id
    users ||--o{ submission_credits : user_id
    submissions ||--o{ submission_assets : submission_id
    files ||--o{ submission_assets : file_id
    submissions ||--o| submission_trailers : submission_id
    files ||--o{ submission_trailers : file_id
    events ||--o| game_policies : event_id
    submissions ||--o{ game_reviews : "event_id, submission_id"
    users ||--o{ game_reviews : judge_id
    submissions ||--o{ game_votes : "event_id, submission_id"
    users ||--o{ game_votes : user_id
    submissions {
        INTEGER id PK
        TEXT event_id FK
        INTEGER team_id FK
        TEXT slug
        INTEGER version
        INTEGER created_at
        INTEGER final
        INTEGER published
    }
```

| Anahtar veya kısıt | Sonuç |
| --- | --- |
| `UNIQUE(event_id, team_id, version)` ve `UNIQUE(event_id, slug)` | Bir sürüm tekrar edemez. Oyun bağlantısı etkinlik içinde benzersizdir. |
| `submissions_final` ve `CHECK(published <= final)` | Takımın en fazla bir kesin sürümü olabilir. Yalnız kesin sürüm yayımlanabilir. |
| `submission_credits(submission_id, user_id)` | Teslim anındaki kişi ve görev bilgisi korunur. Ödül belgeleri hazırlanırken bu kadro kullanılır. |
| `submission_assets(submission_id, kind, position)` | Kapak, sıralı ekran görüntüleri ve oyun dosyası sürüme bağlanır. Aynı dosya birden fazla sürümde kullanılabilir. |
| [`submission_trailers`](../server/migrations/003_submission_trailers.sql) | Her sürüm en fazla bir yüklenmiş tanıtım videosuna bağlanır. Aynı takımın sürümleri dosyayı paylaşabilir. Harici video adresi `submissions.video` alanında kalır. |
| `game_reviews(event_id, submission_id, judge_id)` | Her jüri üyesinin bağımsız puan kartı vardır. `protect_final_review` kesinleşmiş satırın güncellenmesini engeller. |
| `game_votes(event_id, user_id)` | Bir kullanıcı etkinlikte tek oy kullanabilir. Farklı iki oyuna eş zamanlı oy vermek ikinci bir satır oluşturmaz. |

`submission_file_links` görünümü `submission_assets` ile `submission_trailers` satırlarını `UNION ALL` ile birleştirir. Dosya erişimi ve kullanılmayan yüklemelerin temizliği bu görünümü kullanır. Jürinin puanlayabileceği teslimler, mevcut takım üyeliği ve teslim anındaki katkı kayıtları birlikte kontrol edilerek belirlenir.

## 6. Bildirim, sosyal alan ve belgeler

```mermaid
erDiagram
    events ||--o{ announcements : event_id
    announcements ||--o{ announcement_reads : announcement_id
    users ||--o{ announcement_reads : user_id
    events ||--o{ notifications : event_id
    users ||--o{ notifications : user_id
    events ||--o{ mail_templates : event_id
    events ||--o{ mail_outbox : event_id
    users |o--o{ mail_outbox : user_id
    events ||--o| certificate_settings : event_id
    events ||--o{ certificates : event_id
    users ||--o{ certificates : user_id
    users |o--o{ certificates : revoked_by
```

Bir duyurunun okunma kaydı `(announcement_id, user_id)` çiftiyle belirlenir. `notifications` içinde boş olmayan `dedupe` anahtarı etkinlik ve kullanıcıyla birlikte benzersizdir. Aynı hatırlatmanın iki kez oluşturulmasını önler. Yeni ve başarısız gönderimler `mail_outbox` içinde durum ve deneme sayısıyla izlenir. `private=1` olan şifreli iletilerde boş konu hesap işlemlerini, dolu konu katılım davetini ayırır. Davet bağlantısı uygulama içindeki bildirime eklenmez.

[Belge ayarlarında](../server/migrations/004_certificate_rules.sql) `certificate_settings.minimum` katılımcı devam yüzdesidir. `NULL` etkinlik eşiğini kullanır. `instructor_minimum`, `assistant_minimum` ve `jury_minimum` alanları 1–100 arasında tamsayıdır ve 100’den başlar. Belge numarası `certificates.code` birincil anahtardır. İptal edilen belge `(event_id, user_id, role, award)` benzersizliğini korur.

```mermaid
erDiagram
    events ||--o{ album_posts : event_id
    users ||--o{ album_posts : user_id
    users |o--o{ album_posts : person_id
    teams |o--o{ album_posts : team_id
    files |o--o| album_posts : file_id
    album_posts ||--o{ album_likes : post_id
    users ||--o{ album_likes : user_id
    album_posts ||--o{ album_comments : post_id
    users ||--o{ album_comments : user_id
    album_posts ||--o{ album_reports : post_id
    album_comments |o--o{ album_reports : comment_id
    users ||--o{ album_reports : user_id
```

Albüm gönderisinde hazır görsel `art` ile yüklenmiş dosya `file_id` alanlarından yalnız biri doludur. `album_likes` her kullanıcıya gönderi başına tek beğeni hakkı verir. `album_open_reports` aynı kişinin aynı gönderi veya yorum için birden çok açık bildirim oluşturmasını engeller.

## 7. Bütçe ve organizasyon

```mermaid
erDiagram
    events ||--o{ sponsors : event_id
    files |o--o{ sponsors : logo
    events ||--o{ budget_items : event_id
    events ||--o{ ops_inventory : event_id
    teams |o--o{ ops_inventory : team_id
    events ||--o{ ops_meals : event_id
    events ||--o{ ops_tasks : event_id
    users ||--o{ ops_tasks : person
```

Sponsor adı aynı etkinlikte benzersizdir. Bir sponsorun nakit veya ayni katkısı olmalıdır. `budget_items.amount` pozitif tutulur ve `kind` alanı gelir ile gideri ayırır. `ops_single_workspace` kısmi indeksi aynı etkinlikte aynı konum ve adla iki çalışma alanı kaydedilmesini engeller. `ops_inventory.version` eş zamanlı güncellemelerde eski kayıtla işlem yapılmasını önler. Ekipmanın bir bölümü tahsis edilirse aynı işlem içinde kaynak miktarı azaltılır ve ayrı bir satır açılır. `team_id` boşsa ekipman ortak stoktadır. Eğitim maliyeti hakediş kayıtlarından alınır.

## Normalizasyon ve denetim

Rol, ders ataması, takım üyeliği ve teslim katılımcıları ayrı ilişki tablolarıdır. Değişken sayıdaki kriterler, tema seçenekleri ve şablonlar JSON alanlarında tutulur. SQLite `json_valid` ile biçimi, sunucu alan şemalarıyla içeriği denetler. Belge metni, teslimdeki takım adı ve onaylı saatlik ücret özellikle kayıt anındaki değerle saklanır. Güncel profili veya tarifeyi değiştirmek geçmiş kayıtları değiştirmez.

Jüri kartı ve oy kaydı, birleşik `(event_id, submission_id)` anahtarıyla aynı etkinliğin teslimine bağlanır. Ders materyalinin dosya sahibine ait olması ve takım logosunun kullanım izni gibi kuralları ise sunucu denetler. Veritabanına elle yazmak bu kontrolleri atlar. Kritik sorgular için `applications_rank`, `attendance_by_student`, `payments_staff`, `by_judge`, `mail_due`, `album_timeline` ve `files_by_owner` gibi indeksler vardır.

Aşağıdaki salt okunur sorgular, oluşturulmuş bir veritabanında şemayı ve referans bütünlüğünü incelemek için kullanılabilir. İkinci sorgu ihlal yoksa satır döndürmez.

```sql
SELECT type, name, tbl_name, sql
FROM sqlite_schema
WHERE name NOT LIKE 'sqlite_%'
ORDER BY type, name;

PRAGMA foreign_key_check;
PRAGMA integrity_check;
```

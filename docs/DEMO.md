# Jam Adası’nı yerelde deneme

[Kurulum adımlarını](../README.md) tamamladıktan sonra aşağıdaki bağlantıları açın. Örnek kişiler ve belgeler kurgusaldır.

| Etkinlik | Nasıl denenir |
| --- | --- |
| [Jam Adası 2027](http://127.0.0.1:4173/?event=2027#/) | 25 Nisan 2027 saat 23.59’a kadar başvuru yapılabilir. Kamp 10–16 Mayıs. Başvuru sahibi Lale Duru’nun örnek transkripti ve önceki ret kaydı var. |
| [Kış Jam’i](http://127.0.0.1:4173/?event=kis#/jam) | İlk kurulum anından 24 saat önce başlar ve 24 saat sonra kapanır. Takım alanı, teslim ve jüri akışları denenebilir. Süre yeniden başlatınca uzamaz. |
| [2026 arşivi](http://127.0.0.1:4173/?event=2026#/arsiv/2026) | Üç oynanabilir oyun, sonuçlar, kamp albümü ve yarışma teması. [Örnek belge](http://127.0.0.1:4173/#/belge/ADA-26-014) için doğrulama kodu `ADA-26-014`. |

[Giriş sayfasında](http://127.0.0.1:4173/#/giris) bir örnek hesap seçin. Aynı kullanıcıya birden fazla rol atanabilir. Farklı oturumları aynı anda göstermek için ayrı tarayıcı profilleri kullanın. Bir etkinlikten diğerine üst çubuktaki etkinlik adına veya ana sayfadaki **Etkinlik değiştir** düğmesine basarak geçin.

| Rol | Örnek kişi | Denenecek işlem |
| --- | --- | --- |
| Ziyaretçi | Oturum açılmaz | Haritayı keşfetme, program, oyunlar, arşiv ve belge kontrolü |
| Başvuru sahibi | Lale Duru | Başvuruyu izleme, daveti kabul veya ret |
| Katılımcı | Deniz Kaya | Yoklama, fikir kartı, takım ve Kış Jam’i için yeni oyun teslimi |
| Eğitmen | Selin Acar | Atölyede soru yanıtlama, materyal, QR ve gerçekleşen süre |
| Yardımcı eğitmen | Can Eren | Atandığı atölyeler, destek talepleri ve kendi hakedişi |
| Jüri | Nehir Kurt | Kesinleştirilen oyunları taslak olarak puanlama ve onay |
| Organizatör | Okan Demir | Aday inceleme, eğitimler, takımlar, ücretler, bütçe, raporlar ve yayın |
| Sistem yöneticisi | Ada Yel | Yeni kamp açma, ayar kopyalama, rol atama ve arşivleme |

### Başvurudan takıma

1. Yeni bir örnek başvuru için **Kampa başvur** ve **Hesap oluştur** adımlarına gidin. Yerel denemede `aday01@example.test` gibi kullanılmamış bir adres seçin. Bağlantıyı açıp parola belirleyin. [Örnek transkripti](../server/fixtures/sentetik-transkript.pdf) kullanabilirsiniz.
2. Organizatör hesabında **Kamp yönetimi → Başvurular** bölümünü açın. Transkripti kontrol edin, öğrenciliği doğrulayın, değerlendirme kaydedin ve gerekçe girerek davet gönderin. Üniversite adresi doğrulaması ve öğrencilik kontrolü ayrı adımlardır. OBS bağlantısı yoktur.
3. Başvuru sahibi daveti kabul edince etkinlikteki katılımcı rolü otomatik olarak açılır. Kontenjanı hem bekleyen davetler hem kesin kayıtlar kullanır.
4. Eğitim için önce eğitmen hesabından yoklama açın. Katılımcı hesabında sekiz haneli kodu girin. QR bağlantısının fiziksel telefondan açılması için `PUBLIC_URL` telefonun erişebileceği bir adres olmalıdır.
5. Takım dağılımını yapmadan önce etkin katılımcı sayısını ve alanlarını ayarlardaki takım sayısıyla eşleştirin. Oyun teslimi başlamışsa mevcut takımlarda gerekçeli üye değişikliği kullanılabilir.

## Yeni bir deneme oturumu

Kış Jam’i süresi geçtiyse yeni bir dosya adı ve boş bir port seçerek bağımsız bir örnek veritabanı oluşturabilirsiniz. Bu komut mevcut kayıtları korur. Aynı dosyayı tekrar kullandığınızda süre baştan başlamaz.

```sh
DATABASE_PATH=data/ikinci-gosterim.sqlite PORT=4174 PUBLIC_URL=http://127.0.0.1:4174 npm start
```

[İkinci oturumdaki Kış Jam’i sayfasını açın](http://127.0.0.1:4174/?event=kis#/jam). Bu sayfadaki diğer bağlantılar ilk sunucunun 4173 portuna gider.

## İnternet üzerinden değerlendirme

[Değerlendirme kurulumunda](DAGITIM.md#dönem-projesi-için-parola-korumalı-değerlendirme-kurulumu) örnek rol seçimi kapalıdır. Kurulumda oluşturulan özel listedeki e-posta ve parolayla giriş yapın. Bu listedeki dokuz hesap katılımcı, eğitmen, yardımcı eğitmen, iki jüri, iki organizatör, başvurusu olan öğrenci ve yeni adayı kapsar. Sistem yöneticisi ayrıca oluşturulur.

- Yeni adayla Jam Adası için başvuru gönderin. İki organizatörle farklı tarayıcı profillerinden puan verin. Değişen başvurunun eski inceleme ekranından onaylanamadığını doğrulayın.
- Davet edilen adayla **Başvuru durumum** ekranında yanıt verin. Örnek adreslere dış posta gönderilmez. Katılımcı rolünün yalnızca ilgili kampta açıldığını kontrol edin.
- Kış Jam’i teslim penceresinde sürümü kesinleştirin. İki jüri hesabı farklı puanlar kaydetsin. Sonuçların ilan saatinden önce ziyaretçiye gösterilmediğini kontrol edin.
- 2026 arşivini ziyaretçi olarak açın. Örnek belgeyi doğrulayın. Yeni kamp taslağına geçtiğinizde arşivin verileri ve görünümü korunur.

Bu ortamda örnek başvuru ve yarışma süreleri ilk açılışa göre belirlenir. Yerel denemedeki sabit tarihler ve 24 saatlik süre yalnız geliştirme ortamına aittir.

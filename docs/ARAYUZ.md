# Jam Adası arayüz standardı

Aynı ekranda sayfalar arasında geçiş yaparken üst menü ve ana eylem yer değiştirmez. Etkinlik değiştiğinde kapak görseli, logo ve kullanılabilir işlemler değişebilir. Üç örnek kamp Jam Adası renklerini paylaşır. Açık ve koyu tema aynı yerleşimi kullanır.

## Menü ve kapak

- Ana sayfa, aşağı kaydırılmış ana sayfa ve iç sayfalar aynı üst menüyü kullanır. Sıra **Kamp rehberi · Program · Game Jam · Oyunlar · Duyurular** şeklindedir. Her bağlantının yeri sabittir. Giriş ve başvuru bağlantısı, hedef sayfadayken de yerini korur. Oturum açıldığında aynı alanda bildirim, panel ve hesap araçları bulunur.
- 1000 piksel altında beş bağlantı birlikte menüye taşınır. 540 piksel ve altında üstte hesap, tema ve menü düğmeleri kalır. Başvuru veya panel işlemi menüden yapılabilir. Menüde kamp ve arşiv gruplarının yeri sabittir. Son grup kullanıcı rolüne göre doldurulur.
- Seçili bağlantı, fareyle üzerine gelinen bağlantı ve klavye odağı için tek bir çizgi kullanılır. Çizgi 3 piksel kalınlığında ve bağlantı kutusunun altından 2 piksel içeridedir. Üzerine gelindiğinde saydamlık değişir. Klavye odağında ayrıca bir çerçeve görünür.
- Paneldeki ikinci şerit yalnızca ilgili çalışma alanının bölümlerini gösterir. Dar ekranda yatay kaydırılabilir. Ekran boyutu değiştiğinde seçili sekme görünür kalır. Uçlardaki gölgeleme, kaydırılabilecek tarafı belirtir.
- Üç örnek kamp aynı kapak çerçevesini, tarih ve konum satırlarını, ana düğme ölçüsünü ve alt hizayı paylaşır. Harita üzerindeki dört bağlantı yalnızca ada çiziminde görünür. Çok uzun başlık ve konumlar için görsel kapak metne alan açar. Takvim veya konum bilgisi kesilmez.
- Başlıklar, sayfa içi gezinme ve işlem alanları aynı içerik genişliğini paylaşır. Sayfa stilleri değişirken bir önceki modülün kuralları devreden çıkar. Bir bağlantıyı doğrudan açmakla menüden açmak aynı sonucu verir.
- Yarışma sayacında rakamlar eşit genişlik kaplar. Saniye değiştiğinde kart yüksekliği ve çizimin yeri korunur. Dar ekranda yelkenli rakamların dışında kalır.

## Ölçüler

| Bileşen | Standart |
| --- | --- |
| İçerik ve üst menü | En fazla 1160 px, normalde görünümün %90’ı |
| Üst şerit | Masaüstünde 76 px, tablette 68 px, dar mobilde 64 px |
| İç sayfa başlığı | 32–48 px, kalın, satır yüksekliği 1,1 |
| Bölüm başlığı | 24–36 px, mobil düzenlerde içeriğe uygun alt boyut |
| Metin | DM Sans, gövde 16 px, etiket 15 px, ikincil bilgi 14 px |
| Ana eylem ve form | 48 px temel yükseklik. Metin uzarsa satır sayısına göre büyür. |
| Yardımcı düğme ve sekme | 44 px. Yoğun listelerde tek simgeli düğme 40 px. |
| Kapak eylemi | 1466 px genişlikte 315 × 69 px, 390 px genişlikte 211 × 48 px |

Ölçüler CSS pikseli cinsindendir. Kesirli değerler en yakın tam sayıya yuvarlanmıştır. Yüksek çözünürlüklü bir ekranda tek CSS pikseli birden çok fiziksel piksele karşılık gelebilir.

## Renkler ve durumlar

| Kullanım | Değişken | Açık | Koyu |
| --- | --- | --- | --- |
| Zemin | `--paper` | `#FFF8E8` | `#0E2230` |
| Kart ve menü | `--card` | `#FFFDF5` | `#152F41` |
| İkincil yüzey | `--sand` | `#F3ECD9` | `#203D50` |
| Başlık ve metin | `--ink` | `#123955` | `#FFFAEA` |
| İkincil bilgi | `--muted` | `#506376` | `#BAD0DB` |
| Ayraç | `--line` | `#DED8C6` | `#3A5363` |
| Başarı | `--teal` | `#086956` | `#7BE4CC` |
| Hata | `--rust` | `#AD482B` | `#FFAC93` |
| Vurgu | `--sun` | `#FFD05B` | `#FFD05B` |
| Vurgu üzerindeki metin | `--on-sun` | `#102F47` | `#102F47` |

Ana düğme, başlık çizgisi ve menü vurgusu varsayılan olarak Jam Adası sarısını kullanır. PDF’nin 02 ve 20. maddeleri için yönetici özel vurgu rengini açıkça etkinleştirebilir. Renk seçimi [okunabilirlik denetiminden](../pages/event-accent.js) geçer ve kaydedilmiş özel arşiv ayarları korunur. Düğmenin alt gölgesi ortak vurgu renginden türetilir. Seçili sekmelerde dolu yüzey, seçili menü bağlantısında çizgi, klavye odağında çerçeve kullanılır. Koyu temada renkler değişirken oyun görselleri ve basılı sertifika tasarımı korunur.

## Tekrar kontrol

`npm run test:e2e` içindeki [yerleşim testleri](../tests/layout.e2e.mjs), üç etkinliği açık ve koyu temada 320, 390, 540, 620, 621, 768, 999, 1024, 1200, 1466 ve 1920 pikselde karşılaştırır. Kapakların yüksekliğini, düğme ve başlık çizgisinin rengini, tarih ve ana düğme koordinatlarını, etkinlik seçicinin hizasını ve öğelerin çakışıp çakışmadığını denetler. Üst menünün ekran görüntüsünde aktif Program ve üzerine gelinen Game Jam çizgileri 55, 56 ve 57. satırlarda ölçülür. İlk satırın koordinatı sıfırdır.

`npm run test:ui` geçici veritabanı ve yerel Chrome kullanır. Ziyaretçi sayfaları ile başvuru sahibi, katılımcı, eğitmen, yardımcı eğitmen, jüri, organizatör ve sistem yöneticisi ekranlarını açar. 110 sayfa ve durumun her biri 320, 390, 768 ve 1466 pikselde açık ve koyu temayla açılır. 880 görünüm için ölçümler ve ekran görüntüleri kaydedilir. Üstteki logonun, bağlantıların, tema ve menü düğmelerinin koordinatları aynı genişlikte tüm roller için karşılaştırılır.

- `output/arayuz/index.html` açık ve koyu temaları yan yana gösterir. Bir görseli tam çözünürlükte açmak için üzerine tıklayın.
- `output/arayuz/olcumler.json` her görünümün yolunu, boyutunu, metin örneği sayısını ve uyarılarını içerir.
- Düz zeminli metinlerde 4,5∶1, büyük metinde 3∶1 kontrast eşiği aranır. `npm run test:contrast` fotoğraflı alt bantta metinli ve metinsiz görüntüleri karşılaştırır. Harflerin denk geldiği zeminlerde aynı eşikler aranır. Diğer çizim ve fotoğraflar görsel olarak incelenir. Otomatik tarama fiziksel cihaz veya kapsamlı erişilebilirlik denetimi yerine geçmez.

Tam boy ekran kayıtları yerelde tutulur. Dağıtım ZIP’i testleri ve galeri üreticisini içerir. Kaynaklar [ortak bileşenler](../styles.css), [tema](../theme.css), [gezinme](../main.js) ve [kapak](../pages/home.css) dosyalarındadır.

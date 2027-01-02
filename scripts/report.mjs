import PDFDocument from 'pdfkit'
import sharp from 'sharp'
import {createWriteStream,readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {once} from 'node:events'
// Generate the project report only from a completed acceptance run.
const folder='tmp/teslim/evidence/'
const read=path=>readFileSync(path,'utf8')
const {version}=JSON.parse(read('package.json'))
const date=new Date().toLocaleDateString('tr-TR',{year:'numeric',month:'long',day:'numeric',timeZone:'Europe/Istanbul'})
function passed(name){
 const log=read('tmp/teslim/'+name+'.log')
 const count=Number(log.match(/^# tests (\d+)$/m)?.[1])
 assert(log.includes('jam-adasi@'+version+' ')&&count>0&&log.includes('# pass '+count+'\n')&&log.includes('# fail 0\n')&&log.includes('# skipped 0\n'),name)
 return String(count)
}
const unit=passed('unit'),chrome=passed('browser'),tls=passed('tls'),host=passed('host')
const {audit,errors}=JSON.parse(read('output/arayuz/olcumler.json'))
assert.equal(errors.length,0)
const views=audit.flatMap(entry=>entry.views)
assert(audit.length&&views.length===audit.length*8&&views.every(view=>!view.issues.length))
const contrast=JSON.parse(read('output/arayuz/alt-bant.json'))
assert(contrast.length===126&&contrast.every(row=>!row.h2.bad&&!row.p.bad))
const measurements=read('tmp/teslim/perf.log').split('\n').filter(line=>line.startsWith('{')).map(line=>JSON.parse(line)).slice(1)
assert.deepEqual(measurements.map(m=>m.label),['Oturum','Takvim','Başvuru','Teslim'])
assert(measurements.every(m=>m.concurrency===24&&m.count===(m.codes[200]||m.codes[201])+(m.codes[409]||0)))
const ms=n=>n.toFixed(2).replace('.',',')+' ms'
mkdirSync('output/pdf',{recursive:true})
const pdf=new PDFDocument({size:'A4',margin:0,lang:'tr-TR',autoFirstPage:false,info:{Title:'Jam Adası · Dönem Projesi Raporu',Author:'Jam Adası'}})
const stream=createWriteStream('output/pdf/Jam-Adasi-Proje-Raporu.pdf')
pdf.pipe(stream)
pdf.registerFont('sans','assets/AdaSans.ttf').registerFont('book','assets/AdaDisplay.ttf').registerFont('italic','assets/AdaItalic.ttf')
const navy='#123955',dim='#435f71',sea='#087566',sand='#fff8e8',gold='#ffd05b',rule='#d7cfbb'
const W=595.28,H=841.89,left=42,w=W-2*left
const text=(str,x,y,size=11,width=w,face='sans',color=navy,extra={})=>{
 pdf.font(face).fontSize(size).fillColor(color).text(str,x,y,{width,lineGap:2.2,...extra})
 return pdf.y
}
const line=(x,y,len=w,color=rule)=>pdf.moveTo(x,y).lineTo(x+len,y).lineWidth(.8).stroke(color)
function page(n,title){
 pdf.addPage()
 pdf.rect(0,0,W,H).fill(sand)
 pdf.rect(0,0,W,7).fill(navy)
 pdf.rect(left,0,74,7).fill(gold)
 text('BAÜN    /    BİLGİSAYAR MÜHENDİSLİĞİ',left,28,8.5,340,'sans',navy,{characterSpacing:1.1})
 text(title,left+312,28,9.3,199,'sans',sea,{align:'right'})
 line(left,48)
 line(left,785)
 text('Jam Adası    /    İleri İnternet Programlama',left,798,9,355,'sans',dim)
 text('0'+n+'    /    04',left+389,798,9,122,'sans',dim,{align:'right'})
}
async function shot(name,x,y,width,height){
 const jpg=await sharp(folder+name+'.png').jpeg({quality:92,mozjpeg:true}).toBuffer()
 pdf.save().roundedRect(x,y,width,height,9).clip().image(jpg,x,y,{width}).restore()
}
const kicker=(label,y)=>text(label,left,y,9,w,'sans',sea,{characterSpacing:1.4})
function row(num,title,body,y){
 line(left,y)
 text(num,left,y+12,15,34,'italic',sea)
 text(title,left+36,y+11,13,157,'book')
 const end=text(body,left+197,y+11,10.4,w-197,'sans',dim)
 if(end>y+73) console.log('check',title,end-y)
}
page(1,'Dönem projesi   /   '+date)
text('Jam Adası',left,63,46,w,'italic')
text('Oyun Geliştirme Kampı ve Game Jam Yönetim Platformu',left,125,16,w,'book')
text('Öğrenciler başvurularını ve takım çalışmalarını tek hesaptan izler. Organizatörler her kampın programını, kontenjanlarını, seçim ölçütlerini ve görünümünü bağımsız olarak yönetir.',left,158,11.8,w,'sans',dim)
await shot('home-1440',left,214,w,278)
text('01    Ana sayfada dört harita noktası başvuruya, programa, yarışmaya ve oyunlara açılır.',left,504,9,w,'sans',dim)
kicker('YEREL GÖSTERİM',544)
row('1','Başvuru dönemi','Jam Adası 2027’de örnek öğrenci hesabını açın. Başvuruyu incelemek ve davet göndermek için organizatör paneline geçin.',566)
row('2','Yarışma dönemi','Kış Jam’i ilk kurulum sırasında devam eder. Katılımcı olarak takım alanını açın, bir oyun sürümü gönderin ve jüri için kesinleştirin.',636)
row('3','Etkinlik arşivi','2026 kampının temasını, oyunlarını ve sonuçlarını inceleyin. Belge doğrulama ekranında ADA-26-014 kodunu deneyin.',706)

page(2,'Uygulama   /   Tasarım ve mimari')
text('Bir kampın işleyişi',left,64,32,w,'book')
text('Etkinlik seçimi, erişilebilen kayıtları ve görevleri belirler. Açık ve koyu görünüm tercihi sayfalar arasında korunur.',left,114,11.7,w,'sans',dim)
await shot('yonetim-1280',left,170,363,255)
await shot('panel-390',left+379,170,132,285)
text('02    Organizatörün genel görünümü ve mobil paneli',left,438,9,366,'sans',dim)
row('1','Başvuru ve kabul','Hesap sahibi üniversite adresini doğrular. Organizatör transkripti inceler. Kontenjan kontrolü, davet ve posta kaydı tek veritabanı işleminde tamamlanır.',477)
row('2','Eğitim ve ücret','Süreli QR veya manuel yoklama ile devam oranı hesaplanır. Onaylanan süre ve tarife hakedişe yazılır. Sonraki tarife değişiklikleri geçmiş tutarı etkilemez.',551)
row('3','Takım ve jüri','Fikir kartları takım kurulana kadar gizlidir. Oyun sürümleri ayrı tutulur. Jüri üyeleri bağımsız puan verir. Sonuçlar belirlenen saatte görünür.',625)
row('4','Veri ve güvenlik','TypeScript sunucusu her istekte rolü ve kaynak sahipliğini denetler. SQLite, kayıtlarla dosyaları birlikte saklar. HTML5 oyunları kısıtlı bir tarayıcı çerçevesinde çalışır.',699)

page(3,'Arayüz   /   Ekran karşılaştırması')
text('Kapaklar ve menü hizası',left,64,31,w,'book')
text('Üç örnek kamp Jam Adası renklerini paylaşır. Kapak görseli değişirken tarih, konum, ana düğme ve etkinlik seçici aynı hizada kalır.',left,112,11.3,w,'sans',dim)
const pair=(w-12)/2
await shot('2027-light-1466',left,163,pair,135)
await shot('kis-light-1466',left+pair+12,163,pair,135)
text('Jam Adası    /    1466 px',left,306,9.3,pair,'sans',dim)
text('Kış Jam’i    /    1466 px',left+pair+12,306,9.3,pair,'sans',dim)
kicker('PROGRAM SEÇİLİ   /   İMLEÇ GAME JAM ÜZERİNDE',344)
for(const [i,mode] of ['light','dark'].entries()){
 const header=await sharp(folder+'menu-'+mode+'.png').extract({left:140,top:0,width:1186,height:76}).png().toBuffer()
 pdf.image(header,left,365+i*38,{width:w})
}
text('İki çizgi de 3 piksel kalınlığında. Açık ve koyu temada aynı üç piksel satırını kaplıyor.',left,444,10.4,w,'sans',dim)
line(left,479)
await shot('2027-light-390',left,503,114,246)
await shot('kis-dark-390',left+125,503,114,246)
const right=left+262
text('Mobil ve masaüstü',right,503,17,w-262,'book')
text('Chrome’da üç etkinlik kapağını 320 ile 1920 piksel arasında 11 ekran genişliğinde karşılaştırdık. 390 piksel genişlikte her kapak 619 piksel yüksekliğinde.',right,535,10.8,w-262,'sans',dim)
text('Sayfa incelemesi',right,627,17,w-262,'book')
text(audit.length+' sayfa ve durum için '+views.length+' görünüm ölçüldü. İki temada menü hizası ve taşmalar kontrol edildi. Alt bantta ayrıca 126 görünümde metin ve arka plan kontrastı ölçüldü.',right,659,10.8,w-262,'sans',dim)

page(4,'Doğrulama   /   '+version)
text('Test sonuçları',left,64,32,w,'book')
for(const [i,[num,label]] of [[unit,'Birim ve sunucu testi'],[chrome,'Chrome senaryosu'],['24','Kritik kabul senaryosu']].entries()){
 const x=left+i*174
 pdf.roundedRect(x,123,163,86,8).fill(i===0?navy:i===1?gold:'#dceee6')
 text(num,x+14,129,30,135,'book',i===0?sand:navy)
 text(label,x+14,180,10,140,'sans',i===0?sand:navy)
}
text('Ayrıca '+tls+' HTTPS testi ve '+host+' sunucu testi geçti. Caddy ve ClamAV üzerinden 10 MiB PDF ve 40 MiB video yüklendi. Yeniden başlatma sonrasında içerik ve erişim izinleri doğrulandı.',left,228,11.3,w,'sans',dim)
kicker('24 EŞZAMANLI İSTEKLE ÖLÇÜM',290)
const rows=[['İşlem','İstek','Ortanca','%95 süresi','Sonuç'],...measurements.map(m=>[
 m.label,String(m.count),ms(m.p50),ms(m.p95),m.codes[409]?(m.count-m.codes[409])+' kayıt, '+m.codes[409]+' tekrar':m.count+' başarılı'
])]
for(const [i,values] of rows.entries()){
 const y=315+i*30
 if(i===0) pdf.roundedRect(left,y,w,30,4).fill(navy)
 else line(left,y+29)
 for(const [j,col] of values.entries())text(col,left+[11,112,175,268,373][j],y+8,10.3,[98,60,90,95,134][j],'sans',i===0?sand:navy)
}
text('Her aday ve takım için bir kayıt oluştu. Yinelenen '+measurements.reduce((sum,m)=>sum+(m.codes[409]||0),0)+' istek HTTP 409 aldı. Ölçüm, aynı makinede bellek içi veritabanı ve hazır oturumlarla yapıldı. Dosya yükleme ve parola hesaplama süreleri ölçüme dahil edilmedi.',left,482,10.8,w,'sans',dim)
kicker('KURULUM VE SINIRLAR',554)
text('Paket açıldıktan sonra',left,579,14,w,'book')
text('Node.js 22.23.x ile npm ci ve npm start komutlarını çalıştırın. Tarayıcıda http://127.0.0.1:4173 adresini açın. Örnek hesaplarda yalnız sentetik veri kullanın.',left,604,11,w,'sans',dim)
text('Canlı değerlendirme',left,654,14,w,'book')
const url='https://d30fvkaaouugk9.cloudfront.net'
text(url,left,679,11.4,w,'sans',sea,{link:url,underline:true})
text('2 Ocak 2027’de HTTPS, üç etkinlik ve arşiv puanları dış ağdan doğrulandı. Yalnız örnek veriler kullanın. Gerçek kayıt ve dış e-posta teslimi kapalıdır. Teslim ölçütleri docs/TESLIM.md içindedir.',left,701,10.8,w,'sans',dim)
const repo='https://github.com/mehmetmasa/baun-gamejam'
text(repo,left,751,10.4,w,'sans',sea,{link:repo,underline:true})
pdf.end()
await once(stream,'finish')

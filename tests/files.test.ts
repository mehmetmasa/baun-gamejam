import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import sharp from 'sharp'
import { app } from '../server/app.ts'
import { one, run } from '../server/base.ts'
import { purgeOrphans } from '../server/files.ts'
import { as } from './helper.ts'
import { samplePdf } from './pdf.ts'

const transcript = '/api/files?kind=transcript'
const media = '/api/files?kind=media'
const storedCount = () => one<{ count: number }>('SELECT count(*) AS count FROM files')!.count

// Keep all xref offsets intact by adding harmless comments after the trailer.
function paddedPdf(pdf: Buffer, size: number) {
  const marker = pdf.lastIndexOf('startxref')
  assert.ok(marker > 0)
  const padding = Buffer.alloc(size - pdf.length, '%' + '.'.repeat(250) + '\n')
  padding[padding.length - 1] = 10
  return Buffer.concat([pdf.subarray(0, marker), padding, pdf.subarray(marker)])
}

test('Transkript yalnızca sahibine ve başvuruya bağlandığında ilgili organizatöre açılır', async () => {
  const owner = await as(10)
  const manager = await as(8)
  const pdf = await samplePdf()
  const { body: { id } } = await owner.post(transcript)
    .attach('file', pdf, 'sentetik-transkript.pdf').expect(201)
  assert.ok(id)
  const path = '/api/files/' + id
  const download = await owner.get(path).expect(200)
  assert.match(download.headers['content-type'], /^application\/pdf/)
  assert.match(download.headers['content-disposition'], /^attachment/)
  assert.doesNotMatch(download.headers['content-disposition'], /sentetik-transkript/)
  assert.match(download.headers['cache-control'], /no-store/)
  assert.deepEqual(download.body, pdf)
  await manager.get(path).expect(404)
  const attached = run('UPDATE applications SET transcript=? WHERE user_id=10 AND event_id=?', id, '2027')
  assert.equal(attached.changes, 1)
  await manager.get(path).expect(200)
  await request(app).get(path).expect(404)
  await (await as(1)).get(path).expect(404)
  await (await as(8, 'kis')).get(path).expect(404)
  await (await as(10, 'kis')).get(path).expect(404)
  await owner.get(path + '.pdf').expect(404)
  await owner.get('/api/files/..%2Findex.html').expect(404)
})

test('Taklit dosya, aktif PDF ve izin dışı tür kaydedilmez', async () => {
  const user = await as(10)
  const before = storedCount()
  const pdf = await samplePdf()
  await (await as(0)).post(transcript).attach('file', pdf, 'ornek.pdf').expect(401)
  await user.post(transcript).attach('file', Buffer.from('geçersiz belge'), 'belge.pdf').expect(400)
  await user.post(transcript).attach('file', pdf.subarray(0, 100), 'eksik.pdf').expect(400)
  await user.post(transcript).attach('file', pdf, { filename: 'belge.exe', contentType: 'application/pdf' }).expect(400)
  await user.post(transcript).attach('file', await samplePdf(true), 'etkin.pdf').expect(400)
  await user.post(media).attach('file', pdf, 'belge.pdf').expect(403)
  assert.equal(storedCount(), before)
})

test('Virüs tarayıcıya erişilemiyorsa yükleme tamamlanmaz', async () => {
  const owner = await as(10)
  const before = storedCount()
  const original = process.env.CLAMSCAN_PATH
  try {
    process.env.CLAMSCAN_PATH = '/nonexistent/clamav-test-scanner'
    await owner.post(transcript).attach('file', await samplePdf(), 'kontrol.pdf').expect(503)
    assert.equal(storedCount(), before)
  } finally {
    if (original === undefined) delete process.env.CLAMSCAN_PATH
    else process.env.CLAMSCAN_PATH = original
  }
})

test('Transkript tam 10 MiB olduğunda kabul edilir, bir bayt fazlası reddedilir', async () => {
  const owner = await as(10)
  const maxBytes = 10 * 1024 ** 2
  const pdf = await samplePdf()
  await owner.post(transcript).attach('file', paddedPdf(pdf, maxBytes), 'tam.pdf').expect(201)
  const before = storedCount()
  await owner.post(transcript).attach('file', paddedPdf(pdf, maxBytes + 1), 'buyuk.pdf').expect(413)
  assert.equal(storedCount(), before)
})

test('Yükleme kotası dosya sahibi ve etkinlik bazında uygulanır', async () => {
  const owner = await as(4)
  const pdf = await samplePdf()
  // Populate the preceding 499 rows without hundreds of PDF parsing requests.
  run(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<499)
       INSERT INTO files(id,event_id,user_id,kind,mime,size,content,created_at)
       SELECT 'kota-' || i,'2027',4,'transcript','application/pdf',?,?,? FROM n`,
      pdf.length, pdf, Date.now())
  await owner.post(transcript).attach('file', pdf, 'son.pdf').expect(201)
  await owner.post(transcript).attach('file', pdf, 'fazla.pdf').expect(413)
  await (await as(4, 'kis')).post(transcript).attach('file', pdf, 'kis.pdf').expect(201)
  await (await as(3)).post(transcript).attach('file', pdf, 'diger.pdf').expect(201)
})

test('Fotoğraf dönüştürülür, özgün konum ve kamera meta verileri sunulmaz', async () => {
  const owner = await as(1)
  const image = await sharp({ create: { width: 2000, height: 500, channels: 3, background: '#278c95' } })
    .withExif({ IFD0: { Artist: 'Sentetik kullanıcı', Make: 'Örnek kamera' } }).jpeg().toBuffer()
  assert.ok((await sharp(image).metadata()).exif)
  const { body: { id } } = await owner.post(media).attach('file', image, 'ornek.jpg').expect(201)
  const path = '/api/files/' + id
  const photo = await owner.get(path).expect(200)
  assert.equal(photo.headers['content-type'], 'image/webp')
  const metadata = await sharp(photo.body).metadata()
  assert.equal(metadata.format, 'webp')
  assert.ok(metadata.width <= 1920)
  assert.equal(metadata.exif, undefined)
  const slice = await owner.get(path).set('Range', 'bytes=2-10').expect(206)
  assert.equal(slice.headers['content-range'], 'bytes 2-10/' + photo.body.length)
  assert.deepEqual(slice.body, photo.body.subarray(2, 11))
  await owner.get(path).set('Range', 'bytes=' + photo.body.length + '-').expect(416)
  await request(app).get(path).expect(404)
  await (await as(2)).get(path).expect(404)
  await owner.post(media).attach('file', await samplePdf(), 'sahte.jpg').expect(400)
})

test('Geçici dosya temizliği yalnız 24 saatten eski ve bağlantısız kayıtları siler', async () => {
  const owner = await as(1)
  const pdf = await samplePdf()
  const upload = async () => (await owner.post(transcript).attach('file', pdf, 'ornek.pdf').expect(201)).body.id as string
  const orphan = await upload()
  const fresh = await upload()
  const attached = await upload()
  const draft = await upload()
  run('UPDATE applications SET transcript=? WHERE user_id=1 AND event_id=?', attached, '2027')
  for (const [user, file] of [[1, draft], [2, orphan]]) {
    run('INSERT INTO admission_drafts(event_id,user_id,data,updated_at) VALUES (?,?,?,?)',
        '2027', user, JSON.stringify({step: 1, data: {transcript: file}}), Date.now())
  }
  run('UPDATE files SET created_at=? WHERE id IN (?,?,?)', Date.now() - 25 * 3600_000, orphan, attached, draft)
  purgeOrphans()
  await owner.get('/api/files/' + orphan).expect(404)
  await owner.get('/api/files/' + fresh).expect(200)
  await owner.get('/api/files/' + attached).expect(200)
  await owner.get('/api/files/' + draft).expect(200)
})

test('Yalnız geçerli video kapsayıcıları yüklenebilir, özgün video parçalı okunabilir', async () => {
  const author = await as(1)
  for (const type of ['webm', 'mp4']) {
    const {body:{id}} = await author.post(media).attach('file', 'tests/fixtures/clip.' + type).expect(201)
    const part = await author.get('/api/files/' + id).set('Range', 'bytes=0-31').expect(206)
    assert.equal(part.headers['content-type'], 'video/' + type)
    assert.equal(part.headers['content-length'], '32')
  }
  const fake = Buffer.from('000000106674797069736f6d00000000000000086d6f6f76000000086d646174', 'hex')
  await author.post(media).attach('file', fake, 'gecersiz.mp4').expect(400)
})

test('Tanıtım videosu sürüme bağlı kalır. Albüm, diğer takımlar ve yayımlanmamış oyunlar birbirinden ayrılır.',async()=>{
  const owner=await as(1,'kis'), teammate=await as(2,'kis'), other=await as(4,'kis')
  const jury=await as(7,'kis'), staff=await as(8,'kis'), guest=await as(0,'kis')
  const submit='/api/submissions'
  const body={
    title:'Dalgalar',genre:'Macera',engine:'Canvas',technologies:'JavaScript',
    description:'Kayalardan kaç.',controls:'Yön tuşlarıyla ilerle.',cover:'fener',
    url:'https://example.test/dalgalar',source:'https://example.test/source',baseVersion:0,
    members:[1,2,3].map(id=>({id,duty:id===3?'Tasarım':'Programlama'}))
  }
  const upload=async(path:string,kind=media):Promise<string>=>
    (await owner.post(kind).attach('file',path).expect(201)).body.id
  const video=await upload('tests/fixtures/clip.webm')
  const albumVideo=await upload('tests/fixtures/clip.mp4')
  const screenshot=await upload('assets/kare-1.webp','/api/files?kind=cover')
  const image=await upload('assets/kare-2.webp')
  const album={title:'Oyun tanıtımı',story:'Takım oyunu ilk kez deniyor.',visibility:'public',category:'Ada hayatı',
    day:one("SELECT start FROM events WHERE id='kis'")!.start}
  await owner.post('/api/album').send({...album,fileId:albumVideo}).expect(201)
  await owner.post(submit).send({...body,video:albumVideo}).expect(409)
  await owner.post(submit).send({...body,video:image}).expect(422)
  await owner.post(submit).send({...body,video:screenshot}).expect(404)
  await owner.post(submit).send({...body,screenshots:[screenshot,screenshot]}).expect(422)
  await teammate.post(submit).send({...body,video}).expect(404)
  await owner.post(submit).send({...body,video,screenshots:[screenshot]}).expect(201)
  await owner.post('/api/album').send({...album,fileId:video}).expect(404)
  await owner.post(submit).send({...body,baseVersion:1,screenshots:[video]}).expect(404)
  const latest=await teammate.post(submit).send({...body,baseVersion:1,video,screenshots:[screenshot]}).expect(201)
  const endpoint=submit+'/'+latest.body.id
  const visible=(await teammate.get(submit).expect(200)).body.versions
  assert.deepEqual(visible.map((row:{video:string})=>row.video),[video,video])
  const file='/api/files/'+video
  run('UPDATE files SET created_at=? WHERE id=?',Date.now()-25*3600000,video)
  purgeOrphans()
  await teammate.get(file).expect(200)
  await staff.get(file).expect(200)
  await jury.get(file).expect(404)
  await guest.get(file).expect(404)
  await other.get(file).expect(404)
  await (await as(1,'2027')).get(file).expect(404)
  const member=one("SELECT team_id,track FROM team_members WHERE user_id=1 AND event_id='kis'")!
  run("DELETE FROM team_members WHERE user_id=1 AND event_id='kis'")
  try { await owner.get(file).expect(404) }
  finally {
    run("INSERT INTO team_members(event_id,team_id,user_id,track) VALUES('kis',?,1,?)",member.team_id,member.track)
  }
  await teammate.post(endpoint+'/final').send({}).expect(200)
  await jury.get(file).expect(200)
  await guest.get(file).expect(404)
  await staff.post(endpoint+'/publish').send({}).expect(200)
  const clip=await guest.get(file).set('Range','bytes=0-31').expect(206)
  assert.equal(clip.headers['content-type'],'video/webm')
  assert.equal(clip.headers['content-length'],'32')
  await guest.get('/api/files/'+screenshot).expect(200)
})

test('Atölye dosyası paylaşılmadan önce gizlidir ve görevi biten personele kapanır', async () => {
  const trainer = await as(5)
  const student = await as(1)
  const lesson = one(`SELECT l.id FROM lessons l JOIN lesson_staff s ON l.id=s.lesson_id
    WHERE l.event_id='2027' AND s.user_id=5 ORDER BY l.id LIMIT 1`)!
  const {body:{id}} = await trainer.post('/api/files?kind=material')
    .attach('file', Buffer.from('let skor = 0'), 'ornek.txt').expect(201)
  const url = '/api/files/' + id
  await student.get(url).expect(404)
  await trainer.post('/api/learn/lesson/' + lesson.id + '/material')
    .send({title:'Puanlama örneği',fileId:id}).expect(201)
  await student.get(url).expect(200)
  await (await as(7)).get(url).expect(404)
  await (await as(1, 'kis')).get(url).expect(404)
  await trainer.get(url).expect(200)
  run('DELETE FROM lesson_staff WHERE lesson_id=? AND user_id=5', lesson.id)
  await trainer.get(url).expect(404)
})

test('Takımdan ayrılan üye, yüklediği takım logosuna eski oturumla erişemez', async () => {
  const uploader = await as(1,'kis')
  const teammate = await as(2,'kis')
  const outside = await as(4,'kis')
  const {body:{id}} = await uploader.post('/api/files?kind=image').attach('file', 'assets/avatar-1.webp').expect(201)
  const url = '/api/files/' + id
  await teammate.get(url).expect(404)
  const {body:{team}} = await uploader.get('/api/teams').expect(200)
  await uploader.post('/api/teams/profile').send({
    teamId:team.id, logo:id, name:team.name, bio:team.bio, repo:team.repo
  }).expect(200)
  await teammate.get(url).expect(200)
  await outside.get(url).expect(404)
  run("DELETE FROM team_members WHERE user_id=1 AND event_id='kis'")
  await uploader.get(url).expect(404)
  await teammate.get(url).expect(200)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {as} from './helper.ts'
import {all,one,run} from '../server/base.ts'
import {attendanceSummary,attendanceSummaries} from '../server/learn.ts'
import {samplePdf} from './pdf.ts'

const path='/api/learn/lesson'
const lesson=()=>one<{id:number}>("SELECT id FROM lessons WHERE event_id='2027' ORDER BY id LIMIT 1")!.id

test('Genel programda yalnız eğitmen baş harfleri gösterilir, arşiv profil değişikliğinden etkilenmez',async t=>{
  const archive=await as(0,'2026'),current=await as(0)
  const person=one('SELECT name FROM users WHERE id=5')!
  const before=await archive.get('/api/learn').expect(200)
  const teachers=before.body.lessons[0].staff
  assert.equal(teachers[0].name,'S. A.')
  assert.deepEqual(Object.keys(teachers[0]).sort(),['name','role'])
  assert(!before.text.includes(person.name))
  assert(!(await current.get('/api/learn')).text.includes(person.name))
  t.after(()=>{run('UPDATE users SET name=? WHERE id=5',person.name)})
  run("UPDATE users SET name='Mavi Kıyı' WHERE id=5")
  assert.deepEqual((await archive.get('/api/learn')).body.lessons[0].staff,teachers)
  assert.equal((await current.get('/api/learn')).body.lessons[0].staff[0].name,'M. K.')
})

test('Eğitim planında etkinlik sınırı, salon, ekip ve zaman çakışmaları denetlenir',async()=>{
  const manager=await as(8), guest=await as(0), mentor=await as(6)
  const data={
    title:'Işık atölyesi',room:'Deneme stüdyosu',description:'Işık denemeleri',
    day:'2027-05-10',time:'19:30',minutes:90,staff:[{id:5,role:'egitmen'}]
  }
  await guest.get('/api/learn/manage').expect(401)
  await mentor.post(path).send(data).expect(403)
  await manager.post(path).send({...data,day:'2027-05-09'}).expect(400)
  await manager.post(path).send({...data,staff:[{id:7,role:'egitmen'}]}).expect(400)
  await manager.post(path).send({...data,time:'11:30'}).expect(409)
  const {body:{id}}=await manager.post(path).send(data).expect(200)
  await manager.post(path).send(data).expect(409)
  await manager.post(path).send({...data,id,time:'20:00'}).expect(200)
  const view=(await guest.get('/api/learn').expect(200)).body
  assert.equal(view.lessons.find((l:{id:number})=>l.id===id).time,'20:00')
  assert.equal(view.roster,undefined)
  await mentor.get(path+'/'+id+'/staff').expect(403)
  await manager.post(path+'/'+id+'/delete').send({}).expect(200)
  await manager.post(path+'/'+id+'/delete').send({}).expect(404)
  const activity={title:'Gün sonunda',day:data.day,room:'ÖĞRENİM Salonu',time:data.time}
  const item=await manager.post('/api/learn/activity').send(activity).expect(200)
  await manager.post(path).send({...data,room:'öğrenim  salonu'}).expect(409)
  await manager.post('/api/learn/activity/'+item.body.id+'/delete').send({}).expect(200)
})

test('08 ve 09 · Süresi dolmuş QR reddedilir, eş zamanlı iki yoklama tek kayıt oluşturur',async()=>{
  const participant=await as(1), other=await as(1,'kis'), teacher=await as(5), guest=await as(0)
  const id=lesson(),route=path+'/'+id
  await participant.post(route+'/qr').send({open:true}).expect(403)
  await participant.get(route+'/staff').expect(403)
  await guest.get(route).expect(401)
  const first=(await teacher.post(route+'/qr').send({open:true}).expect(200)).body.qr
  const screen=(await teacher.get(route+'/staff').expect(200)).body
  assert.match(screen.qr.image,/^data:image\/png;base64,/)
  assert.equal(screen.qr.code,first.code)
  assert.equal(JSON.stringify((await participant.get('/api/learn')).body).includes(first.code),false)
  const expired=Date.now()-1
  run('UPDATE lesson_qr SET expires_at=? WHERE lesson_id=?',expired,id)
  await participant.post(route+'/check-in').send({code:first.code}).expect(410)
  const {body:{qr}}=await teacher.post(route+'/qr').send({open:true}).expect(200)
  await other.post(route+'/check-in').send({code:qr.code}).expect(404)
  const requests=await Promise.all([0,1].map(()=>participant.post(route+'/check-in').send({code:qr.code})))
  assert.deepEqual(requests.map(r=>r.status).sort(),[200,409])
  assert.equal(all('SELECT * FROM attendance WHERE lesson_id=? AND user_id=1',id).length,1)
  await teacher.post(route+'/qr').send({open:false}).expect(200)
  await participant.post(route+'/check-in').send({code:qr.code}).expect(410)
})

test('Geç katılım, mazeret, eşik, kesinleştirme ve gerekçeli düzeltme geçmişi',async()=>{
  const organizer=await as(8),assistant=await as(6),participant=await as(4)
  const id=lesson(),route=path+'/'+id,settings={threshold:80,lateCredit:60,qrSeconds:60}
  await assistant.post('/api/learn/settings').send(settings).expect(403)
  await organizer.post('/api/learn/settings').send(settings).expect(200)
  const marked={id:4,status:'late',previous:null,reason:'Oturuma geç geldi'}
  await assistant.post(route+'/attendance').send(marked).expect(200)
  await assistant.post(route+'/attendance').send(marked).expect(409)
  await participant.post(route+'/finalize').send({}).expect(403)
  await assistant.post(route+'/finalize').send({}).expect(200)
  await assistant.post(route+'/qr').send({open:true}).expect(409)
  assert.equal(attendanceSummary('2027',4).rate,60)
  assert.equal(attendanceSummaries('2027').get(4)?.atRisk,true)
  const warnings=()=>all(`SELECT user_id FROM notifications WHERE event_id='2027' AND subject='Devam uyarısı'
      AND body LIKE 'Devam koşulları güncellendi.%'`).map(r=>r.user_id)
  await organizer.post('/api/learn/settings').send({...settings,threshold:60}).expect(200)
  assert.equal(attendanceSummaries('2027').get(4)?.atRisk,false)
  await organizer.post('/api/learn/settings').send(settings).expect(200)
  await organizer.post('/api/learn/settings').send({...settings,qrSeconds:90}).expect(200)
  assert.deepEqual(warnings(),[4])
  const correction={id:4,status:'excused',previous:'late',reason:'Geçerli mazeret sunuldu'}
  await assistant.post(route+'/attendance').send(correction).expect(200)
  assert.equal(attendanceSummary('2027',4).excused,1)
  assert.equal(attendanceSummary('2027',4).eligible,false)
  const {body:{history}}=await assistant.get(route+'/staff').expect(200)
  assert.equal(history[0].reason,correction.reason)
  assert.equal(history[0].previous,'late')
  assert.equal(attendanceSummary('2026',1).eligible,true)
  assert.equal(attendanceSummary('2026',4).eligible,false)
})

test('Sunum, video, kaynak kodu ve bağlantı türleri gerçek içerik ve erişim kurallarıyla eşleşir',async()=>{
  const teacher=await as(5),student=await as(2)
  const route=path+'/'+lesson(),upload='/api/files?kind=material'
  const pdf=(await teacher.post(upload).attach('file',await samplePdf(),'slayt.pdf').expect(201)).body.id
  const clip=(await teacher.post(upload).attach('file','tests/fixtures/clip.mp4').expect(201)).body.id
  const slides={title:'Kamera sunumu',kind:'slides',fileId:pdf}
  await teacher.post(route+'/material').send({...slides,kind:'video'}).expect(422)
  await teacher.post(route+'/material').send({...slides,kind:'source'}).expect(422)
  await teacher.post(route+'/material').send({...slides,fileId:clip}).expect(422)
  await teacher.post(route+'/material').send(slides).expect(201)
  await teacher.post(route+'/material').send(slides).expect(409)
  await teacher.post(route+'/material').send({kind:'video',fileId:clip,title:'Kamera hareketi'}).expect(201)
  const source='  if (x < 0) {\n    x = 0\n  }\n'
  await teacher.post(route+'/material').send({kind:'source',title:'Kamera',body:source}).expect(201)
  const link={kind:'link',title:'Ek okuma',url:'https://example.test/okuma'}
  await teacher.post(route+'/material').send({...link,url:'http://example.test/okuma'}).expect(422)
  await teacher.post(route+'/material').send(link).expect(201)
  const {body}=await student.get(route).expect(200)
  assert.deepEqual(body.materials.slice(0,4).map((m:{kind:string})=>m.kind),['link','source','video','slides'])
  assert.equal(body.materials[1].body,source)
  assert.equal(body.materials[2].mime,'video/mp4')
  assert.equal(body.materials[3].mime,'application/pdf')
  await student.get('/api/files/'+pdf).expect(200)
  await student.get('/api/files/'+clip).set('Range','bytes=0-63').expect(206)
  await (await as(7)).get('/api/files/'+pdf).expect(404)
})

test('Materyal, katılımcı sorusu, tek eğitmen yanıtı ve kişiye özel değerlendirme',async()=>{
  const participant=await as(1),other=await as(2),assistant=await as(6),outsider=await as(7)
  const route=path+'/'+lesson()
  const material={title:'Gölge çizimi',body:'Katmanları kullan.'}
  await outsider.get(route).expect(403)
  await participant.post(route+'/material').send(material).expect(403)
  await assistant.post(route+'/material').send(material).expect(201)
  const {body:{id}}=await participant.post(route+'/question').send({body:'Kaynak kod var mı?'}).expect(201)
  const answer={id,body:'Ders notlarını inceleyebilirsin.'}
  await assistant.post(route+'/answer').send(answer).expect(200)
  await assistant.post(route+'/answer').send(answer).expect(409)
  await participant.post(route+'/feedback').send({rating:4,body:'Faydalı'}).expect(200)
  const {body}=await other.get(route).expect(200)
  assert.equal(body.feedback.length,0)
  assert.equal(body.questions[0].answer,answer.body)
  assert.equal(body.materials[0].title,material.title)
  assert.equal((await assistant.get(route+'/staff')).body.feedback[0].rating,4)
})

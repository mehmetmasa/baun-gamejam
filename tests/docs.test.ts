import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { as } from './helper.ts'
import { all, one, run } from '../server/base.ts'
import { tickCertificates } from '../server/docs.ts'
import { juryPolicy } from '../server/games.ts'

test('Belge geçmişi ve kişisel PDF yalnız sahibine açılır. Doğrulama herkese açıktır.',async()=>{
  const visitor=await as(0)
  const owner=await as(1,'kis')
  const peer=await as(2)
  const code='ADA-26-014'
  const {body}=await visitor.get('/api/docs/verify/'+code).expect(200)
  assert.equal(body.valid,true)
  assert.equal(body.doc.name,'Deniz Kaya')
  assert.equal(body.doc.year,'2026')
  assert.equal('user_id' in body.doc,false)
  assert.equal('email' in body.doc,false)
  await visitor.get('/api/docs/verify/BILINMIYOR').expect(200,{valid:false})
  await visitor.get('/api/docs/mine').expect(401)
  const list=await owner.get('/api/docs/mine').expect(200)
  assert.ok(list.body.some((doc:{code:string})=>doc.code===code))
  const url='/api/docs/pdf/'+code
  await visitor.get(url).expect(401)
  await peer.get(url).expect(404)
  const file=await owner.get(url).expect(200).expect('Content-Type',/application\/pdf/)
  assert.match(file.headers['content-disposition'],/ADA-26-014\.pdf/)
  const pdf=await PDFDocument.load(file.body)
  assert.equal(pdf.getPageCount(),1)
  assert.ok(pdf.getPage(0).getWidth()>pdf.getPage(0).getHeight())
  const kinds=all("SELECT DISTINCT role FROM certificates WHERE event_id='2026' ORDER BY role").map(x=>x.role)
  assert.deepEqual(kinds,['egitmen','juri','katilimci','odul','yardimci'])
})

function leaveLastWorkshopOpen() {
  run(`UPDATE lessons SET finalized=0 WHERE id=(
    SELECT id FROM lessons WHERE event_id='kis' ORDER BY day DESC,time DESC LIMIT 1
  )`)
}

test('Eğitmen ve yardımcı eşikleri ayrı kaydedilir ve yeni etkinliğe kopyalanır.',async()=>{
  leaveLastWorkshopOpen()
  const admin=await as(9,'kis')
  const settings=(await admin.get('/api/docs/manage').expect(200)).body.preferences
  for(const patch of [{instructorMinimum:0},{assistantMinimum:101},{juryMinimum:1.9}]){
    await admin.post('/api/docs/settings').send({...settings,...patch}).expect(422)
  }
  const revised={...settings,automatic:false,instructorMinimum:80,assistantMinimum:81,juryMinimum:70}
  await admin.post('/api/docs/settings').send(revised).expect(200)
  const {candidates}=(await admin.get('/api/docs/manage').expect(200)).body
  assert.equal(candidates.find((c:{role:string})=>c.role==='egitmen').eligible,true)
  assert.equal(candidates.find((c:{role:string})=>c.role==='yardimci').eligible,false)
  const draft=(await admin.post('/api/events').send({source:'kis',name:'Yaz kampı',place:'Çağış Kampüsü',
    start:'2098-06-08',end:'2098-06-15',deadline:'2098-05-21'}).expect(201)).body
  const copy=await as(9,draft.id)
  const copied=(await copy.get('/api/docs/manage').expect(200)).body
  assert.deepEqual(copied.preferences,revised)
  assert.equal(copied.documents.length,0)
  await admin.post('/api/docs/settings').send(settings).expect(200)
})

test('Belge koşulları ve şablonlar etkinliğe özeldir. Otomatik düzenleme tekilleştirilir.', async()=>{
  leaveLastWorkshopOpen()
  const admin=await as(8,'kis')
  const other=await as(8)
  const attendee=await as(1,'kis')
  await attendee.get('/api/docs/manage').expect(403)
  await attendee.post('/api/docs/issue').send({}).expect(403)
  await other.post('/api/docs/issue').send({}).expect(409)
  const {body}=await admin.get('/api/docs/manage').expect(200)
  assert.equal(body.candidates.some((c:{eligible:boolean})=>c.eligible),false)
  const settings=body.preferences
  const original=settings.templates.katilimci
  const revised='Bu özel eğitim programını başarıyla tamamlamıştır.'
  settings.templates.katilimci=revised
  settings.minimum=80
  settings.automatic=false
  await admin.post('/api/docs/settings').send({...settings,minimum:101}).expect(422)
  await admin.post('/api/docs/settings').send(settings).expect(200)
  run("UPDATE lessons SET finalized=1 WHERE event_id='kis'")
  tickCertificates()
  assert.equal(one("SELECT count(*) n FROM certificates WHERE event_id='kis'")!.n,0)
  const snapshot=(await other.get('/api/docs/manage').expect(200)).body
  assert.equal(snapshot.preferences.templates.katilimci,original)
  await admin.post('/api/docs/settings').send({...settings,automatic:true}).expect(200)
  tickCertificates()
  const records=all("SELECT * FROM certificates WHERE event_id='kis'")
  assert.ok(records.some(d=>d.user_id===1 && d.body===revised && /^ADA-\d{4}-[0-9A-F]{20}$/.test(d.code)))
  assert.equal(records.some(d=>d.user_id===4),false)
  assert.ok(records.some(d=>d.role==='egitmen'))
  assert.ok(records.some(d=>d.role==='yardimci'))
  assert.equal(records.some(d=>d.role==='juri'),false)
  settings.templates.katilimci=original
  await admin.post('/api/docs/settings').send({...settings,automatic:true}).expect(200)
  tickCertificates()
  await admin.post('/api/docs/issue').send({}).expect(200,{count:0})
  assert.deepEqual(all("SELECT * FROM certificates WHERE event_id='kis'"),records)
  const code=records.find(d=>d.user_id===1).code
  const payload={code,reason:'Katılımcı talebi üzerine iptal'}
  await attendee.post('/api/docs/revoke').send(payload).expect(403)
  await other.post('/api/docs/revoke').send(payload).expect(404)
  await admin.post('/api/docs/revoke').send(payload).expect(200)
  tickCertificates()
  await attendee.get('/api/docs/verify/'+code).expect(200,{valid:false,revoked:true})
  await attendee.get('/api/docs/pdf/'+code).expect(404)
  assert.equal(one("SELECT count(*) n FROM certificates WHERE event_id='kis' AND user_id=1")!.n,1)
  assert.equal(one("SELECT count(*) n FROM audit_log WHERE event_id='kis' AND action='certificates.revoke'")!.n,1)
})

test('Jüri belgesi yalnız izinli oyunların oranını ve ilan saatini dikkate alır',async()=>{
  const admin=await as(9,'kis'), org=await as(8,'kis'), member=await as(1,'kis')
  const payload={title:'Ada yolu',genre:'Bulmaca',engine:'Canvas',technologies:'JavaScript',
    description:'Tekneyi kıyıya ulaştır.',controls:'Yön tuşlarıyla ilerle.',cover:'fener',
    url:'https://example.test/ada',source:'https://example.test/source',baseVersion:0,
    members:[1,2,3].map(id=>({id,duty:id===3?'Tasarım':'Programlama'}))}
  const {body:{id}}=await member.post('/api/submissions').send(payload).expect(201)
  await member.post('/api/submissions/'+id+'/final').send({}).expect(200)
  await admin.post('/api/auth/users').send({id:4,active:true,roles:['katilimci','juri']}).expect(200)
  const policy=juryPolicy('kis')
  for(const uid of [4,7]){
    const judge=await as(uid,'kis')
    await judge.post('/api/jury/review').send({submission:id,criteria:policy.criteria,
      ratings:[10,8,7,9],note:'Dengeli oynanış.',final:true}).expect(200)
  }
  const issued=()=>all("SELECT user_id FROM certificates WHERE event_id='kis' AND role='juri' ORDER BY user_id").map(row=>row.user_id)
  tickCertificates()
  assert.deepEqual(issued(),[])
  run("INSERT OR REPLACE INTO game_policies(event_id,config) VALUES('kis',?)",JSON.stringify({...policy,resultsAt:Date.now()-1}))
  tickCertificates()
  assert.deepEqual(issued(),[4])
  const prefs=(await org.get('/api/docs/manage').expect(200)).body.preferences
  await org.post('/api/docs/settings').send({...prefs,juryMinimum:50}).expect(200)
  tickCertificates()
  assert.deepEqual(issued(),[4,7])
})

test('Kabul 22 · İptal edilen arşiv belgesi geçersizdir ve doğrulama kişisel veri döndürmez',async()=>{
  const admin=await as(8,'2026')
  const visitor=await as(0)
  const owner=await as(1)
  const code='ADA-26-014'
  const payload={code,reason:'Belge bilgisi düzeltme'}
  await admin.post('/api/docs/revoke').send(payload).expect(200)
  await admin.post('/api/docs/revoke').send(payload).expect(404)
  await visitor.get('/api/docs/verify/'+code).expect(200,{valid:false,revoked:true})
  await owner.get('/api/docs/pdf/'+code).expect(404)
  const {body}=await owner.get('/api/docs/mine').expect(200)
  assert.equal(body.find((d:{code:string})=>d.code===code).revoked,true)
})

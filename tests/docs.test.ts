import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { as } from './helper.ts'
import { all, one, run } from '../server/base.ts'
import { tickCertificates } from '../server/docs.ts'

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

test('Belge koşulları ve şablonlar etkinliğe özeldir. Otomatik düzenleme tekilleştirilir.', async()=>{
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

import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { app } from '../server/app.ts'
import { run } from '../server/base.ts'
import { as } from './helper.ts'

type Agent = Awaited<ReturnType<typeof as>>
type Row = {
  userId: number
  lessonId: number
  version: number
  status: 'pending' | 'approved' | 'paid'
  rate: number
  minutes: number | null
  planned: number
  amount: number
  note: string | null
  paidOn: string | null
}

// Keep payroll timing independent of both the demo calendar and the machine clock.
const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
let roomIndex = 0
function lesson(offset = -3) {
  const { lastInsertRowid: id } = run(`INSERT INTO lessons
    (event_id,title,description,room,day,time,minutes)
    VALUES('2027','Oyun fiziği','Çarpışmalar',?,?,'10:00',60)`, 'Test-' + ++roomIndex, day(offset))
  run(`INSERT INTO lesson_staff (lesson_id,user_id,role)
    VALUES(?,5,'egitmen'),(?,6,'yardimci')`, id, id)
  return id
}

async function ledger(agent: Agent): Promise<Row[]> {
  const { body } = await agent.get('/api/pay').expect(200)
  return body.rows
}
async function row(agent: Agent, lessonId: number, userId = 5) {
  const record = (await ledger(agent)).find(r => r.lessonId === lessonId && r.userId === userId)
  assert.ok(record, 'Atanmış eğitmenin oturumu hakediş çizelgesinde yer almalı')
  return record
}
const ref = ({ userId, lessonId, version }: Row) => ({ userId, lessonId, version })

test('Hakedişler yalnız ilgili etkinlik ve kişi kapsamında okunabilir', async () => {
  const id = lesson()
  await request(app).get('/api/pay').set('X-Event', '2027').expect(401)
  await (await as(1)).get('/api/pay').expect(403)
  const teacher = await as(5)
  const assistant = await as(6)
  assert.ok((await ledger(teacher)).every(r => r.userId === 5))
  assert.ok((await ledger(assistant)).every(r => r.userId === 6))
  const own = await row(teacher, id)
  const other = await row(assistant, id, 6)
  await teacher.get('/api/pay?userId=6').expect(403)
  await teacher.get('/api/pay.csv').expect(403)
  await teacher.get('/api/pay/history').query({ userId: 6, lessonId: id }).expect(403)
  await teacher.post('/api/pay/actual').send({ ...ref(other), minutes: 45 }).expect(403)
  await teacher.post('/api/pay/rate').send({ userId: 5, rate: 100 }).expect(403)
  await teacher.post('/api/pay/approve').send(ref(own)).expect(403)
  assert.deepEqual(await row(assistant, id, 6), other)
  const winter = await as(8, 'kis')
  assert.ok(!(await ledger(winter)).some(r => r.lessonId === id))
  const denied = await winter.post('/api/pay/actual').send({ ...ref(own), minutes: 45 })
  assert.ok([403, 404].includes(denied.status))
  assert.deepEqual(await row(teacher, id), own)
})

test('Onaylı tarife korunur, süre gerekçeyle düzeltilir ve ödenen kayıt kilitlenir', async () => {
  const id = lesson()
  const manager = await as(8)
  const teacher = await as(5)
  const initial = await row(teacher, id)
  const assistant = await row(manager, id, 6)
  assert.equal(initial.planned, 60)
  assert.equal(initial.amount, 0)
  await teacher.post('/api/pay/actual').send({ ...ref(initial), minutes: 37 }).expect(200)
  const pending = await row(manager, id)
  assert.equal(pending.minutes, 37)
  assert.equal(pending.status, 'pending')
  await manager.post('/api/pay/approve').send(ref(pending)).expect(200)
  const approved = await row(manager, id)
  assert.equal(approved.status, 'approved')
  assert.equal(approved.amount, Math.round(approved.rate * 37 / 60))
  await manager.post('/api/pay/rate').send({ userId: 5, rate: 100003 }).expect(200)
  const locked = await row(manager, id)
  assert.equal(locked.rate, approved.rate)
  assert.equal(locked.amount, approved.amount)
  assert.equal((await row(manager, lesson())).rate, 100003)
  assert.equal((await row(manager, id, 6)).rate, assistant.rate)
  const missingReason = await manager.post('/api/pay/correct').send({ ...ref(locked), minutes: 46, reason: ' ' })
  assert.ok([400, 422].includes(missingReason.status))
  await manager.post('/api/pay/actual').send({ ...ref(locked), minutes: 46 }).expect(409)
  const reason = 'Eksik kaydedilen dokuz dakika eklendi.'
  await manager.post('/api/pay/correct').send({ ...ref(locked), minutes: 46, reason }).expect(200)
  const corrected = await row(teacher, id)
  assert.equal(corrected.rate, approved.rate)
  assert.equal(corrected.amount, Math.round(approved.rate * 46 / 60))
  const { body } = await manager.get('/api/pay/history').query({ userId: 5, lessonId: id }).expect(200)
  const entry = body.history.find((item: { action: string }) => item.action === 'correct')
  assert.equal(entry?.reason, reason)
  assert.equal(entry.beforeMinutes, 37)
  assert.equal(entry.afterMinutes, 46)
  const payment = { ...ref(corrected), paidOn: day(-1), note: 'Banka havalesi' }
  await manager.post('/api/pay/paid').send(payment).expect(200)
  const paid = await row(teacher, id)
  assert.equal(paid.status, 'paid')
  assert.equal(paid.paidOn, payment.paidOn)
  assert.equal(paid.note, payment.note)
  const csv = await manager.get('/api/pay.csv').expect(200).expect('Content-Type', /text\/csv/)
  assert.match(csv.text, /Banka havalesi/)
  assert.match(csv.text, /Toplam ödenen/)
  await manager.post('/api/pay/correct').send({ ...ref(paid), minutes: 42, reason }).expect(409)
  assert.deepEqual(await row(teacher, id), paid)
})

test('Derse özel ücret kuruşa yuvarlanır ve eş zamanlı iki onaydan yalnız biri gerçekleşir', async () => {
  const manager = await as(8)
  const id = lesson()
  const initial = await row(manager, id, 6)
  const actual = { ...ref(initial), minutes: 37, rate: 98761 }
  await manager.post('/api/pay/actual').send(actual).expect(200)
  await manager.post('/api/pay/actual').send({ ...actual, minutes: 60 }).expect(409)
  const pending = await row(manager, id, 6)
  const results = await Promise.all([manager, await as(14)].map(agent =>
    agent.post('/api/pay/approve').send(ref(pending))))
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409])
  const approved = await row(manager, id, 6)
  assert.equal(approved.amount, 60903)
  assert.equal(approved.rate, actual.rate)
  assert.equal(approved.minutes, actual.minutes)
  assert.equal((await row(manager, lesson(), 6)).rate, initial.rate)
})

test('Henüz yapılmamış oturuma gerçekleşen süre girilemez', async () => {
  const manager = await as(8)
  const id = lesson(2)
  const initial = await row(manager, id)
  await manager.post('/api/pay/actual').send({ ...ref(initial), minutes: 30 }).expect(409)
  assert.deepEqual(await row(manager, id), initial)
})

test('Tarife değişince eski tutarı gösteren bekleyen onay reddedilir', async () => {
  const manager = await as(8)
  const id = lesson()
  const initial = await row(manager, id)
  await manager.post('/api/pay/actual').send({ ...ref(initial), minutes: 45 }).expect(200)
  const pending = await row(manager, id)
  const rate = pending.rate + 100
  await manager.post('/api/pay/rate').send({ userId: 5, rate }).expect(200)
  await manager.post('/api/pay/approve').send(ref(pending)).expect(409)
  const current = await row(manager, id)
  assert.equal(current.rate, rate)
  assert.equal(current.status, 'pending')
  assert.equal(current.minutes, 45)
})

test('Derse özel tarife yalnız o görevde geçerlidir ve sıfırlanabilir', async () => {
  const admin = await as(8)
  const teacher = await as(5)
  const id = lesson(1)
  const before = await row(admin, id)
  const specialRate = 78901
  await teacher.post('/api/pay/override').send({...ref(before),rate:specialRate}).expect(403)
  await admin.post('/api/pay/override').send({...ref(before),rate:specialRate}).expect(200)
  const changed = await row(teacher, id)
  assert.equal(changed.rate, specialRate)
  assert.equal(changed.minutes, null)
  assert.equal((await row(admin, lesson(1))).rate,before.rate)
  const reset = await admin.post('/api/pay/override').send({...ref(changed),rate:null}).expect(200)
  const restored = await row(admin,id)
  assert.equal(restored.rate,before.rate)
  assert.equal(restored.version,reset.body.version)
  const {body} = await admin.get('/api/pay/history').query({userId:5,lessonId:id}).expect(200)
  assert.equal(body.history.filter((item:{action:string})=>item.action==='override').length,2)
})

test('Arşivdeki eğitmen tarifesi değiştirilemez', async () => {
  const admin = await as(8,'2026')
  const before = await ledger(admin)
  assert.ok(before.length)
  await admin.post('/api/pay/rate').send({userId:5, rate:1}).expect(409)
  assert.deepEqual(await ledger(admin), before)
})

test('Ödeme raporu seçilen kişi ve durumla sınırlı, bekleyen derslerde tutar boş', async () => {
  const admin=await as(8)
  const id=lesson(2)
  const later=await row(admin,id)
  const report=await admin.get('/api/pay.csv?userId=5&status=pending').expect(200)
  assert.match(report.text, /"";"Planlandı"/)
  assert.doesNotMatch(report.text,/Yardımcı eğitmen/)
  assert.match(report.text,/Ödenecek \(TL\)/)
  assert.match(report.text,/"Toplam onaylanan";"";"";"";"";"0";"";"0,00"/)
  const lessonRows=(await admin.get('/api/learn/manage').expect(200)).body.lessons
  assert.equal(lessonRows.find((r:{id:number})=>r.id===id).editLock,null)
  await admin.post('/api/pay/override').send({...ref(later),rate:8300}).expect(200)
  const locked=(await admin.get('/api/learn/manage').expect(200)).body.lessons.find((r:{id:number})=>r.id===id)
  assert.equal(locked.editLock,'pay')
  assert.doesNotMatch((await (await as(0)).get('/api/learn')).text,/editLock/)
  await admin.get('/api/pay.csv?status=farkli').expect(422)
})

test('Atamadaki eğitim rolü kaldırılınca diğer eğitim rolüyle eski derse süre girilemez',async t=>{
  const id=lesson()
  const teacher=await as(5)
  const before=await row(teacher,id)
  run("INSERT INTO roles(event_id,user_id,role) VALUES('2027',5,'yardimci')")
  run("DELETE FROM roles WHERE event_id='2027' AND user_id=5 AND role='egitmen'")
  t.after(()=>{
    run("DELETE FROM roles WHERE event_id='2027' AND user_id=5 AND role='yardimci'")
    run("INSERT INTO roles(event_id,user_id,role) VALUES('2027',5,'egitmen')")
  })
  await teacher.post('/api/pay/actual').send({...ref(before),minutes:60}).expect(403)
  assert.equal((await row(teacher,id)).minutes,null)
})

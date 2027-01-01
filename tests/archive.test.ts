import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { app } from '../server/app.ts'
import { all, one, run } from '../server/base.ts'
import { as } from './helper.ts'

const archive = '/api/events/2026/public'

test('Arşiv bağlantısı seçili kamptan bağımsızdır ve yalnızca genel bilgileri içerir', async () => {
  const { body, text } = await request(app).get(archive).set('X-Event', 'kis').expect(200)
  assert.equal(body.event.id, '2026')
  assert.equal(body.event.state, 'archived')
  assert.equal(body.config.color, JSON.parse(one("SELECT config FROM events WHERE id='2026'")!.config).color)
  assert.equal(body.participantCount, one(`SELECT count(*) AS n FROM roles
    WHERE event_id='2026' AND role='katilimci'`)!.n)
  assert.equal(body.program.length, one("SELECT count(*) AS n FROM lessons WHERE event_id='2026'")!.n)
  assert.ok(body.games.length > 0)
  assert.ok(body.staff.length > 0)
  assert.ok(body.staff.every((person: {role:string}) => ['egitmen','yardimci','juri','organizator'].includes(person.role)))
  for (const { email, name } of all<{email:string, name:string}>('SELECT email, name FROM users')) {
    assert.ok(!text.includes(email))
    assert.ok(!text.includes(name))
  }
  assert.doesNotMatch(text, /"(?:password|phone|student_no|transcript|user_id|email|rate|amount|note|repo)":/)
  const { body: view } = await (await as(9)).get(archive).expect(200)
  assert.deepEqual(view, body)
})

test('Profil adı değiştiğinde geçmiş kampın ekip künyesi korunur', async t => {
  const { body: before } = await request(app).get(archive).expect(200)
  const { name } = one("SELECT name FROM users WHERE id=8")!
  t.after(() => { run("UPDATE users SET name=? WHERE id=8", name) })
  run("UPDATE users SET name='Zeki Şen' WHERE id=8")
  const { body: after } = await request(app).get(archive).expect(200)
  assert.deepEqual(after.staff, before.staff)
  const { body: current } = await request(app).get('/api/events/2027/staff').expect(200)
  assert.ok(current.staff.some((person: {name:string}) => person.name === 'Z. Ş.'))
})

test('Etkinliğe özel ve onay bekleyen görseller ön izleme ile sayaçta görünmez', async () => {
  // Kış kampındaki üç örnek kareden yalnızca ilki onaylı ve herkese açık.
  const { body } = await (await as(8, 'kis')).get('/api/events/kis/public').expect(200)
  assert.equal(body.mediaCount, 1)
  assert.deepEqual(body.media.map((post: {id:string}) => post.id), ['kis-0'])
})

test('Genel etkinlik sayfası açıklanma zamanı gelmemiş yarışma temasını sızdırmaz', async t => {
  const { config } = one("SELECT config FROM events WHERE id='2027'")!
  const { theme } = one("SELECT theme FROM jam_settings WHERE event_id='2027'")!
  const privateTheme = 'Açıklanmamış tema 32740'
  t.after(() => {
    run("UPDATE events SET config=? WHERE id='2027'", config)
    run("UPDATE jam_settings SET theme=? WHERE event_id='2027'", theme)
  })
  run("UPDATE events SET config=json_set(config,'$.jamStart',?) WHERE id='2027'", Date.now() + 86400000)
  run("UPDATE jam_settings SET theme=? WHERE event_id='2027'", privateTheme)
  const { body, text } = await request(app).get('/api/events/2027/public').expect(200)
  assert.equal(body.theme, null)
  assert.ok(!text.includes(privateTheme))
})

test('Genel uç noktada taslak kamp ile olmayan kamp ayırt edilemez', async t => {
  run(`INSERT INTO events(id,name,start,end,deadline,place,state,phase,config)
       SELECT 'taslak-test',name,start,end,deadline,place,'draft',phase,config FROM events WHERE id='2027'`)
  t.after(() => { run("DELETE FROM events WHERE id='taslak-test'") })
  const missing = await request(app).get('/api/events/taslak-yok/public').expect(404)
  const draft = await request(app).get('/api/events/taslak-test/public').expect(404)
  assert.deepEqual(draft.body, missing.body)
  await (await as(9)).get('/api/events/taslak-test/public').expect(404)
  await request(app).get('/api/events/taslak-test/staff').expect(404)
})

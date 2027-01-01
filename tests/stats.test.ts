import { test } from 'node:test'
import assert from 'node:assert/strict'
import { as } from './helper.ts'
import { one, run } from '../server/base.ts'

test('Yalnızca yetkili organizatör ve sistem yöneticisi raporları görür', async () => {
  for (const id of [0,1,5,6,7,10]) {
    const agent = await as(id)
    await agent.get('/api/stats').expect(id ? 403 : 401)
  }
  const manager = await as(14)
  run("DELETE FROM roles WHERE event_id='kis' AND user_id=14 AND role='organizator'")
  try {
    await manager.get('/api/stats?event=kis').expect(403)
    const {body} = await manager.get('/api/stats').expect(200)
    assert.ok(body.comparison.some((r:{id:string}) => r.id==='2027'))
    assert.ok(!body.comparison.some((r:{id:string}) => r.id==='kis'))
    const admin = await as(9)
    const report = await admin.get('/api/stats').expect(200)
    assert.ok(report.body.comparison.some((r:{id:string}) => r.id==='kis'))
  } finally {
    run("INSERT OR IGNORE INTO roles(event_id,user_id,role) VALUES('kis',14,'organizator')")
  }
})

test('Dağılım, tekrar başvuru ve aday filtreleri aynı kayıtları sayar', async () => {
  const agent = await as(8)
  const {body,headers} = await agent.get('/api/stats').expect(200)
  assert.match(headers['cache-control'],/no-store/)
  const applications = body.admissions
  assert.ok(applications.total > 0)
  assert.ok(applications.returning > 0 && applications.returning <= applications.total)
  for (const key of ['track','year','department','faculty']) {
    const groups = applications.groups[key]
    assert.equal(groups.reduce((sum:number,row:{count:number}) => sum + row.count,0), applications.total)
    for (const row of groups) {
      const selection = await agent.get('/api/stats').query({[key]:row.label}).expect(200)
      assert.equal(selection.body.admissions.total,row.count)
      assert.equal(selection.body.admissions.counts.accepted,row.accepted)
      assert.deepEqual(selection.body.training,body.training)
      assert.deepEqual(selection.body.budget,body.budget)
    }
  }
  const value = one<{faculty:string,department:string,year:number,track:string}>(
    "SELECT faculty,department,year,track FROM applications WHERE event_id='2027' LIMIT 1")!
  const filter = await agent.get('/api/stats').query(value).expect(200)
  assert.equal(filter.body.admissions.total,one(`SELECT COUNT(*) AS n FROM applications
    WHERE event_id='2027' AND faculty=? AND department=? AND year=? AND track=?`,
    value.faculty,value.department,value.year,value.track)?.n)
  const none = await agent.get('/api/stats').query({faculty:"Kampın Olmayan Fakültesi"}).expect(200)
  assert.equal(none.body.admissions.total,0)
  assert.equal(none.body.admissions.returning,0)
  for (const query of [{track:'other'},{year:'-1'},{faculty:['a','b']},{view:'özel'}]) {
    await agent.get('/api/stats').query(query).expect(422)
  }
})

test('Mali toplamlar, eğitim saatleri ve jüri ilerlemesi kaynak verilerden gelir', async () => {
  for (const id of ['2026','kis','2027']) {
    const agent = await as(8,id)
    const {body} = await agent.get('/api/stats').expect(200)
    assert.equal(body.pay.cost,body.budget.fees)
    assert.equal(body.budget.income-body.budget.expense,body.budget.balance)
    assert.equal(body.training.minutes,one('SELECT COALESCE(SUM(minutes),0) AS n FROM lessons WHERE event_id=?',id)?.n)
    assert.equal(body.competition.expected,body.competition.final*body.competition.judges)
    assert.ok(body.competition.reviewed<=body.competition.expected)
    const current = body.comparison.find((r:{id:string})=>r.id===id)
    assert.equal(current.applications,body.admissions.total)
    assert.equal(current.games,body.competition.final)
    assert.equal(current.teams,body.competition.teams.length)
    assert.equal(current.minutes,body.training.minutes)
    assert.doesNotMatch(JSON.stringify(body),/"(?:user_id|phone|email|student_no|transcript|note|ratings|password)":/)
    const summary = await agent.get('/api/stats?view=summary').expect(200)
    assert.equal(summary.body.budget,undefined)
    assert.deepEqual(summary.body.admissions.counts,body.admissions.counts)
    if (id==='2026') assert.ok(body.results.ranking.length)
  }
})

test('CSV ve Excel dışa aktarımı formül benzeri metinleri veri olarak korur', async () => {
  const helpers = '../pages/admin-export.js'
  const {asCsv,asWorkbook} = await import(helpers)
  const sample = [{title:'Kamp',headers:['Ad','Tutar'],rows:[[' =1+1',-12.5],['"Oyun" & <Jam>',8]]}]
  const csv = asCsv(sample)
  assert.ok(csv.startsWith('\uFEFF'))
  assert.match(csv,/"' =1\+1";-12,5/)
  assert.match(csv,/"""Oyun""/)
  const xml = asWorkbook(sample)
  assert.match(xml,/ss:Type="String"> =1\+1/)
  assert.match(xml,/&amp; &lt;Jam&gt;/)
  assert.match(xml,/ss:Type="Number">-12.5/)
})

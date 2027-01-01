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

test('Jüri ve takım raporları üye ile eski katkı sahibini birer kez muaf tutar', async () => {
  const org=await as(8,'kis'), admin=await as(9,'kis')
  const submission=one("SELECT id FROM submissions WHERE event_id='kis' AND final=1")!.id
  async function checkTotals(judges:number,expected:number,reviewed:number) {
    const {body:panel}=await org.get('/api/jury/manage').expect(200)
    assert.equal(panel.judges.length,judges)
    assert.equal(panel.expected,expected)
    assert.equal(panel.reviewed,reviewed)
    for (const view of ['summary','details']) {
      const {body:{competition:c}}=await org.get('/api/stats').query({view}).expect(200)
      assert.equal(c.judges,judges)
      assert.equal(c.expected,expected)
      assert.equal(c.reviewed,reviewed)
      assert.equal(c.final,1)
      for(const row of c.teams) {
        assert.equal(row.expected,row.game?expected:0)
        assert.equal(row.reviews,row.game?reviewed:0)
      }
    }
    return panel
  }
  await admin.post('/api/auth/users').send({id:4,active:true,roles:['katilimci','juri']}).expect(200)
  const member=await checkTotals(3,2,0)
  const own=member.judges.find((j:{id:number})=>j.id===4)
  assert.deepEqual(own.skipped,[submission])
  assert.deepEqual(own.pending,[])
  const judge=await as(7,'kis')
  const card={submission,criteria:member.policy.criteria,ratings:[10,8,7,9],note:'Dengeli oynanış'}
  await judge.post('/api/jury/review').send({...card,final:false}).expect(200)
  await checkTotals(3,2,0)
  await judge.post('/api/jury/review').send({...card,final:true}).expect(200)
  await checkTotals(3,2,1)
  await admin.post('/api/auth/users').send({id:4,active:true,roles:['egitmen']}).expect(200)
  assert.ok(!one("SELECT 1 FROM team_members WHERE event_id='kis' AND user_id=4"))
  await checkTotals(2,2,1)
  await org.post('/api/jury/assign').send({id:4,assign:true}).expect(200)
  const former=await checkTotals(3,2,1)
  assert.deepEqual(former.judges.find((j:{id:number})=>j.id===4).skipped,[submission])
  const prior=await as(4,'kis')
  assert.deepEqual((await prior.get('/api/jury').expect(200)).body.games,[])
  await prior.post('/api/jury/review').send({...card,final:true}).expect(403)
  await org.post('/api/jury/assign').send({id:4,assign:false}).expect(200)
  await org.post('/api/jury/assign').send({id:5,assign:true}).expect(200)
  await checkTotals(3,3,1)
  await org.post('/api/jury/assign').send({id:5,assign:false}).expect(200)
  await (await as(13,'kis')).post('/api/jury/review').send({...card,final:true}).expect(200)
  await checkTotals(2,2,2)
})

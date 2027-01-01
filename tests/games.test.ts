import test from 'node:test'
import assert from 'node:assert/strict'
import {as} from './helper.ts'
import {one,run} from '../server/base.ts'
import {juryPolicy,publicResults,score} from '../server/games.ts'

const kis = (id:number)=>as(id,'kis')
const current = ()=>one("SELECT id FROM submissions WHERE event_id='kis' AND published=1")!.id
const draft = ()=>({submission:current(),criteria:juryPolicy('kis').criteria,
  ratings:[10,8,7,null],note:'Kontroller akıcı.',final:false})

test('Puan aralığı ağırlığa göre normalize edilir, eksik puan sadece taslakta kalır',()=>{
  const criteria=[{name:'Akış',min:5,max:15,weight:25},{name:'Fikir',min:0,max:20,weight:75}]
  assert.equal(score(criteria,[15,10],true),62.5)
  assert.equal(score(criteria,[5,20],true),75)
  assert.equal(score(criteria,[15,null],false),25)
  assert.throws(()=>score(criteria,[15,null],true))
  assert.throws(()=>score(criteria,[4,20],true))
})

test('15 • Ağırlık, tarih ve eşitlik kuralı sunucuda doğrulanır',async()=>{
  const org=await kis(8), outsider=await kis(1)
  const p=juryPolicy('kis')
  await outsider.post('/api/jury/manage').send(p).expect(403)
  await org.post('/api/jury/manage').send({...p,tie:99}).expect(400)
  await org.post('/api/jury/manage').send({...p,resultsAt:Date.now()-1}).expect(400)
  await org.post('/api/jury/manage').send({...p,criteria:p.criteria.slice(0,3)}).expect(400)
  await org.post('/api/jury/manage').send({...p,tie:1}).expect(200)
  assert.equal(juryPolicy('kis').tie,1)
  assert.equal(publicResults('kis'),null)
})

test('14 • Jüri kimliği oturumdan alınır, taslaklar bağımsızdır, onay kesinleşir',async()=>{
  const j1=await kis(7), j2=await kis(13), org=await kis(8)
  const input=draft()
  await j1.post('/api/jury/review').send(input).expect(200)
  await j2.post('/api/jury/review').send({...input,judge_id:7}).expect(422)
  await j2.post('/api/jury/review').send({...input,final:true}).expect(400)
  await j2.post('/api/jury/review').send({...input,ratings:[1,2,3,11]}).expect(400)
  assert.deepEqual((await j2.get('/api/jury').expect(200)).body.reviews,[])
  const p=juryPolicy('kis')
  p.criteria[0].name='Mekanikler'
  await org.post('/api/jury/manage').send(p).expect(409)
  const confirm={...input,ratings:[10,8,7,9],final:true}
  assert.equal((await j1.post('/api/jury/review').send(confirm).expect(200)).body.total,85)
  await j1.post('/api/jury/review').send(input).expect(409)
  await j2.post('/api/jury/review').send({...confirm,ratings:[10,10,10,10],note:'Özgün fikir.'}).expect(200)
  await org.post('/api/jury/assign').send({id:7,assign:false}).expect(409)
  const dashboard=(await org.get('/api/jury/manage').expect(200)).body
  assert.equal(dashboard.ranking[0].total,92.5)
  assert.equal(dashboard.judges.filter((j:{done:number[]})=>j.done.includes(input.submission)).length,2)
  assert.equal(JSON.stringify(dashboard).includes(input.note),false)
  const outside=(await (await kis(0)).get('/api/games').expect(200)).body
  assert.equal(outside.results,null)
  assert.deepEqual(outside.feedback,[])
  assert.equal((await j1.get('/api/jury').expect(200)).body.reviews[0].note,input.note)
})

test('Yetkisiz kişi, başka etkinliğin jüri üyesi ve oyun sahibi puan veremez',async()=>{
  const org=await kis(8), member=await kis(4), judge=await as(7,'2027')
  await member.get('/api/jury').expect(403)
  await judge.post('/api/jury/review').send(draft()).expect(404)
  await org.post('/api/jury/assign').send({id:4,assign:true}).expect(400)
  await org.post('/api/jury/assign').send({id:5,assign:true}).expect(200)
  await (await kis(5)).get('/api/jury').expect(200)
  await org.post('/api/jury/assign').send({id:5,assign:false}).expect(200)
  run("INSERT INTO roles(event_id,user_id,role) VALUES('kis',4,'juri')")
  assert.deepEqual((await member.get('/api/jury').expect(200)).body.games,[])
  await member.post('/api/jury/review').send(draft()).expect(403)
})

test('24 • Aynı hesabın eşzamanlı oyları tek kayıt oluşturur, ayrı hesaplar korunur',async()=>{
  const submission=current()
  const voters=await Promise.all([1,2,3].map(kis))
  const vote=(v:typeof voters[number])=>v.post('/api/games/vote').send({submission})
  await vote(await kis(0)).expect(401)
  await vote(await as(1)).expect(404)
  const responses=await Promise.all([...Array.from({length:8},()=>vote(voters[0])),vote(voters[1]),vote(voters[2])])
  assert.equal(responses.filter(r=>r.status===200).length,3)
  assert.equal(responses.filter(r=>r.status===409).length,7)
  assert.equal(one("SELECT count(*) n FROM game_votes WHERE event_id='kis'")!.n,3)
  assert.equal((await voters[0].get('/api/games').expect(200)).body.vote,submission)
})

test('Yayın saati geçince yalnızca yayımlanan oyunların sonuçları ve kendi takımıma ait notlar açılır',async()=>{
  const p={...juryPolicy('kis'),resultsAt:Date.now()-1}
  run("INSERT INTO game_policies VALUES('kis',?) ON CONFLICT(event_id) DO UPDATE SET config=excluded.config",JSON.stringify(p))
  const team=(await (await as(1,'2026')).get('/api/games').expect(200)).body
  assert.equal(team.results.ranking[0].total,91)
  assert.equal(team.results.ranking[0].votes,2)
  assert.equal(team.feedback.length,2)
  const other=(await (await as(4,'2026')).get('/api/games').expect(200)).body
  assert.notEqual(team.feedback[0].submission_id,other.feedback[0].submission_id)
  assert.deepEqual((await (await as(0,'2026')).get('/api/games').expect(200)).body.feedback,[])
  await (await kis(6)).post('/api/games/vote').send({submission:current()}).expect(409)
  await (await kis(7)).post('/api/jury/review').send(draft()).expect(409)
  const archive=publicResults('2026')!
  assert.equal(archive.ranking.length,3)
  assert.equal(archive.awards.length,3)
  assert.notEqual(archive.awards[0].submission_id,archive.awards[1].submission_id)
})

test('Eşitlikte seçili ölçüt ve sonra teslim saati belirleyicidir, özel teslim sıralamaya girmez',async()=>{
  run(`INSERT INTO events SELECT 'tie',name,start,end,deadline,place,state,phase,config FROM events WHERE id='2026'`)
  const policy={...juryPolicy('tie'),tie:1}
  run("INSERT INTO game_policies VALUES('tie',?)",JSON.stringify(policy))
  for (const [title,ratings,when,visible] of [
    ['A',[10,8,7,9],1,1], ['B',[8,10,7,9],3,1], ['C',[8,10,7,9],2,1], ['D',[10,10,10,10],4,0]
  ] as const) {
    const team=run("INSERT INTO teams(event_id,name) VALUES('tie',?)",title).lastInsertRowid
    const id=run(`INSERT INTO submissions(event_id,team_id,team,slug,version,title,description,genre,engine,
      technologies,cover,video,source,url,controls,created_by,created_at,final,published)
      SELECT 'tie',?,?,?,version,?,description,genre,engine,technologies,cover,video,source,url,controls,
      created_by,?,1,? FROM submissions WHERE event_id='2026' LIMIT 1`,team,title,title,title,when,visible).lastInsertRowid
    run(`INSERT INTO game_reviews VALUES('tie',?,7,?,'',?,1,5)`,id,JSON.stringify(ratings),score(policy.criteria,[...ratings],true))
  }
  const results=publicResults('tie')!
  assert.deepEqual(results.ranking.map(r=>r.title),['C','B','A'])
  assert.equal(results.awards[0].title,'C')
  assert.equal(results.awards.some(a=>a.name==='Halkın favorisi'),false)
  run("INSERT INTO roles(event_id,user_id,role) VALUES('tie',7,'juri')")
  const report=(await (await as(9,'tie')).get('/api/jury/manage').expect(200)).body
  assert.deepEqual(report.ranking,results.ranking)
  assert.deepEqual(report.awards,results.awards)
  assert.equal(report.expected,4)
  assert.equal(report.reviewed,4)
})

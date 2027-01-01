import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import request from 'supertest'
import { app } from '../server/app.ts'
import { one, run } from '../server/base.ts'
import {copyJamRules} from '../server/teams.ts'
import {juryPolicy} from '../server/games.ts'
import { as } from './helper.ts'

type Agent = Awaited<ReturnType<typeof as>>
type Person = { id: number, card: unknown }
const day = 86_400_000
const groups = [[1, 2, 3], [4, 11, 12]]
const reason = 'Atölye sonrası dengeli dağılım'
const card = { concepts: ['İskele', 'Sis'], colors: ['#226688', '#554433'], sentences: ['Gözden kaybolan bir ada.'] }

// Each scenario starts with the same six accepted students but no prior teams,
// submissions, input cards or history. Keep times relative to the test clock.
async function camp(id: string) {
  const now = Date.now()
  const date = (offset: number) => new Date(now + offset * day + 3_600_000 * 3).toISOString().slice(0, 10)
  const start = now + day
  run(`INSERT INTO events(id,name,start,end,deadline,place,state,phase,config)
       SELECT ?,name,?,?,?,place,'published','camp',
              json_set(config,'$.jamStart',?,'$.jamEnd',?) FROM events WHERE id='2027'`,
       id, date(-1), date(4), date(-7), start, start + 2 * day)
  run(`INSERT INTO roles(event_id,user_id,role)
       SELECT ?,user_id,role FROM roles WHERE event_id='2027'`, id)
  const fields = 'user_id,name,student_no,phone,faculty,department,year,gpa,track,verified,submitted_at,status'
  run(`INSERT INTO applications(event_id,${fields})
       SELECT ?,${fields} FROM applications WHERE event_id='2027' AND status='accepted'`, id)
  const manager = await as(8, id)
  const settings = { theme: 'Kayıp Pusula ' + id, teamCount: 2, programmers: 2, designers: 1,
    concepts: 2, colors: 2, sentences: 1, ideaDeadline: start - 60_000 }
  await manager.post('/api/teams/settings').send(settings).expect(200)
  return { manager, settings }
}

async function board(agent: Agent) {
  return (await agent.get('/api/teams').expect(200)).body
}
async function people(agent: Agent): Promise<Person[]> {
  return (await agent.get('/api/jam').expect(200)).body.people
}
async function invalid(action: PromiseLike<{status: number}>) {
  const { status } = await action
  assert.ok([400, 422].includes(status), 'Geçersiz girdi reddedilmeli, HTTP ' + status)
}

test('Tasarımcı eksikse ön izleme ve doğrudan oluşturma isteği takım oluşturmaz', async () => {
  const id = 'eksik-tasarimci'
  const { manager } = await camp(id)
  run("UPDATE applications SET track='programmer' WHERE event_id=? AND user_id=12", id)
  await manager.post('/api/teams/preview').send({}).expect(409)
  await manager.post('/api/teams/generate').send({groups, reason}).expect(409)
  const { body } = await manager.get('/api/teams/admin').expect(200)
  assert.deepEqual(body.teams, [])
  assert.ok(body.participants.every((p: {teamId: number|null}) => p.teamId === null))
})

test('Ön izleme dengeli ve geçicidir, hatalı yeniden dağıtım mevcut takımları bozmaz', async () => {
  const id = 'dagilim'
  const { manager } = await camp(id)
  const member = await as(1, id)
  await member.post('/api/teams/generate').send({groups, reason}).expect(403)
  const preview: number[][] = (await manager.post('/api/teams/preview').send({}).expect(200)).body.groups
  assert.equal(preview.length, 2)
  assert.deepEqual(preview.flat().sort((a,b) => a-b), groups.flat())
  for (const team of preview) {
    assert.equal(team.length, 3)
    assert.equal(team.filter(user => user === 3 || user === 12).length, 1)
  }
  assert.equal((await board(member)).team, null)
  await manager.post('/api/teams/generate').send({groups: preview, reason}).expect(200)
  const before = (await board(member)).team.id
  for (const invalid of [[[1,2,3], [1,11,12]], [[1,3,12], [2,4,11]], [[1,2,3], [4,11,10]]]) {
    await manager.post('/api/teams/generate').send({groups: invalid, reason}).expect(400)
  }
  assert.equal((await board(member)).team.id, before)
  const admin = (await manager.get('/api/teams/admin').expect(200)).body
  assert.equal(admin.teams.length, 2)
  assert.ok(admin.history.some((entry: {reason: string}) => entry.reason === reason))
})

test('Tema sunucu saatine göre açıklanır, erken istekler gizli metni taşımaz', async () => {
  const id = 'tema'
  const { settings } = await camp(id)
  const member = await as(1, id)
  await member.get('/api/teams/admin').expect(403)
  const publicJam = () => request(app).get('/api/jam').set('X-Event', id).expect(200)
  const guest = await publicJam()
  assert.deepEqual(guest.body.people, [])
  for (const response of [guest, await member.get('/api/jam').expect(200)]) {
    assert.equal(response.body.theme, null)
    assert.ok(!response.text.includes(settings.theme))
  }
  for (const path of ['/api/session', '/api/events/' + id + '/public']) {
    const response = await member.get(path).expect(200)
    assert.ok(!response.text.includes(settings.theme))
  }
  run("UPDATE events SET config=json_set(config,'$.jamStart',?) WHERE id=?", Date.now() - 1_000, id)
  assert.equal((await publicJam()).body.theme, settings.theme)
  assert.equal((await member.get('/api/jam').expect(200)).body.theme, settings.theme)
})

test('Yarışma süre uzatımı etkinliğe özeldir ve geriye alınamaz', async () => {
  const id = 'uzatma'
  const { manager } = await camp(id)
  const member = await as(1, id)
  const deadline = async (agent: Agent): Promise<number> => (await agent.get('/api/jam').expect(200)).body.end
  const winter = await as(1, 'kis')
  const winterEnd = await deadline(winter)
  const end = await deadline(member)
  const extension = {end: end + 3_600_000, reason: 'Salonda elektrik kesintisi'}
  await member.post('/api/teams/extend').send(extension).expect(403)
  await manager.post('/api/teams/extend').send({end: end + 3 * day, reason}).expect(409)
  await manager.post('/api/teams/extend').send(extension).expect(200)
  await manager.post('/api/teams/extend').send({end, reason}).expect(400)
  assert.equal(await deadline(member), extension.end)
  assert.equal(await deadline(winter), winterEnd)
  const {extensions} = (await manager.get('/api/teams/admin').expect(200)).body
  assert.equal(extensions.length,1)
  assert.deepEqual([extensions[0].previous,extensions[0].deadline,extensions[0].reason],[end,extension.end,extension.reason])
})

test('Fikir kartı takım kurulana kadar gizli kalır, son tarihten sonra düzenlenemez', async () => {
  const id = 'fikir-karti'
  const { manager, settings } = await camp(id)
  const member = await as(1, id)
  const colleague = await as(2, id)
  const other = await as(4, id)
  await invalid(member.post('/api/jam/card').send({...card, concepts: ['Tek kavram']}))
  await invalid(member.post('/api/jam/card').send({...card, colors: ['#999999', 'geçersiz']}))
  await member.post('/api/jam/card').send(card).expect(200)
  assert.deepEqual((await people(member)).map(p => p.id), [1])
  assert.deepEqual((await people(colleague)).map(p => p.id), [2])
  const admin = (await manager.get('/api/teams/admin').expect(200)).body
  assert.equal(admin.participants.find((p: Person) => p.id === 1).complete, true)
  assert.equal(admin.participants.find((p: Person) => p.id === 2).complete, false)
  await manager.post('/api/teams/generate').send({groups, reason}).expect(200)
  assert.deepEqual((await people(colleague)).find(p => p.id === 1)?.card, card)
  assert.ok(!(await people(other)).some(p => p.id === 1))
  await manager.post('/api/teams/settings').send({...settings, ideaDeadline: Date.now() - 1_000}).expect(200)
  await member.post('/api/jam/card').send({...card, concepts: ['Başka', 'Kart']}).expect(409)
  assert.deepEqual((await people(member)).find(p => p.id === 1)?.card, card)
})

test('Girdi türleri ve sayıları değiştirildiğinde yeni kurallar uygulanır', async () => {
  const id = 'kart-kurallari'
  const { manager, settings } = await camp(id)
  const member = await as(1, id)
  const reduced = {...settings, concepts: 1, colors: 0, sentences: 1}
  await manager.post('/api/teams/settings').send({...reduced, concepts: 0, sentences: 0}).expect(400)
  await manager.post('/api/teams/settings').send(reduced).expect(200)
  await invalid(member.post('/api/jam/card').send(card))
  const idea = {...card, concepts: ['Kıyı'], colors: []}
  await member.post('/api/jam/card').send(idea).expect(200)
  assert.deepEqual((await people(member))[0].card, idea)
})

test('Özel alan eklenince eski yanıtları yalnız kartın sahibi tamamlar. İçerik ve erişim kuralları korunur',async()=>{
  const id='yeni-fikir-alanlari'
  const {manager,settings}=await camp(id)
  const member=await as(1,id), teammate=await as(2,id), outsider=await as(4,id)
  await manager.post('/api/teams/generate').send({groups,reason}).expect(200)
  await member.post('/api/jam/card').send(card).expect(200)
  const custom=[{kind:'text',label:'Ses efekti',count:2},{kind:'color',label:'Işık',count:1},{kind:'sentence',label:'Hikâye',count:1}]
  const update=(prompts:unknown[])=>manager.post('/api/teams/settings').send({...settings,prompts})
  for(const prompts of [[{...custom[0],count:7}],[{...custom[0],kind:'dosya'}],[{...custom[0],label:' '}],
    [custom[0],{...custom[0],label:'SES   EFEKTİ'}],[{...custom[0],label:'Kavram'}]]) {
    await invalid(update(prompts))
  }
  await update(custom).expect(200)
  const jam=async(agent:Agent)=>(await agent.get('/api/jam').expect(200)).body
  const {prompts,people:own}=await jam(member)
  assert.deepEqual(own[0].draft.concepts,card.concepts)
  assert.equal(own[0].card,null)
  assert.ok(!JSON.stringify(await jam(teammate)).includes(card.sentences[0]))
  const [sound,light,story]=prompts.map((p:{id:string})=>p.id)
  const answers={[sound]:['Gemi','Çan'],[light]:['#12ab34'],[story]:['Pusula dönmeye başladı.']}
  for(const invalidAnswers of [{}, {...answers,other:['ek']}, {...answers,[light]:['abc']},
    {...answers,[story]:['a'.repeat(201)]}, {...answers,[sound]:['Gemi']}]) {
    await invalid(member.post('/api/jam/card').send({...card,answers:invalidAnswers}))
  }
  await member.post('/api/jam/card').send({...card,answers}).expect(200)
  const shared=(await jam(teammate)).people.find((p:Person)=>p.id===1)
  assert.deepEqual(shared.card.answers,answers)
  assert.equal(shared.draft,undefined)
  assert.ok(!JSON.stringify(await jam(outsider)).includes(answers[story][0]))
  const response=await manager.get('/api/teams/admin').expect(200)
  assert.ok(!response.text.includes(answers[story][0]))
  assert.equal(response.body.participants.find((p:Person)=>p.id===1).complete,true)
  const reduced=[{...prompts[0],count:1}]
  await update(reduced).expect(200)
  assert.deepEqual((await jam(member)).people[0].card.answers,{[sound]:['Gemi']})
  await update([{...reduced[0],label:'Hava durumu'}]).expect(200)
  assert.ok(!JSON.stringify(await jam(member)).includes('Gemi'))
  await update(reduced).expect(409)
})

test('Yalnız özel alanlardan oluşan kartlar kopyalanabilir. Süresi biten kartların yapısı korunur',async()=>{
  const id='sadece-ozel'
  const {manager,settings}=await camp(id)
  const custom={...settings,concepts:0,colors:0,sentences:0,prompts:[{kind:'text',count:1,label:'Duygu'}]}
  await manager.post('/api/teams/settings').send(custom).expect(200)
  const member=await as(1,id)
  const prompts=(await member.get('/api/jam').expect(200)).body.prompts
  const payload={concepts:[],colors:[],sentences:[],answers:{[prompts[0].id]:['Merak']}}
  await member.post('/api/jam/card').send(payload).expect(200)
  const closed={...custom,prompts,ideaDeadline:Date.now()-1_000}
  await manager.post('/api/teams/settings').send(closed).expect(200)
  await manager.post('/api/teams/settings').send({...closed,colors:1}).expect(409)
  await member.post('/api/jam/card').send(payload).expect(409)
  assert.deepEqual((await people(member))[0].card,payload)
  const target='kopya-ozel'
  run(`INSERT INTO events(id,name,start,end,deadline,place,state,phase,config)
       SELECT ?,name,start,end,deadline,place,state,phase,config FROM events WHERE id=?`,target,id)
  copyJamRules(id,target)
  const row=one('SELECT * FROM jam_settings WHERE event_id=?',target)!
  assert.deepEqual(JSON.parse(row.prompts),prompts)
  assert.equal(row.ideaDeadline,null)
  assert.equal(row.theme,'')
  assert.equal(one('SELECT 1 FROM idea_cards WHERE event_id=?',target),undefined)
})

test('Eski kamp ayarlarının geçişi temayı, süreyi ve dağılımı korur',()=>{
  const old=new DatabaseSync(':memory:')
  try {
    old.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE events(id TEXT PRIMARY KEY);
      INSERT INTO events VALUES ('eski');
      CREATE TABLE jam_settings(event_id TEXT PRIMARY KEY REFERENCES events(id),theme TEXT NOT NULL DEFAULT '',
        teamCount INTEGER NOT NULL,programmers INTEGER NOT NULL,designers INTEGER NOT NULL,
        concepts INTEGER NOT NULL,colors INTEGER NOT NULL,sentences INTEGER NOT NULL,ideaDeadline INTEGER,
        CHECK(concepts+colors+sentences>0));
      INSERT INTO jam_settings VALUES ('eski','Ay ışığı',4,2,1,1,0,3,1798477200000);`)
    const before=old.prepare('SELECT * FROM jam_settings').get()
    old.exec(readFileSync(new URL('../server/migrations/002_jam_prompts.sql',import.meta.url),'utf8'))
    assert.deepEqual({...old.prepare('SELECT * FROM jam_settings').get()},{...before,prompts:'[]'})
    assert.deepEqual(old.prepare('PRAGMA foreign_key_check').all(),[])
    assert.throws(()=>old.exec('UPDATE jam_settings SET concepts=0,sentences=0'),/CHECK constraint/)
  } finally { old.close() }
})

test('Ayrılan üye açık oturumla eski takıma erişemez, görev atamaları takım sınırını aşmaz', async () => {
  const id = 'uyelik'
  const { manager } = await camp(id)
  await manager.post('/api/teams/generate').send({groups, reason}).expect(200)
  const member = await as(1, id)
  const colleague = await as(2, id)
  const other = await as(4, id)
  const teamId = (await board(member)).team.id
  const task = {teamId, member: 2, title: 'Haritayı çiz', done: false}
  await member.post('/api/teams/task').send({...task, member: 4}).expect(400)
  await member.post('/api/teams/task').send(task).expect(200)
  const assigned = (await board(colleague)).tasks[0]
  assert.equal(assigned.title, task.title)
  await other.post('/api/teams/task').send({...task, id: assigned.id, done: true}).expect(403)
  await other.post('/api/teams/task').send({...task, id: assigned.id, teamId: (await board(other)).team.id, member: 4}).expect(404)
  await invalid(manager.post('/api/teams/move').send({userId: 1, teamId: null, reason: ' '}))
  await manager.post('/api/teams/move').send({userId: 1, teamId: null, reason: 'Kamptan ayrıldı'}).expect(200)
  assert.deepEqual(await board(member), {team: null})
  assert.deepEqual((await people(member)).map(p => p.id), [1])
  assert.ok(!(await people(colleague)).some(p => p.id === 1))
  await member.post('/api/teams/task').send({...task, id: assigned.id, done: true}).expect(403)
  assert.equal(Boolean((await board(colleague)).tasks[0].done), false)
  // Revoking the participant role must also clean up membership and assignments.
  run("DELETE FROM roles WHERE event_id=? AND user_id=2 AND role='katilimci'", id)
  await colleague.get('/api/teams').expect(403)
  assert.deepEqual(await people(colleague), [])
  assert.equal((await board(await as(3, id))).tasks[0].member, null)
  run("INSERT INTO roles(event_id,user_id,role) VALUES(?,2,'katilimci')", id)
  assert.equal((await board(colleague)).team, null)
})

test('Manuel değişimde takım kapasitesi ve görev dağılımı korunur', async () => {
  const id = 'degisim'
  const { manager } = await camp(id)
  await manager.post('/api/teams/generate').send({groups, reason}).expect(200)
  const member = await as(1, id)
  const other = await as(4, id)
  const first = (await board(member)).team.id
  const second = (await board(other)).team.id
  const move = {userId: 1, teamId: second, reason: 'Proje uzmanlıklarını eşleştir'}
  await manager.post('/api/teams/move').send(move).expect(409)
  await manager.post('/api/teams/move').send({...move, swapId: 12}).expect(400)
  await manager.post('/api/teams/move').send({...move, swapId: 4}).expect(200)
  assert.equal((await board(member)).team.id, second)
  assert.equal((await board(other)).team.id, first)
  const history = (await manager.get('/api/teams/admin').expect(200)).body.history
  assert.equal(history[0].reason, move.reason)
})

test('Jüri üyesi puanını onayladığı oyunun takımına taşınamaz. Karşılıklı değişim de engellenir',async()=>{
  const member=await as(1,'kis'), other=await as(4,'kis'), manager=await as(8,'kis')
  const first=(await board(member)).team.id, second=(await board(other)).team.id
  const {id}=one("SELECT id FROM submissions WHERE event_id='kis' AND team_id=? AND final=1",second)!
  await (await as(9,'kis')).post('/api/auth/users').send({id:1,active:true,roles:['katilimci','juri']}).expect(200)
  await member.post('/api/jury/review').send({
    submission:id,criteria:juryPolicy('kis').criteria,ratings:[10,8,7,9],note:'Dengeli oynanış.',final:true
  }).expect(200)
  await manager.post('/api/teams/move').send({userId:1,teamId:second,swapId:4,reason}).expect(409)
  await manager.post('/api/teams/move').send({userId:4,teamId:first,swapId:1,reason}).expect(409)
  assert.equal((await board(member)).team.id,first)
  assert.equal((await board(other)).team.id,second)
  assert.equal((await manager.get('/api/teams/admin').expect(200)).body.teams.find((t:{id:number})=>t.id===second).finalVersion,(await board(other)).submission.version)
})

test('Takım profili ve geliştirme günlüğü yalnız ekip üyelerince yönetilir', async () => {
  const id = 'gunluk'
  const { manager } = await camp(id)
  await manager.post('/api/teams/generate').send({groups, reason}).expect(200)
  const member = await as(1, id)
  const colleague = await as(2, id)
  const other = await as(4, id)
  const teamId = (await board(member)).team.id
  const profile = {teamId, name: 'Fırtına', bio: 'Denizden gelenler', repo: 'https://github.com/ornek/firtina', logo: ''}
  await invalid(member.post('/api/teams/profile').send({...profile, repo: 'https://example.test/oyun'}))
  await other.post('/api/teams/profile').send(profile).expect(403)
  await member.post('/api/teams/profile').send(profile).expect(200)
  const note = {teamId, text: 'Karakter çizimi bitti.'}
  await other.post('/api/teams/log').send(note).expect(403)
  await member.post('/api/teams/log').send(note).expect(200)
  const shared = await board(colleague)
  assert.equal(shared.team.repo, profile.repo)
  assert.equal(shared.log[0].text, note.text)
  assert.deepEqual((await board(other)).log, [])
})

test('Takım dağılım geçmişindeki eski kayıtlar etkinlik sınırını aşmadan ve yinelenmeden listelenir',async()=>{
  const id='takim-gecmisi'
  const {manager}=await camp(id)
  for(let n=0;n<53;n++) {
    run('INSERT INTO team_history(event_id,actor_id,reason,roster,created_at) VALUES (?,?,?,?,?)',
      id,8,'Düzenleme '+n,'[]',Date.now())
  }
  const {body:first}=await manager.get('/api/teams/admin').expect(200)
  assert.equal(first.historyCount,53)
  assert.equal(first.history.length,50)
  assert.equal(first.history.at(-1).reason,'Düzenleme 3')
  const path='/api/teams/history?before='+first.historyBefore
  await (await as(1,id)).get(path).expect(403)
  await manager.get('/api/teams/history?before=abc').expect(422)
  const {body:more}=await manager.get(path).expect(200)
  assert.deepEqual(more.history.map((item:{reason:string})=>item.reason),['Düzenleme 2','Düzenleme 1','Düzenleme 0'])
  assert.equal(more.historyBefore,null)
  assert.deepEqual((await (await as(8,'kis')).get(path).expect(200)).body.history,[])
})

test('Destek talebi yalnız takıma ve ilgili kampın eğitmenlerine ulaşır', async () => {
  const id = 'destek'
  const { manager } = await camp(id)
  await manager.post('/api/teams/generate').send({groups, reason}).expect(200)
  const member = await as(1, id)
  const other = await as(4, id)
  const assistant = await as(6, id)
  const support = {teamId: (await board(member)).team.id, title: 'Sahne geçişi', text: 'Sahne nasıl yüklenir?'}
  await member.post('/api/teams/support').send(support).expect(200)
  assert.equal((await board(other)).requests.length, 0)
  const { body } = await assistant.get('/api/teams/support').expect(200)
  const ticket = body.requests.find((item: {title: string}) => item.title === support.title)
  assert.ok(ticket)
  const reply = {id: ticket.id, text: 'Geçişten önce sahneyi önceden yükle.'}
  await other.post('/api/teams/reply').send(reply).expect(403)
  await (await as(5, 'kis')).post('/api/teams/reply').send(reply).expect(404)
  await assistant.post('/api/teams/reply').send(reply).expect(200)
  await (await as(5, id)).post('/api/teams/reply').send({...reply, text: 'İkinci yanıt'}).expect(409)
  assert.equal((await board(member)).requests[0].reply, reply.text)
})

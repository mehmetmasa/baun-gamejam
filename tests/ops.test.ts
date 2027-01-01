import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { app } from '../server/app.ts'
import { one } from '../server/base.ts'
import { as } from './helper.ts'

type Manager = Awaited<ReturnType<typeof as>>
type Ref = { id: number, version: number }
type Totals = { income: number, expense: number, balance: number, fees: number, sponsorship: number }
const budget = { name: 'Yaka kartı baskısı', category: 'Tanıtım', kind: 'Gider', amount: 14321 }
const sponsor = { name: 'Körfez Bilişim', category: 'Ulaşım', cash: 98765, in_kind: 'İki minibüs', url: 'https://example.test/' }

async function save(manager: Manager, key: string, fields: object): Promise<Ref> {
  const { status, body } = await manager.post('/api/ops/' + key).send(fields)
  assert.ok([200, 201].includes(status), JSON.stringify(body))
  assert.ok(Number.isInteger(body.id) && body.id > 0)
  assert.equal(body.version, 'version' in fields ? Number(fields.version) + 1 : 1)
  return { id: body.id, version: body.version }
}

async function invalid(manager: Manager, key: string, fields: object) {
  const { status } = await manager.post('/api/ops/' + key).send(fields)
  assert.ok([400, 422].includes(status), `${key} için geçersiz veri reddedilmeli, HTTP ${status}`)
}

async function totals(manager: Manager): Promise<Totals> {
  const { body } = await manager.get('/api/ops').expect(200)
  const report: Totals = body.totals
  assert.equal(report.balance, report.income - report.expense)
  assert.equal(report.expense, report.fees + body.budget.reduce(
    (sum: number, row: typeof budget) => row.kind === 'Gider' ? sum + row.amount : sum, 0))
  return report
}

test('Organizasyon kayıtları etkinlikle ve o etkinliğin yöneticileriyle sınırlıdır', async () => {
  await request(app).get('/api/ops').set('X-Event', '2027').expect(401)
  const member = await as(1)
  await member.get('/api/ops').expect(403)
  await member.post('/api/ops/budget').send(budget).expect(403)
  const manager = await as(8)
  const winter = await as(8, 'kis')
  const ref = await save(manager, 'budget', budget)
  await winter.post('/api/ops/budget').send({ ...budget, ...ref, amount: 1 }).expect(404)
  await winter.post('/api/ops/budget/remove').send(ref).expect(404)
  await member.post('/api/ops/budget/remove').send(ref).expect(403)
  const { body } = await manager.get('/api/ops').expect(200)
  assert.equal(body.budget.find((item: Ref) => item.id === ref.id)?.amount, budget.amount)
})

test('Nakdi destek gelire, onaylanan ve ödenen hakedişler gidere tek kez yansır', async () => {
  const manager = await as(8, 'kis')
  const initial = await totals(manager)
  const pay = one<{ amount: number }>(`SELECT COALESCE(SUM(amount),0) AS amount FROM payments
    WHERE event_id='kis' AND status IN ('approved','paid')`)
  assert.ok(initial.fees > 0)
  assert.equal(initial.fees, pay?.amount)
  const ref = await save(manager, 'sponsors', sponsor)
  await manager.post('/api/ops/sponsors').send(sponsor).expect(409)
  await save(manager, 'budget', budget)
  const current = await totals(manager)
  assert.equal(current.income, initial.income + sponsor.cash)
  assert.equal(current.sponsorship, initial.sponsorship + sponsor.cash)
  assert.equal(current.expense, initial.expense + budget.amount)
  const { body } = await request(app).get('/api/ops/sponsors').set('X-Event', 'kis').expect(200)
  const visible = body.sponsors.find((s: Ref) => s.id === ref.id)
  assert.equal(visible?.name, sponsor.name)
  assert.deepEqual(Object.keys(visible).sort(), ['category', 'id', 'logo', 'name', 'url'])
  const updated = await save(manager, 'sponsors', { ...sponsor, ...ref, cash: 0 })
  assert.equal((await totals(manager)).income, initial.income)
  await manager.post('/api/ops/sponsors/remove').send(updated).expect(200)
  const after = await request(app).get('/api/ops/sponsors').set('X-Event', 'kis').expect(200)
  assert.ok(!after.body.sponsors.some((s: Ref) => s.id === ref.id))
})

test('Eş zamanlı bütçe düzenlemesinde ikinci yazma ve eski sürümle silme reddedilir', async () => {
  const managers = await Promise.all([as(8), as(14)])
  const ref = await save(managers[0], 'budget', { ...budget, kind: 'Gelir' })
  const responses = await Promise.all(managers.map((manager, i) =>
    manager.post('/api/ops/budget').send({ ...budget, ...ref, amount: 101 + i })))
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])
  await managers[0].post('/api/ops/budget/remove').send(ref).expect(409)
  const { body } = await managers[0].get('/api/ops').expect(200)
  const row = body.budget.find((item: Ref) => item.id === ref.id)
  assert.equal(row.amount, 101 + responses.findIndex(r => r.status === 200))
  assert.equal(row.version, ref.version + 1)
})

test('Geçersiz destek, tutar ve bağlantı bilgileri kaydedilmez', async () => {
  const manager = await as(8)
  const before = await totals(manager)
  await invalid(manager, 'budget', { ...budget, amount: 17.45 })
  await invalid(manager, 'budget', { ...budget, amount: -1 })
  await invalid(manager, 'budget', { ...budget, event_id: 'kis' })
  await invalid(manager, 'sponsors', { ...sponsor, cash: 0, in_kind: ' ' })
  await invalid(manager, 'sponsors', { ...sponsor, url: 'javascript:alert(1)' })
  await invalid(manager, 'sponsors', { ...sponsor, url: 'geçersiz' })
  await invalid(manager, 'sponsors', { ...sponsor, url: 'https://ad@ornek.test/' })
  assert.deepEqual(await totals(manager), before)
})

test('Logo yetkilendirilerek yüklenir ve yalnızca sponsora bağlıyken yayımlanır', async () => {
  const owner = await as(8)
  const other = await as(14)
  const guest = await as(0)
  const file = await owner.post('/api/files?kind=sponsor').attach('file', 'assets/avatar-1.webp').expect(201)
  const logo = file.body.id
  await guest.get('/api/files/' + logo).expect(404)
  await other.post('/api/ops/sponsors').send({ ...sponsor, logo }).expect(404)
  const ref = await save(owner, 'sponsors', { ...sponsor, logo })
  await guest.get('/api/files/' + logo).expect(200).expect('Content-Type', /image\/webp/)
  const updated = await save(other, 'sponsors', { ...sponsor, ...ref, cash: 100, logo })
  await other.post('/api/ops/sponsors/remove').send(updated).expect(200)
  await guest.get('/api/files/' + logo).expect(404)
})

test('Görevler yalnızca organizatörlere, ekipman ve alanlar etkinliğin takımlarına atanır', async () => {
  const manager = await as(8)
  const task = { name: 'Amfiyi hazırla', date: '2027-05-10', person: 14, done: false }
  await invalid(manager, 'tasks', { ...task, person: 1 })
  const ref = await save(manager, 'tasks', task)
  await save(await as(14), 'tasks', { ...task, ...ref, done: true })
  const { body } = await manager.get('/api/ops').expect(200)
  assert.ok(body.tasks.find((t: Ref) => t.id === ref.id)?.done)
  const winter = await as(8, 'kis')
  const other = await winter.get('/api/ops').expect(200)
  const stock = { kind: 'equipment', name: 'Dizüstü bilgisayar', location: 'Salon 3', qty: 2, team_id: null }
  await save(manager, 'inventory', stock)
  await invalid(manager, 'inventory', { ...stock, qty: 0 })
  await invalid(manager, 'inventory', { ...stock, team_id: other.body.teams[0].id })
  const place = { ...stock, kind: 'workspace', name: 'Masa B', qty: 1, team_id: other.body.teams[0].id }
  await save(winter, 'inventory', place)
  await winter.post('/api/ops/inventory').send({ ...place, team_id: null }).expect(409)
})

test('İkram planı etkinlik takvimine uyar', async () => {
  const manager = await as(8)
  const meal = { name: 'Ara öğün', date: '2027-05-11', time: '15:30', menu: 'Meyve ve çay', qty: 24 }
  await invalid(manager, 'meals', { ...meal, date: '2027-04-15' })
  await invalid(manager, 'meals', { ...meal, time: '25:30' })
  await save(manager, 'meals', meal)
})

test('Aynı ekipman iki organizatör tarafından paylaştırıldığında stok korunur ve iadeler izlenir',async()=>{
  const first=await as(8), second=await as(14), other=await as(8,'kis')
  const {teams}=(await first.get('/api/ops').expect(200)).body
  const stock={name:'Taşınabilir çizim ekranı',kind:'equipment',location:'Depo',qty:5,team_id:null}
  const ref=await save(first,'inventory',stock)
  const payload={...ref,team_id:teams[0].id,qty:3,location:'Amfi'}
  const path='/api/ops/inventory/assign'
  await (await as(1)).post(path).send(payload).expect(403)
  await other.post(path).send(payload).expect(404)
  await first.post(path).send({...payload,team_id:(await other.get('/api/ops')).body.teams[0].id}).expect(400)
  await first.post(path).send({...payload,qty:6}).expect(409)
  await first.post(path).send({...payload,qty:0}).expect(422)
  const responses=await Promise.all([first,second].map(agent=>agent.post(path).send(payload)))
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
  const {id,version,remaining}=responses.find(r=>r.status===200)!.body
  assert.notEqual(id,ref.id)
  assert.equal(remaining,2)
  const records=async()=> (await first.get('/api/ops').expect(200)).body.inventory
    .filter((r:typeof stock)=>r.name===stock.name).sort((a:Ref,b:Ref)=>a.id-b.id)
    .map((r:typeof stock&Ref)=>[r.team_id,r.qty,r.location,r.version])
  assert.deepEqual(await records(),[[null,2,'Depo',2],[teams[0].id,3,'Amfi',1]])
  await second.post(path).send({id,version,qty:3,team_id:null,location:'Depo'}).expect(200)
  assert.deepEqual(await records(),[[null,2,'Depo',2],[null,3,'Depo',2]])
  const workspace=await save(first,'inventory',{...stock,kind:'workspace',name:'Çalışma adası'})
  await first.post(path).send({...payload,...workspace}).expect(400)
})

test('Türkçe büyük harf ve fazladan boşluk aynı alan veya sponsor için ikinci kayıt oluşturmaz',async()=>{
  const manager=await as(8)
  await save(manager,'sponsors',{...sponsor,name:'İşitme Çözümleri'})
  await manager.post('/api/ops/sponsors').send({...sponsor,name:'İŞİTME   ÇÖZÜMLERİ'}).expect(409)
  const workspace={name:'Öğrenci Masası',location:'Çatı Katı',qty:3,kind:'workspace',team_id:null}
  await save(manager,'inventory',workspace)
  await manager.post('/api/ops/inventory').send({...workspace,name:'ÖĞRENCİ MASASI',location:'ÇATI KATI'}).expect(409)
})

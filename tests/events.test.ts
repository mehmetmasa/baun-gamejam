import test from 'node:test'
import assert from 'node:assert/strict'
import { as } from './helper.ts'
import { one, run } from '../server/base.ts'

const future = {
  name:'Yaz kampı',place:'Çağış Kampüsü',start:'2098-06-08',end:'2098-06-15',deadline:'2098-05-21'
}
async function create(data:Record<string,string>) {
  const agent=await as(9)
  const {body}=await agent.post('/api/events').send(data).expect(201)
  return body.id as string
}
async function read(id:string,actor=9) {
  const agent=await as(actor,id)
  const {body}=await agent.get('/api/events/manage').expect(200)
  const {id:entry,...fields}=body
  assert.equal(entry,id)
  return {agent,fields}
}

test('Yeni taslakta roller ve özel bilgiler aktarılmaz. Aynı yıl içinde birden fazla kamp açılır.',async ()=>{
  const id=await create({...future,source:'2026'})
  const other=await create({...future,name:'Ayrı kamp'})
  assert.notEqual(id,other)
  const {fields}=await read(id)
  assert.equal(fields.state,'draft')
  assert.equal(fields.config.color,JSON.parse(one('SELECT config FROM events WHERE id=?','2026')!.config).color)
  assert.equal(fields.config.jamEnd,Date.parse('2098-06-15T16:00:00+03:00'))
  assert.ok(!one('SELECT 1 FROM roles WHERE event_id=?',id))
  assert.ok(!one('SELECT 1 FROM applications WHERE event_id=?',id))
  assert.ok(!one('SELECT theme FROM jam_settings WHERE event_id=?',id)?.theme)
  assert.equal(one('SELECT threshold FROM learning_settings WHERE event_id=?',id)?.threshold,
    one('SELECT threshold FROM learning_settings WHERE event_id=?','2026')?.threshold)
  const visitor=await as(0)
  const session=await visitor.get('/api/session').expect(200)
  assert.equal(session.body.events.some((e:{id:string})=>e.id===id),false)
  await visitor.get('/api/events/'+id+'/public').expect(404)
  const org=await as(8,id)
  await org.get('/api/events/manage').expect(404)
})

test('20 · Yeni etkinlikteki görsel değişiklikler kaynak arşivin temasını değiştirmez.',async ()=>{
  const old=one('SELECT config FROM events WHERE id=?','2026')!.config
  const id=await create({...future,source:'2026'})
  run("UPDATE events SET config=json_set(config,'$.color','#bbddff') WHERE id=?",id)
  const {agent,fields}=await read(id)
  assert.equal(fields.config.color,'#ffd05b')
  const config={...fields.config,logo:'waves',font:'sans',background:'amfi',cover:'atolye',
    faq:[{question:'Hangi tarihlerde?',answer:'8–15 Haziran'}]}
  await agent.post('/api/events/settings').send({...fields,state:'published',config}).expect(200)
  const visitor=await as(0)
  const detail=await visitor.get('/api/events/'+id+'/public').expect(200)
  assert.deepEqual(detail.body.config,config)
  assert.equal(one('SELECT config FROM events WHERE id=?','2026')!.config,old)
  await (await as(9,'2026')).post('/api/events/settings').send(fields).expect(409)
  assert.throws(()=>run('UPDATE events SET name=? WHERE id=?','Değişiklik','2026'),/archived event/)
})

test('Etkinlik yetkisi güncel sürüme göre uygulanır. Eski form yeni verileri ezemez.',async ()=>{
  const participant=await as(1)
  await participant.get('/api/events/manage').expect(403)
  await participant.post('/api/events/settings').send({}).expect(403)
  const organizer=await as(8)
  await organizer.post('/api/events').send(future).expect(403)
  const id=await create(future)
  const {agent,fields}=await read(id)
  await agent.post('/api/events/settings').send({...fields,state:'published'}).expect(200)
  await agent.post('/api/events/settings').send({...fields,name:'Geç gönderilen form'}).expect(409)
  const outsider=await as(8,id)
  await outsider.get('/api/events/manage').expect(403)
  run('INSERT INTO roles(event_id,user_id,role) VALUES(?,?,?)',id,8,'organizator')
  const edit=await read(id,8)
  await edit.agent.post('/api/events/settings').send({...edit.fields,name:'Organizatörün kampı'}).expect(200)
  assert.equal(one('SELECT name FROM events WHERE id=?',id)!.name,'Organizatörün kampı')
})

test('Geçersiz tarihler, izinsiz alanlar, farklı vurgu renkleri ve dolu kontenjan engellenir.',async ()=>{
  const {agent,fields}=await read('2027')
  await agent.post('/api/events').send({...future,deadline:'2099-01-01'}).expect(422)
  await agent.post('/api/events/settings').send({...fields,end:'2027-01-01'}).expect(422)
  for(const patch of [{jamStart:fields.config.jamEnd},{color:'#0a0300'},{color:'#bbddff'},{cover:'../private'},{theme:'sızma'}]){
    await agent.post('/api/events/settings').send({...fields,config:{...fields.config,...patch}}).expect(422)
  }
  await agent.post('/api/events/settings').send({...fields,config:{...fields.config,quotaProgrammer:0}}).expect(409)
  assert.equal((await read('2027')).fields.revision,fields.revision)
})

test('Arşivleme sonuçlardan sonra kilitlenir ve görevli künyesi dondurulur.',async ()=>{
  const active=await read('kis')
  await active.agent.post('/api/events/settings').send({...active.fields,state:'archived',phase:'results'}).expect(409)
  const id=await create({...future,start:'2020-06-10',end:'2020-06-15',deadline:'2020-05-20'})
  const draft=await read(id)
  await draft.agent.post('/api/events/settings').send({...draft.fields,state:'published',phase:'results'}).expect(200)
  const {agent,fields}=await read(id)
  await agent.post('/api/events/settings').send({...fields,state:'archived'}).expect(200)
  assert.equal(one('SELECT state FROM events WHERE id=?',id)?.state,'archived')
  assert.ok(one('SELECT summary FROM archive_credits WHERE event_id=?',id))
  await agent.post('/api/events/settings').send(fields).expect(409)
})

test('Özel yapılandırma anahtarları oturum ve genel API yanıtlarına eklenmez.',async ()=>{
  const id=await create(future)
  const draft=await read(id)
  await draft.agent.post('/api/events/settings').send({...draft.fields,state:'published'}).expect(200)
  run(`UPDATE events SET config=json_set(config,'$.privateValue','gizli-bilgi') WHERE id=?`,id)
  const visitor=await as(0,id)
  for(const path of ['/api/session','/api/events/'+id+'/public']) {
    const {text}=await visitor.get(path).expect(200)
    assert.ok(!text.includes('gizli-bilgi'))
  }
})

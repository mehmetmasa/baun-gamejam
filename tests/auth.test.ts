import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import {app} from '../server/app.ts'
import {one,run} from '../server/base.ts'
import {studentEmail} from '../server/auth.ts'
import {as} from './helper.ts'

const password = 'Örnek sınama parolası 43'
const register = async(email:string)=>{
  const client = await as(0)
  const {body} = await client.post('/api/auth/register').send({name:'Örnek Öğrenci',email}).expect(200)
  assert.match(body.link,/^#\/giris\/sifre\/[\w-]{43}$/)
  return {client,token:body.link.split('/').pop() as string}
}

test('Öğrenci e-postası doğrulaması tam alan adı eşleşmesi gerektirir',()=>{
  assert.equal(studentEmail('ogrenci@ogr.balikesir.edu.tr'),true)
  assert.equal(studentEmail('ogrenci@BALIKESIR.EDU.TR'),true)
  assert.equal(studentEmail('ogrenci@ogr.balikesir.edu.tr.example.org'),false)
  assert.equal(studentEmail('ogrenci@diger.edu.tr'),false)
})

test('05 • Etkinleştirme tek kullanımlıdır. Eş zamanlı tüketimlerden yalnızca biri başarılı olur',async()=>{
  const email = 'adim.05@ogr.balikesir.edu.tr'
  const {client,token} = await register(email)
  const account = one('SELECT * FROM users WHERE email=?',email)!
  assert.equal(account.verified,0)
  assert.notEqual(one('SELECT hash FROM auth_keys WHERE user_id=?',account.id)?.hash,token)
  assert.equal(JSON.stringify(one('SELECT * FROM mail_outbox WHERE user_id=?',account.id)).includes(token),false)
  const results = await Promise.all([0,1].map(()=>client.post('/api/auth/reset').send({token,password})))
  assert.deepEqual(results.map(r=>r.status).sort(),[200,410])
  const activated = one('SELECT * FROM users WHERE id=?',account.id)!
  assert.equal(activated.verified,1)
  assert.ok(activated.password.startsWith('scrypt-v1$'))
  assert.ok(!activated.password.includes(password))
  const session = await client.get('/api/auth/profile').expect(200)
  assert.deepEqual(session.body.roles,['aday'])
  await client.post('/api/auth/reset').send({token,password}).expect(410)
})

test('Süresi dolan aktivasyon, pasif hesap ve kullanım sonrası sıfırlama reddedilir',async()=>{
  const email = 'sure@ogr.balikesir.edu.tr'
  const {client,token} = await register(email)
  run('UPDATE auth_keys SET expires_at=1 WHERE user_id=(SELECT id FROM users WHERE email=?)',email)
  await client.post('/api/auth/reset').send({token,password}).expect(410)
  const {body} = await client.post('/api/auth/forgot').send({email}).expect(200)
  const activeToken = body.link.split('/').pop()
  await client.post('/api/auth/reset').send({token:activeToken,password}).expect(200)
  const second = await as(2)
  await second.post('/api/auth/login').send({email,password}).expect(200)
  await client.post('/api/auth/password').send({current:password,password:password+' yeni'}).expect(200)
  await second.get('/api/auth/profile').expect(401)
  await second.post('/api/auth/login').send({email,password}).expect(401)
  await second.post('/api/auth/login').send({email,password:password+' yeni'}).expect(200)
  const reset = await client.post('/api/auth/forgot').send({email}).expect(200)
  const credentials = {token:reset.body.link.split('/').pop(),password}
  await client.post('/api/auth/reset').send(credentials).expect(200)
  await client.post('/api/auth/reset').send(credentials).expect(410)
  await second.get('/api/auth/profile').expect(401)
  await client.post('/api/auth/logout').send({}).expect(200)
  await client.get('/api/auth/profile').expect(401)
})

test('Yetkiler etkinliğe özeldir. Yalnız sistem yöneticisi rol atayabilir ve hesap kapatabilir',async()=>{
  const admin = await as(9)
  const member = await as(2)
  const otherEvent = await as(2,'kis')
  const update = {id:2,active:true,roles:['katilimci','juri']}
  await member.get('/api/auth/users').expect(403)
  await member.post('/api/auth/users').send(update).expect(403)
  await admin.post('/api/auth/users').send(update).expect(200)
  assert.deepEqual((await member.get('/api/auth/profile')).body.roles,['juri','katilimci'])
  assert.deepEqual((await otherEvent.get('/api/auth/profile')).body.roles,['katilimci'])
  await admin.post('/api/auth/users').send({...update,active:false}).expect(200)
  await member.get('/api/auth/profile').expect(401)
  await otherEvent.get('/api/auth/profile').expect(401)
  await admin.post('/api/auth/demo').send({id:2}).expect(401)
  await admin.post('/api/auth/users').send({...update,roles:['katilimci']}).expect(200)
  await member.get('/api/auth/profile').expect(401)
  await admin.post('/api/auth/users').send({id:9,roles:[],active:false}).expect(409)
})

test('Profil güncellemesi yalnız ad, avatar ve biyografi alır. Oturum iptali tüm cihazlarda geçerlidir',async()=>{
  const client = await as(6)
  const other = await as(6)
  const admin = await as(9)
  const data = {name:'Ada Yeni',avatar:4,bio:'Kamp eğitmeni'}
  const rejected = await client.post('/api/auth/profile').send({...data,admin:true})
  assert.ok([400,422].includes(rejected.status))
  await client.post('/api/auth/profile').send(data).expect(200)
  const {body} = await other.get('/api/auth/profile').expect(200)
  assert.equal(body.bio,data.bio)
  assert.equal(body.admin,false)
  await admin.post('/api/auth/revoke').send({id:6}).expect(200)
  await other.get('/api/auth/profile').expect(401)
  await client.get('/api/auth/profile').expect(401)
})

test('Girişte CSRF, HttpOnly ve art arda başarısız deneme sınırı',async()=>{
  await request(app).post('/api/auth/demo').send({id:1}).expect(403)
  const visitor = await as(5)
  const demo = await visitor.post('/api/auth/demo').send({id:5}).expect(200)
  assert.match(String(demo.headers['set-cookie']),/HttpOnly/)
  assert.match(String(demo.headers['set-cookie']),/SameSite=Lax/)
  const invalid = {email:'limit@example.test',password}
  for(let i=0;i<8;i++) await visitor.post('/api/auth/login').send(invalid).expect(401)
  await visitor.post('/api/auth/login').send(invalid).expect(429)
})

test('Yönetici daveti, Türkçe isim araması ve etkinlik kapsamı',async()=>{
  const admin = await as(9,'kis')
  const guest = await as(0,'kis')
  const invitation = {name:'Işıl Işık',email:'isik@example.test',roles:['egitmen','organizator']}
  const invite = await admin.post('/api/auth/invite').send(invitation).expect(200)
  await admin.post('/api/auth/invite').send(invitation).expect(409)
  const list = await admin.get('/api/auth/users?q=isil&page=1').expect(200)
  assert.equal(list.body.total,1)
  assert.equal(list.body.users[0].verified,false)
  assert.equal(list.body.users[0].password,undefined)
  await guest.post('/api/auth/reset').send({token:invite.body.link.split('/').pop(),password}).expect(200)
  const {body} = await guest.get('/api/auth/profile').expect(200)
  assert.deepEqual(body.roles,invitation.roles)
  const other = await guest.get('/api/auth/profile?event=2027').expect(200)
  assert.deepEqual(other.body.roles,[])
  const archived = await as(9,'2026')
  await archived.post('/api/auth/users').send({id:body.id,active:true,roles:invitation.roles}).expect(409)
})

test('Erişim süresi dolan oturum yenilenmeden kullanılamaz',async()=>{
  const client = await as(11)
  run('UPDATE auth_sessions SET expires_at=1 WHERE user_id=11')
  await client.get('/api/auth/profile').expect(401)
  await client.post('/api/auth/profile').send({name:'Değişiklik',avatar:4,bio:''}).expect(401)
})

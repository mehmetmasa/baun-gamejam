import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'

test('Üretim kurulumu HTTPS, yönetici çerezi, gizli dosya ve demo sınırlarını uygular',async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  const dir=mkdtempSync(join(tmpdir(),'ada-production-'))
  const env=process.env
  Object.assign(env,{
    NODE_ENV:'production',DEMO:'true',TRUST_PROXY:'1',DATABASE_PATH:join(dir,'live.sqlite'),
    PUBLIC_URL:'https://demo.example.test',ADMIN_EMAIL:'admin@example.test',
    ADMIN_PASSWORD:randomBytes(24).toString('base64url'),MAIL_SECRET:randomBytes(32).toString('hex')
  })
  const {app}=await import('../server/app.ts')
  const {bootstrapAdmin}=await import('../server/auth.ts')
  const {db}=await import('../server/base.ts')
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
  await bootstrapAdmin()
  await request(app).get('/api/session').expect(403)
  const client=request.agent(app).set('X-Forwarded-Proto','https').set('X-Requested-With','JamAdasi')
  const {body,headers}=await client.get('/api/session').expect(200)
  assert.equal(body.demo,false)
  assert.equal(body.user,null)
  assert.equal(body.events.length,1)
  assert.match(headers['cache-control'],/no-store/)
  assert.match(headers['content-security-policy'],/frame-ancestors 'none'/)
  assert.match(headers['strict-transport-security'],/max-age=/)
  await client.post('/api/auth/demo').send({id:9}).expect(404)
  const credentials={email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD}
  await client.post('/api/auth/login').set('Origin','https://other.example.test').send(credentials).expect(403)
  const login=await client.post('/api/auth/login').set('Origin',env.PUBLIC_URL!).send(credentials).expect(200)
  assert.equal(login.body.user.admin,true)
  const cookie=String(login.headers['set-cookie'])
  for(const flag of ['__Host-ada=', 'Secure','HttpOnly','SameSite=Lax'])assert.ok(cookie.includes(flag))
  for(const path of ['/server/base.ts','/package.json','/data/production.sqlite','/.env','/.git/config','/tests/auth.test.ts','/taslaklar.html']){
    await client.get(path).expect(404)
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get()!.integrity_check,'ok')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
})

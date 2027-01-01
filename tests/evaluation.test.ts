import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import request from 'supertest'
import {evaluationHashes, evaluationRoles} from '../server/evaluation.ts'

test('Değerlendirme kurulumu üç etkinlik, ayrı rol parolaları ve kapalı hızlı girişle çalışır',async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  const dir=mkdtempSync(join(tmpdir(),'ada-assessment-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const create=()=>spawnSync(process.execPath,['--import',import.meta.resolve('tsx'),resolve('scripts/evaluation.ts')],{cwd:dir,encoding:'utf8'})
  const result=create()
  assert.equal(result.status,0,result.stderr)
  const folder=join(dir,'data/evaluation-setup')
  const file=join(folder,'hesaplar.tsv')
  const accounts=readFileSync(file,'utf8').trim().split('\n').slice(1).map(row=>row.split('\t'))
  assert.equal(statSync(file).mode&0o777,0o600)
  assert.equal(accounts.length,evaluationRoles.length)
  assert.equal(new Set(accounts.map(r=>r[2])).size,accounts.length)
  assert(!accounts.some(r=>result.stdout.includes(r[2])))
  const config=readFileSync(join(folder,'bootstrap.env'),'utf8')
  const hashes=config.split('EVALUATION_HASHES=')[1].trim()
  assert.throws(()=>evaluationHashes(''),/hesaplar/)
  assert.throws(()=>evaluationHashes('e30'),/hesaplar/)
  assert(!accounts.some(r=>JSON.stringify(evaluationHashes(hashes)).includes(r[2])))
  Object.assign(process.env,{NODE_ENV:'production',JAM_MODE:'evaluation',EVALUATION_HASHES:hashes,
    DATABASE_PATH:join(dir,'evaluation.sqlite'),PUBLIC_URL:'https://demo.example.test',TRUST_PROXY:'1',
    STUDENT_DOMAINS:'ogr.balikesir.edu.tr',ADMIN_EMAIL:'admin@example.test',ADMIN_PASSWORD:randomBytes(24).toString('base64url'),
    MAIL_SECRET:randomBytes(32).toString('hex'),EVALUATION_DAYS:'21'})
  const beforeSeed=Date.now()
  const {app}=await import('../server/app.ts')
  const afterSeed=Date.now()
  const {db,one}=await import('../server/base.ts')
  const {bootstrapAdmin}=await import('../server/auth.ts')
  const {publicOrigin}=await import('../server/environment.ts')
  for(const s of ['http://test.invalid','https://test.invalid/?foo=1','https://u:p@test.invalid','https://test.invalid/sub']) {
    assert.throws(()=>publicOrigin(s),/PUBLIC_URL/)
  }
  await bootstrapAdmin()
  const client=request.agent(app).set('X-Forwarded-Proto','https').set('X-Requested-With','JamAdasi')
  const {body}=await client.get('/api/session').expect(200)
  assert.equal(body.demo,false)
  assert.equal(body.evaluation,true)
  assert.equal(body.events.length,3)
  assert.deepEqual(body.events.map((e:{phase:string})=>e.phase).sort(),['application','jam','results'])
  const winter=body.events.find((e:{id:string})=>e.id==='kis')
  const {jamStart,jamEnd}=winter.config
  const dayMs=86_400_000
  assert(jamStart>=beforeSeed-dayMs && jamStart<=afterSeed-dayMs)
  assert(jamEnd>=beforeSeed+21*dayMs && jamEnd<=afterSeed+21*dayMs)
  const homeModule='../pages/home.js'
  const {jamDuration}=await import(homeModule)
  assert.equal(jamDuration(jamStart,jamEnd),'22 gün')
  assert.equal(jamDuration(body.event.config.jamStart,body.event.config.jamEnd),'48 saat')
  const {body:program}=await client.get('/api/learn?event=kis').expect(200)
  assert.equal(program.lessons.length,5)
  for(const lesson of program.lessons){
    assert(lesson.finalized)
    assert(Date.parse(lesson.day+'T'+lesson.time+':00+03:00')+lesson.minutes*60_000 < jamStart)
  }
  const meeting=program.activities.find((item:{title:string})=>item.title==='İlk prototip turu')
  const meetingTime=Date.parse(meeting.day+'T'+meeting.time+':00+03:00')
  assert(meetingTime>jamStart && meetingTime<jamEnd)
  assert.equal(body.event.phase,'application')
  assert(Date.parse(body.event.deadline)>Date.now())
  await client.post('/api/auth/demo').send({id:9}).expect(404)
  await client.get('/data/evaluation-setup/hesaplar.tsv').expect(404)
  await client.post('/api/auth/register').send({email:'fake@example.test',name:'Örnek kişi'}).expect(422)
  assert.equal(one('SELECT COUNT(*) n FROM users WHERE admin=1')!.n,1)
  assert.equal(one('SELECT email FROM users WHERE admin=1')!.email,process.env.ADMIN_EMAIL)
  const roles=new Set()
  for (const [,email,password] of accounts) {
    const login=await client.post('/api/auth/login').send({email,password}).expect(200)
    assert.equal(login.body.user.admin,false)
    for(const role of login.body.user.roles)roles.add(role)
    if(login.body.user.id===18){
      const cookie=String(login.headers['set-cookie'][0]).split(';')[0]
      const mine=await client.get('/api/admission/mine').set('Cookie',cookie).expect(200)
      assert(mine.body.eligible && mine.body.open && !mine.body.application)
    }
  }
  assert.deepEqual([...roles].sort(),['aday','egitmen','juri','katilimci','organizator','yardimci'])
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  db.close()
  // An existing assessment DB can restart without provisioning secrets.
  const reopen=(mode:string)=>spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',
    "import './server/app.ts';import {db} from './server/base.ts';db.close()"],{
    encoding:'utf8',env:{...process.env,JAM_MODE:mode,EVALUATION_HASHES:''}})
  const restart=reopen('evaluation')
  assert.equal(restart.status,0,restart.stderr)
  assert.match(reopen('production').stderr,/DATABASE_PATH/)
  assert.notEqual(create().status,0)
})

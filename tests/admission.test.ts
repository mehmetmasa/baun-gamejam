import test from 'node:test'
import assert from 'node:assert/strict'
import { as } from './helper.ts'
import { samplePdf } from './pdf.ts'
import { githubProfile, expireInvitations } from '../server/admission.ts'
import { one, run } from '../server/base.ts'
import { deliverMail } from '../server/alerts-mail.ts'

const path='/api/admission'
const decision={status:'invited',reason:'Portfolyosu puan sıralamasını destekliyor.'}
const year='2027'
const status=(id:number)=>one('SELECT status FROM applications WHERE id=?',id)?.status

// Demo submissions stay testable even after the displayed example dates have passed.
test.before(()=>{
  run("UPDATE events SET deadline='2099-04-25',start='2099-05-10',end='2099-05-16' WHERE id=?",year)
})

async function student(num:number,track='programmer'){
  const agent=await as(0)
  const name='Test Öğrencisi '+num
  const email='basvuru'+num+'@ogr.balikesir.edu.tr'
  const {body:{link}}=await agent.post('/api/auth/register').send({name,email}).expect(200)
  const token=link.split('/').pop()
  const {body:{user}}=await agent.post('/api/auth/reset').send({token,password:'Sadece test 2027!'}).expect(200)
  const {body:{id:transcript}}=await agent.post('/api/files?kind=transcript')
    .attach('file',await samplePdf(),'transkript.pdf').expect(201)
  const data={name,student_no:String(2123456+num),phone:'05000000000',year:2,gpa:3.33,track,
    faculty:'Mühendislik Fakültesi',department:'Bilgisayar Mühendisliği',transcript}
  return {agent,user,data}
}

test('Başvuru yalnız doğrulanmış kullanıcı ve kendi belgesiyle gönderilir, mükerrer başvuru alınmaz', async()=>{
  const {agent,data}=await student(1)
  const other=await student(2)
  await (await as(0)).post(path+'/apply').send(data).expect(401)
  await agent.post(path+'/draft').send({step:1,data}).expect(200)
  assert.equal((await agent.get(path+'/mine')).body.draft.data.student_no,data.student_no)
  assert.equal((await other.agent.get(path+'/mine')).body.draft,null)
  await agent.post(path+'/apply').send({...data,transcript:other.data.transcript}).expect(404)
  await agent.post(path+'/apply').send({...data,portfolio:'javascript:alert(1)'}).expect(422)
  await agent.post(path+'/apply').send({...data,department:'Uydurma'}).expect(400)
  await agent.post(path+'/apply').send({...data,gpa:4.1}).expect(422)
  const results=await Promise.all([agent.post(path+'/apply').send(data),agent.post(path+'/apply').send(data)])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  await other.agent.post(path+'/apply').send({...other.data,student_no:data.student_no}).expect(409)
  const {body}=await agent.get(path+'/mine').expect(200)
  assert.equal(body.application.status,'sent')
  assert.equal(body.draft,null)
  assert.equal('reason' in body.application,false)
  const org=await as(8)
  const id=body.application.id
  await org.post(path+'/'+id+'/decision').send(decision).expect(409)
  await org.post(path+'/'+id+'/verify').send({verified:true}).expect(200)
  await org.post(path+'/'+id+'/review').send({ratings:[70,80,90]}).expect(200)
  await agent.post(path+'/update').send({...data,gpa:3.55}).expect(200)
  const updated=(await agent.get(path+'/mine')).body.application
  assert.equal(updated.verified,0)
  assert.equal(updated.revision,2)
  await org.post(path+'/'+id+'/verify').send({verified:true,revision:body.application.revision}).expect(409)
  await org.post(path+'/'+id+'/review').send({ratings:[70,80,90],revision:body.application.revision}).expect(409)
  await agent.post(path+'/update').send({...data,gpa:3.55,revision:body.application.revision}).expect(409)
  await org.post(path+'/'+id+'/verify').send({verified:true,revision:updated.revision}).expect(200)
  await org.post(path+'/'+id+'/decision').send({...decision,revision:body.application.revision}).expect(409)
  assert.equal(one('SELECT count(*) n FROM admission_reviews WHERE application_id=?',id)!.n,0)
  await agent.post(path+'/update?event=kis').send(data).expect(409)
})

test('Önceki ret ve sınıf öncelikleri uygulanır, özel notlar değerlendiren kişide kalır',async()=>{
  const org=await as(8), second=await as(14), applicant=await as(10)
  const {body:{application}}=await applicant.get(path+'/mine').expect(200)
  const url=path+'/'+application.id+'/review'
  await applicant.get(path+'/list').expect(403)
  await (await as(8,'kis')).post(url).send({ratings:[0,0,0]}).expect(404)
  const {body:rules}=await org.get(path+'/rules').expect(200)
  await org.post(path+'/rules').send({...rules,criteria:[{name:'Ölçüt',weight:99}]}).expect(422)
  await org.post(url).send({ratings:[80,80,80],note:'Gizli not A'}).expect(200)
  await second.post(url).send({ratings:[60,60,60],note:'Gizli not B'}).expect(200)
  const firstView=await org.get(path+'/list').query({search:'lale'}).expect(200)
  const a=firstView.body.rows[0]
  assert.equal(a.prior,true)
  assert.equal(a.reviews,2)
  assert.equal(a.score,70+rules.priorBonus+(rules.priorityYears.includes(a.year)?rules.classBonus:0))
  assert.equal(a.review.note,'Gizli not A')
  assert.doesNotMatch(firstView.text,/Gizli not B/)
  assert.doesNotMatch((await applicant.get(path+'/mine')).text,/Gizli not/)
  const csv=await org.get(path+'/export').query({search:'Lale'}).expect(200)
  assert.match(csv.text,/Lale Duru/)
  assert.doesNotMatch(csv.text,/Gizli not/)
  assert.equal((await org.get(path+'/list').query({search:'idil'})).body.total,1)
})

test('Son koltuk için eş zamanlı iki davet kotayı aşmaz, süresi dolan davet yedeğe geçer',async()=>{
  const candidates=await Promise.all([student(3,'designer'),student(4,'designer')])
  const org=await as(8)
  const ids:number[]=[]
  for(const {agent,data} of candidates){
    await agent.post(path+'/apply').send(data).expect(200)
    const {body:{application}}=await agent.get(path+'/mine')
    ids.push(application.id)
    await org.post(path+'/'+application.id+'/verify').send({verified:true}).expect(200)
  }
  run("UPDATE events SET config=json_set(config,'$.quotaDesigner',3) WHERE id=?",year)
  const attempts=await Promise.all(ids.map(id=>org.post(path+'/'+id+'/decision').send(decision)))
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
  const first=attempts.findIndex(r=>r.status===200), wait=1-first
  assert.equal(status(ids[first]),'invited')
  assert.equal(status(ids[wait]),'sent')
  await org.post(path+'/'+ids[wait]+'/decision').send({...decision,status:'waitlist'}).expect(200)
  assert.equal((await candidates[wait].agent.get(path+'/mine')).body.application.waitlistNumber,1)
  run('UPDATE applications SET expires_at=? WHERE id=?',Date.now()-1,ids[first])
  await candidates[first].agent.post(path+'/reply').send({accept:true}).expect(409)
  assert.equal(status(ids[first]),'expired')
  assert.equal(one('SELECT 1 FROM admission_memberships WHERE application_id=?',ids[first]),undefined)
  await candidates[first].agent.post(path+'/invitation').send({token:'x'.repeat(43)}).expect(410)
  assert.equal(status(ids[wait]),'invited')
  expireInvitations()
  const {agent,user}=candidates[wait]
  // Password rotation revokes the mailed token, but the owner can still use the dashboard.
  await agent.post('/api/auth/password').send({current:'Sadece test 2027!',password:'Yeni test şifresi 2027!'}).expect(200)
  assert.equal(one('SELECT activation_hash FROM admission_memberships WHERE application_id=?',ids[wait])?.activation_hash,null)
  await agent.post(path+'/reply').send({accept:true}).expect(200)
  await agent.post(path+'/reply').send({accept:true}).expect(409)
  assert.equal(status(ids[wait]),'accepted')
  assert.ok(one('SELECT activated_at FROM admission_memberships WHERE application_id=? AND activation_hash IS NULL',ids[wait])?.activated_at)
  assert.ok(one("SELECT 1 FROM roles WHERE event_id=? AND user_id=? AND role='katilimci'",year,user.id))
  assert.ok(one("SELECT 1 FROM mail_outbox WHERE event_id=? AND user_id=? AND subject LIKE '%kabul%'",year,user.id))
  assert.equal(one("SELECT count(*) n FROM applications WHERE event_id=? AND track='designer' AND status IN ('invited','accepted')",year)!.n,3)
})

test('Kabulde etkinliğe özel tek kullanımlık bağlantı doğrulanır, hesabı yalnız başvuru sahibi etkinleştirir',async()=>{
  const {agent,user,data}=await student(15)
  const organizer=await as(8)
  await agent.post(path+'/apply').send(data).expect(200)
  const {body:{application}}=await agent.get(path+'/mine').expect(200)
  const id=application.id
  await organizer.post(path+'/'+id+'/verify').send({verified:true}).expect(200)
  const admin=await as(9)
  const setRoles=(roles:string[])=>admin.post('/api/auth/users').send({id:user.id,active:true,roles}).expect(200)
  await setRoles([])
  await organizer.post(path+'/'+id+'/decision').send(decision).expect(409)
  await setRoles(['aday'])
  await organizer.post(path+'/'+id+'/decision').send(decision).expect(200)
  const stored=one('SELECT * FROM admission_memberships WHERE application_id=?',id)!
  assert.ok(stored.activation_hash)
  assert.equal(stored.activated_at,null)
  const job=one("SELECT * FROM mail_outbox WHERE user_id=? AND subject LIKE '%kabul%'",user.id)!
  assert.equal(job.private,1)
  const {body:before}=await agent.get('/api/session').expect(200)
  assert.deepEqual(before.user.roles,['aday'])
  // Requesting a password reset must not delete an unsent camp invitation.
  await agent.post('/api/auth/forgot').send({email:user.email}).expect(200)
  const messages:string[]=[]
  await deliverMail(async letter=>{if(letter.to===user.email)messages.push(letter.text)})
  const links=messages.filter(text=>text.includes('#/durum/davet/'))
  assert.equal(links.length,1)
  const url=new URL(links[0].trim().split('\n').at(-1)!)
  assert.equal(url.searchParams.get('event'),year)
  const token=url.hash.split('/').at(-1)!
  assert.equal(token.length,43)
  assert.ok(!JSON.stringify({job,stored}).includes(token))
  for(const [client,route] of [[agent,'/api/alerts'],[agent,path+'/mine'],[organizer,path+'/list'],[organizer,'/api/alerts/manage']] as const){
    const result=await client.get(route).expect(200)
    assert.ok(!result.text.includes(token) && !result.text.includes(stored.activation_hash))
  }
  await (await as(0)).post(path+'/invitation').send({token}).expect(401)
  await (await as(10)).post(path+'/invitation').send({token}).expect(410)
  await agent.post(path+'/invitation?event=kis').send({token}).expect(410)
  await agent.post(path+'/reply').send({accept:true,token:'a'.repeat(43)}).expect(410)
  await setRoles([])
  await agent.post(path+'/reply').send({accept:true,token}).expect(403)
  await setRoles(['aday'])
  await agent.post(path+'/invitation').send({token}).expect(200)
  assert.equal(status(id),'invited')
  const confirmations=await Promise.all([0,1].map(()=>agent.post(path+'/reply').send({accept:true,token})))
  assert.deepEqual(confirmations.map(result=>result.status).sort(),[200,410])
  await agent.post(path+'/invitation').send({token}).expect(410)
  const {body:after}=await agent.get('/api/session').expect(200)
  assert.equal(after.user.id,user.id)
  assert.deepEqual(after.user.roles,['katilimci'])
  assert.equal(one('SELECT count(*) n FROM users WHERE email=?',user.email)?.n,1)
  assert.equal(one('SELECT activation_hash FROM admission_memberships WHERE application_id=?',id)?.activation_hash,null)
})

test('GitHub kesintisi başvuruyu ve kayıtlı puanları etkilemez',async()=>{
  const url='https://github.com/ornek'
  const unavailable=await githubProfile(url,async()=>{throw new Error('test timeout')})
  assert.equal(unavailable.available,false)
  const profile=await githubProfile(url,async input=>{
    assert.equal(input,'https://api.github.com/users/ornek')
    return Response.json({public_repos:8,followers:20})
  })
  assert.equal(profile.repos,8)
  assert.equal((await githubProfile('http://127.0.0.1:8080',async()=>assert.fail())).available,false)
})

test('Zorunlu ek alan, otomatik puan sırası, ret sonrası yedek daveti ve son başvuru tarihi',async()=>{
  const org=await as(8)
  const {body:rules}=await org.get(path+'/rules').expect(200)
  const updated={...rules,fields:[{label:'İlk geliştirdiğin oyun',required:true}],requiredFields:['motivation','portfolio']}
  await org.post(path+'/rules').send({...updated,requiredFields:['password']}).expect(422)
  await org.post(path+'/rules').send(updated).expect(200)
  assert.deepEqual((await (await as(8,'kis')).get(path+'/rules')).body.requiredFields,[])
  const [low,high]=await Promise.all([student(5),student(6)])
  const ids:number[]=[]
  for(const [index,{agent,data}] of [low,high].entries()){
    const form={...data,motivation:'Yeni bir oyun geliştirmek.',portfolio:'https://example.test/oyun',extras:['Bir bilmecenin peşinde']}
    await agent.post(path+'/apply').send({...form,extras:[' ']}).expect(400)
    await agent.post(path+'/apply').send({...form,motivation:' '}).expect(400)
    await agent.post(path+'/apply').send({...form,portfolio:''}).expect(400)
    await agent.post(path+'/apply').send(form).expect(200)
    const {body:{application}}=await agent.get(path+'/mine').expect(200)
    ids.push(application.id)
    await org.post(path+'/'+application.id+'/verify').send({verified:true}).expect(200)
    const ratings=rules.criteria.map(()=>index?95:45)
    await org.post(path+'/'+application.id+'/review').send({ratings}).expect(200)
  }
  const occupied=one("SELECT count(*) n FROM applications WHERE event_id=? AND track='programmer' AND status IN ('invited','accepted')",year)!.n
  run("UPDATE events SET config=json_set(config,'$.quotaProgrammer',?) WHERE id=?",occupied+1,year)
  const {body:result}=await org.post(path+'/rank').send({}).expect(200)
  assert.deepEqual(result,{invited:1,waitlisted:1})
  assert.equal(status(ids[0]),'waitlist')
  assert.equal(status(ids[1]),'invited')
  await high.agent.post(path+'/reply').send({accept:false}).expect(200)
  assert.equal(status(ids[1]),'declined')
  assert.equal(one('SELECT 1 FROM admission_memberships WHERE application_id=?',ids[1]),undefined)
  assert.equal(status(ids[0]),'invited')
  run("UPDATE events SET deadline='2001-01-01' WHERE id=?",year)
  const late=await student(7)
  const {body:mine}=await late.agent.get(path+'/mine').expect(200)
  assert.equal(mine.open,false)
  await late.agent.post(path+'/apply').send({...late.data,extras:['Oyun']}).expect(409)
})

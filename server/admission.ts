import { z } from 'zod'
import { createHash, randomBytes } from 'node:crypto'
import type { Request, Router } from 'express'
import { all, audit, check, event, one, run, tx, notify, requireRole, type EventRow } from './base.ts'
import { studentEmail } from './auth.ts'
import { cancelActivationMail } from './alerts-mail.ts'
import { assertFile } from './files.ts'
import {
  applicationSchema, candidateAccess, capacity, getRules, migrate, ranked, ruleSchema, saveEntry, seedEntries,
  statuses, submissionRevision, updateRules, type Candidate, type Ranked
} from './admission-store.ts'

export const seed = seedEntries

function open(e:EventRow){
  return e.state==='published' && e.phase==='application' &&
    Date.now() <= Date.parse(e.deadline+'T23:59:59.999+03:00')
}
function eligible(req:Request){
  return !!req.user && studentEmail(req.user.email,req.user.id) &&
    !!one('SELECT 1 FROM users WHERE id=? AND verified=1 AND active=1',req.user.id)
}
function applicant(req:Request){
  const user=requireRole(req)
  check(eligible(req),403,'Doğrulanmış BAÜN öğrenci e-posta adresinle giriş yap.')
  check(!user.roles.includes('katilimci'),409,'Bu etkinliğin katılımcısısın.')
  check(open(event(req)),409,'Bu etkinlik şu anda başvuru almıyor.')
  return user
}

type ApplicantRecord=Candidate & {candidate_access:number}
const canReceive=(row:ApplicantRecord)=>!!row.verified && !!row.candidate_access && studentEmail(row.email,row.user_id)

function own(req:Request) {
  if(!req.user) return null
  const row=one(`SELECT a.*,u.email FROM applications a JOIN users u ON a.user_id=u.id WHERE a.event_id=? AND a.user_id=?`,
    req.eventId,req.user.id)
  if(!row) return null
  const {reason,...app}=row
  let waitlistNumber=null
  if(row.status==='waitlist'){
    const queue=ranked(req.eventId,0,{status:'waitlist',track:row.track},false).rows
    const n=queue.filter(canReceive).findIndex(a=>a.id===row.id)
    if(n>=0) waitlistNumber=n+1
  }
  return {...app,extras:JSON.parse(row.extras),waitlistNumber}
}

function find(req:Request){
  const reviewer=requireRole(req,'organizator')
  const id=z.coerce.number().int().positive().parse(req.params.id)
  const app=one<ApplicantRecord>(`SELECT a.*,u.email,${candidateAccess} FROM applications a JOIN users u ON u.id=a.user_id
    WHERE a.event_id=? AND a.id=?`,req.eventId,id)
  check(app,404,'Başvuru bulunamadı.')
  check(app.user_id!==reviewer.id,403,'Kendi başvurunu değerlendiremezsin.')
  return app
}
function editable(req:Request,revision:number){
  const app=find(req)
  check(['sent','waitlist'].includes(app.status),409,'Bu başvuru için karar verilmiş.')
  check(app.revision===revision,409,'Aday başvurusunu güncelledi. Listeyi yenileyip son belgeyi ve yanıtları yeniden incele.')
  return app
}

const activationToken=z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const digest=(token:string)=>createHash('sha256').update(token).digest('hex')

// The applicant already has a verified identity. Their participation account
// is scoped to the application, and carries no permissions until consent.
function invite(e:EventRow,app:ApplicantRecord,reason:string){
  check(app.verified===1,409,'Önce öğrenci durumunu doğrula.')
  check(canReceive(app),409,'Öğrencinin bu etkinlikte etkin bir aday hesabı yok.')
  const space=capacity(e).find(c=>c.track===app.track)!
  check(space.used<space.total,409,'Bu alandaki kontenjan dolu.')
  const now=Date.now(), expires=now+JSON.parse(e.config).replyHours*3600000
  const changed=run(`UPDATE applications SET status='invited',reason=?,expires_at=?
    WHERE id=? AND event_id=? AND status IN ('sent','waitlist')`,reason,expires,app.id,e.id)
  check(changed.changes===1,409,'Başvuru durumu değişti. Listeyi yenile.')
  const token=randomBytes(32).toString('base64url')
  run('INSERT INTO admission_memberships(application_id,activation_hash,created_at) VALUES (?,?,?)',
    app.id,digest(token),now)
  const site=(process.env.PUBLIC_URL || 'http://127.0.0.1:4173').replace(/\/+$/,'')
  const activationLink=site+'/?event='+encodeURIComponent(e.id)+'#/durum/davet/'+token
  const when=new Date(expires).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})
  notify(e.id,app.user_id,'Kampa kabul edildin',e.name+' etkinliğine davetlisin. '+when+' (Türkiye saati) öncesinde Başvuru durumum sayfasından yanıt ver. Onayladığında katılımcı hesabın etkinleşecek.',
    {category:'invitation',expiresAt:expires,activationLink})
}

function decide(e:EventRow,app:ApplicantRecord,status:'waitlist'|'rejected',reason:string){
  if(status==='waitlist') check(canReceive(app),409,'Yedek liste için doğrulanmış ve etkin bir aday hesabı gerekiyor.')
  run('UPDATE applications SET status=?,reason=? WHERE id=? AND event_id=?',status,reason,app.id,e.id)
  notify(e.id,app.user_id,'Başvurun değerlendirildi',e.name+(status==='waitlist'?' için yedek listedesin. Sıranı başvuru ekranından takip edebilirsin.':' için bu kez yer ayıramadık.'))
}

function promote(e:EventRow,track:Candidate['track']){
  if(e.state!=='published' || e.phase==='results') return
  const next=ranked(e.id,0,{status:'waitlist',track},false).rows.find(canReceive)
  if(next) invite(e,next,'Boşalan kontenjan için yedek sırasından davet')
}

// Every change to a seat and the corresponding outbox entry share one write
// transaction. Stale invitations must be committed even if the next reply fails.
export function expireInvitations(){
  const due=all(`SELECT a.id,a.user_id,a.track,a.event_id FROM applications a JOIN events e ON e.id=a.event_id
    WHERE a.status='invited' AND a.expires_at<=? AND e.state='published'`,Date.now())
  for(const a of due) tx(()=>{
    const e=one<EventRow>("SELECT * FROM events WHERE id=? AND state='published'",a.event_id)
    if(!e) return
    const changed=run("UPDATE applications SET status='expired' WHERE id=? AND status='invited' AND expires_at<=?",a.id,Date.now())
    if(changed.changes===0) return
    run('DELETE FROM admission_memberships WHERE application_id=? AND activated_at IS NULL',a.id)
    cancelActivationMail(e.id,a.user_id)
    notify(e.id,a.user_id,'Davet süresi sona erdi',e.name+' için yanıt süren doldu.')
    promote(e,a.track)
  })
}

function pending(req:Request,token?:string){
  const user=requireRole(req)
  const app=one<Candidate & {activation_hash:string|null}>(`
    SELECT a.*,m.activation_hash FROM applications a JOIN admission_memberships m ON m.application_id=a.id
    JOIN events e ON e.id=a.event_id
    WHERE a.event_id=? AND a.user_id=? AND a.status='invited' AND a.verified=1 AND a.expires_at>?
      AND m.activated_at IS NULL AND e.state='published' AND e.phase<>'results'`,req.eventId,user.id,Date.now())
  if(token!==undefined) check(app?.activation_hash===digest(token),410,'Davet bağlantısı geçersiz veya süresi dolmuş.')
  check(app,409,'Yanıt bekleyen geçerli bir davetin yok.')
  check(user.roles.includes('aday') && eligible(req),403,'Başvurunu yaptığın doğrulanmış öğrenci hesabıyla giriş yap.')
  return app
}

function reply(req:Request){
  const user=requireRole(req)
  const {accept,token}=z.strictObject({accept:z.boolean(),token:activationToken.optional()}).parse(req.body)
  expireInvitations()
  tx(()=>{
    const e=event(req)
    const app=pending(req,token)
    run('UPDATE applications SET status=? WHERE event_id=? AND id=?',accept?'accepted':'declined',e.id,app.id)
    cancelActivationMail(e.id,user.id)
    if(accept){
      run('UPDATE admission_memberships SET activation_hash=NULL, activated_at=? WHERE application_id=?',Date.now(),app.id)
      run("INSERT OR IGNORE INTO roles(event_id,user_id,role) VALUES (?,?,'katilimci')",e.id,user.id)
      run("DELETE FROM roles WHERE event_id=? AND user_id=? AND role='aday'",e.id,user.id)
    }else{
      run('DELETE FROM admission_memberships WHERE application_id=?',app.id)
      promote(e,app.track)
    }
    notify(e.id,user.id,'Davet yanıtın kaydedildi',e.name+(accept?' için katılımın kesinleşti. Katılımcı panelini açabilirsin.':' davetini reddettin.'))
    audit(req,accept?'admission.accept':'admission.decline',String(app.id))
  })
}

function rank(req:Request){
  const user=requireRole(req,'organizator')
  expireInvitations()
  return tx(()=>{
    const e=event(req)
    check(e.state==='published' && e.phase!=='results',409,'Bu etkinliğin kabul dönemi kapalı.')
    let invited=0,waitlisted=0
    const spaces=capacity(e)
    const reason='Doğrulanmış ve puanlanmış başvuruların kontenjana göre sıralanması'
    for(const a of ranked(e.id,0,{},false).rows){
      if(a.user_id===user.id || !a.reviews || !['sent','waitlist'].includes(a.status) || !canReceive(a)) continue
      const space=spaces.find(c=>c.track===a.track)!
      if(space.used<space.total) {
        invite(e,a,reason)
        space.used++
        invited++
      }else if(a.status!=='waitlist'){
        decide(e,a,'waitlist',reason)
        waitlisted++
      }
    }
    audit(req,'admission.rank',JSON.stringify({invited,waitlisted}))
    return {invited,waitlisted}
  })
}

function csv(rows:Ranked[]){
  const cell=(value:unknown)=>{
    const str=String(value??'').replace(/[\r\n]/g,' ').replace(/"/g,'""')
    return '"'+(/^[\s]*[=+@-]/.test(str)?"'":'')+str+'"'
  }
  const labels={accepted:'Kesin kayıt',invited:'Asil',waitlist:'Yedek',sent:'İncelemede',rejected:'Ret',declined:'Katılmıyor',expired:'Süresi dolmuş'}
  const lines=rows.map(a=>[a.id,a.name,a.email,a.faculty,a.department,a.year,a.track==='designer'?'Tasarımcı':'Programcı',labels[a.status],a.score,a.reviews])
  return '\uFEFF'+[['Başvuru','Ad soyad','E-posta','Fakülte','Bölüm','Sınıf','Alan','Durum','Puan','Değerlendirme'],...lines]
    .map(line=>line.map(cell).join(';')).join('\r\n')
}

export async function githubProfile(url:string,request=fetch) {
  const match=/^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/?$/.exec(url)
  if(!match) return {available:false,message:'Başvuruda GitHub profili yok.'}
  try {
    const response=await request('https://api.github.com/users/'+match[1],{
      headers:{Accept:'application/vnd.github+json','User-Agent':'Jam-Adasi'},redirect:'error',signal:AbortSignal.timeout(3000)
    })
    if(response.ok){
      const data=z.object({public_repos:z.int().nonnegative(),followers:z.int().nonnegative()}).parse(await response.json())
      return {available:true,handle:match[1],repos:data.public_repos,followers:data.followers,message:'Herkese açık GitHub profili'}
    }
  } catch { /* A third-party outage cannot change the application or its score. */ }
  return {available:false,message:'GitHub verilerine şu an ulaşılamıyor. Profil bağlantısıyla incelemeye devam edebilirsin.'}
}

export function install(router:Router) {
  migrate()
  router.get('/admission/mine',(req,res)=>{
    const draft=req.user && one('SELECT data FROM admission_drafts WHERE event_id=? AND user_id=?',req.eventId,req.user.id)
    res.json({application:own(req),draft:draft?JSON.parse(draft.data):null,rules:getRules(req.eventId),open:open(event(req)),eligible:eligible(req)})
  })
  router.post('/admission/draft',(req,res)=>{
    const user=applicant(req)
    check(!own(req),409,'Gönderilmiş bir başvurun var.')
    if(req.body?.clear===true) run('DELETE FROM admission_drafts WHERE event_id=? AND user_id=?',req.eventId,user.id)
    else {
      const field=z.union([z.string().max(2000),z.number(),z.array(z.string().max(1000)).max(12),z.null()])
      const input=z.strictObject({step:z.int().min(0).max(2),data:z.record(z.string().max(64),field)}).parse(req.body)
      const data=JSON.stringify(input)
      check(data.length<32000,413,'Taslak çok büyük.')
      run(`INSERT INTO admission_drafts VALUES (?,?,?,?) ON CONFLICT(event_id,user_id)
        DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at`,req.eventId,user.id,data,Date.now())
    }
    res.json({ok:true})
  })
  for(const action of ['apply','update']) router.post('/admission/'+action,(req,res)=>{
    const user=applicant(req)
    const input=applicationSchema.parse(req.body)
    tx(()=>{
      assertFile(req,input.transcript,'transcript')
      const id=saveEntry(req.eventId,user.id,input,action==='update')
      notify(req.eventId,user.id,action==='apply'?'Başvurun alındı':'Başvurun güncellendi',
        event(req).name+' için '+id+' numaralı başvurunu Başvuru durumum sayfasından takip edebilirsin.',{category:'application'})
      audit(req,'admission.'+action,String(id))
    })
    res.json({ok:true})
  })
  router.post('/admission/invitation',(req,res)=>{
    const {token}=z.strictObject({token:activationToken}).parse(req.body)
    pending(req,token)
    res.json({ok:true})
  })
  router.post('/admission/reply',(req,res)=>{
    reply(req)
    res.json({ok:true})
  })
  router.get('/admission/list',(req,res)=>{
    const reviewer=requireRole(req,'organizator')
    const counts=Object.fromEntries(statuses.map(s=>[s,0]))
    for(const r of all('SELECT status,count(*) n FROM applications WHERE event_id=? GROUP BY status',req.eventId)) counts[r.status]=r.n
    res.json({...ranked(req.eventId,reviewer.id,req.query),capacity:capacity(event(req)),counts})
  })
  router.get('/admission/export',(req,res)=>{
    const reviewer=requireRole(req,'organizator')
    const rows=ranked(req.eventId,reviewer.id,req.query,false).rows
    audit(req,'admission.export',String(rows.length))
    res.attachment('basvurular.csv').type('text/csv').send(csv(rows))
  })
  router.get('/admission/rules',(req,res)=>{
    requireRole(req,'organizator')
    res.json(getRules(req.eventId))
  })
  router.post('/admission/rules',(req,res)=>{
    requireRole(req,'organizator')
    const rules=ruleSchema.parse(req.body)
    tx(()=>{
      updateRules(req.eventId,rules)
      audit(req,'admission.rules')
    })
    res.json({ok:true})
  })
  router.post('/admission/rank',(req,res)=>{res.json(rank(req))})
  router.get('/admission/:id/github',async (req,res)=>{
    const app=find(req)
    res.json(await githubProfile(app.github))
  })
  router.post('/admission/:id/verify',(req,res)=>{
    const {verified,revision}=z.strictObject({verified:z.boolean(),revision:submissionRevision}).parse(req.body)
    tx(()=>{
      const a=editable(req,revision)
      check(!verified || a.transcript,409,'İncelenecek transkript bulunamadı.')
      run("UPDATE applications SET verified=?,status=CASE WHEN ?=0 THEN 'sent' ELSE status END WHERE id=? AND event_id=?",
        Number(verified),Number(verified),a.id,req.eventId)
      audit(req,verified?'admission.verify':'admission.unverify',String(a.id))
    })
    res.json({ok:true})
  })
  router.post('/admission/:id/review',(req,res)=>{
    const user=requireRole(req,'organizator')
    const {ratings,note,revision}=z.strictObject({ratings:z.array(z.number().min(0).max(100)).min(1).max(12),note:z.string().trim().max(2000).default(''),revision:submissionRevision}).parse(req.body)
    tx(()=>{
      const a=editable(req,revision)
      const {criteria}=getRules(req.eventId)
      check(ratings.length===criteria.length,400,'Her ölçüt için bir puan gir.')
      const score=Math.min(100,ratings.reduce((sum,n,i)=>sum+n*criteria[i].weight/100,0))
      run(`INSERT INTO admission_reviews VALUES (?,?,?,?,?,?) ON CONFLICT(application_id,reviewer)
        DO UPDATE SET ratings=excluded.ratings,score=excluded.score,note=excluded.note,updated_at=excluded.updated_at`,
        a.id,user.id,JSON.stringify(ratings),score,note,Date.now())
      audit(req,'admission.review',String(a.id))
    })
    res.json({ok:true})
  })
  router.post('/admission/:id/decision',(req,res)=>{
    requireRole(req,'organizator')
    const {status,reason,revision}=z.strictObject({status:z.enum(['invited','waitlist','rejected']),reason:z.string().trim().min(3).max(500),revision:submissionRevision}).parse(req.body)
    expireInvitations()
    tx(()=>{
      const e=event(req)
      check(e.state==='published' && e.phase!=='results',409,'Bu etkinliğin kabul dönemi kapalı.')
      const a=editable(req,revision)
      if(status==='invited') invite(e,a,reason)
      else decide(e,a,status,reason)
      audit(req,'admission.'+status,String(a.id))
    })
    res.json({ok:true})
  })
}

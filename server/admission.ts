import { z } from 'zod'
import type { Request, Router } from 'express'
import { all, audit, check, event, one, run, tx, notify, requireRole, type EventRow } from './base.ts'
import { studentEmail } from './auth.ts'
import { assertFile } from './files.ts'
import {
  applicationSchema, capacity, getRules, migrate, ranked, ruleSchema, saveEntry, seedEntries,
  statuses, updateRules, type Candidate, type Ranked
} from './admission-store.ts'

export const seed = seedEntries

function open(e:EventRow){
  return e.state==='published' && e.phase==='application' &&
    Date.now() <= Date.parse(e.deadline+'T23:59:59.999+03:00')
}
function eligible(req:Request){
  return !!req.user && studentEmail(req.user.email) &&
    !!one('SELECT 1 FROM users WHERE id=? AND verified=1 AND active=1',req.user.id)
}
function applicant(req:Request){
  const user=requireRole(req)
  check(eligible(req),403,'Doğrulanmış BAÜN öğrenci e-posta adresinle giriş yap.')
  check(!user.roles.includes('katilimci'),409,'Bu etkinliğin katılımcısısın.')
  check(open(event(req)),409,'Bu etkinlik şu anda başvuru almıyor.')
  return user
}

function own(req:Request) {
  if(!req.user) return null
  const row=one(`SELECT a.*,u.email FROM applications a JOIN users u ON a.user_id=u.id WHERE a.event_id=? AND a.user_id=?`,
    req.eventId,req.user.id)
  if(!row) return null
  const {reason,...app}=row
  let waitlistNumber=null
  if(row.status==='waitlist'){
    const queue=ranked(req.eventId,0,{status:'waitlist',track:row.track},false).rows
    const n=queue.filter(a=>a.verified && a.active).findIndex(a=>a.id===row.id)
    if(n>=0) waitlistNumber=n+1
  }
  return {...app,extras:JSON.parse(row.extras),waitlistNumber}
}

function find(req:Request){
  const reviewer=requireRole(req,'organizator')
  const id=z.coerce.number().int().positive().parse(req.params.id)
  const app=one<Candidate>('SELECT * FROM applications WHERE event_id=? AND id=?',req.eventId,id)
  check(app,404,'Başvuru bulunamadı.')
  check(app.user_id!==reviewer.id,403,'Kendi başvurunu değerlendiremezsin.')
  return app
}
function editable(req:Request){
  const app=find(req)
  check(['sent','waitlist'].includes(app.status),409,'Bu başvuru için karar verilmiş.')
  return app
}

function invite(e:EventRow,app:Candidate,reason:string){
  check(app.verified===1,409,'Önce öğrenci durumunu doğrula.')
  check(one('SELECT 1 FROM users WHERE id=? AND active=1 AND verified=1',app.user_id),409,'Başvuru hesabı etkin değil.')
  const space=capacity(e).find(c=>c.track===app.track)!
  check(space.used<space.total,409,'Bu alandaki kontenjan dolu.')
  const expires=Date.now()+JSON.parse(e.config).replyHours*3600000
  const changed=run(`UPDATE applications SET status='invited',reason=?,expires_at=?
    WHERE id=? AND event_id=? AND status IN ('sent','waitlist')`,reason,expires,app.id,e.id)
  check(changed.changes===1,409,'Başvuru durumu değişti. Listeyi yenile.')
  const when=new Date(expires).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})
  notify(e.id,app.user_id,'Kampa kabul edildin',e.name+' etkinliğine davetlisin. '+when+' (Türkiye saati) öncesinde Başvuru durumum sayfasından yanıt ver.',{category:'invitation',expiresAt:expires})
}

function decide(e:EventRow,app:Candidate,status:'waitlist'|'rejected',reason:string){
  if(status==='waitlist') check(app.verified,409,'Önce öğrenci durumunu doğrula.')
  run('UPDATE applications SET status=?,reason=? WHERE id=? AND event_id=?',status,reason,app.id,e.id)
  notify(e.id,app.user_id,'Başvurun değerlendirildi',e.name+(status==='waitlist'?' için yedek listedesin. Sıranı başvuru ekranından takip edebilirsin.':' için bu kez yer ayıramadık.'))
}

function promote(e:EventRow,track:Candidate['track']){
  if(e.state!=='published' || e.phase==='results') return
  const next=ranked(e.id,0,{status:'waitlist',track},false).rows.find(a=>a.verified && a.active)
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
    notify(e.id,a.user_id,'Davet süresi sona erdi',e.name+' için yanıt süren doldu.')
    promote(e,a.track)
  })
}

function reply(req:Request){
  const user=requireRole(req)
  const {accept}=z.strictObject({accept:z.boolean()}).parse(req.body)
  expireInvitations()
  tx(()=>{
    const e=event(req)
    const app=one<Candidate>("SELECT * FROM applications WHERE event_id=? AND user_id=? AND status='invited'",e.id,user.id)
    check(app && app.expires_at && Date.now()<app.expires_at && e.state==='published',409,'Yanıt bekleyen geçerli bir davetin yok.')
    run('UPDATE applications SET status=? WHERE event_id=? AND id=?',accept?'accepted':'declined',e.id,app.id)
    if(accept){
      run("INSERT OR IGNORE INTO roles(event_id,user_id,role) VALUES (?,?,'katilimci')",e.id,user.id)
      run("DELETE FROM roles WHERE event_id=? AND user_id=? AND role='aday'",e.id,user.id)
    }else promote(e,app.track)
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
      if(a.user_id===user.id || !a.active || !a.verified || !a.reviews || !['sent','waitlist'].includes(a.status)) continue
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
    const {verified}=z.strictObject({verified:z.boolean()}).parse(req.body)
    tx(()=>{
      const a=editable(req)
      check(!verified || a.transcript,409,'İncelenecek transkript bulunamadı.')
      run("UPDATE applications SET verified=?,status=CASE WHEN ?=0 THEN 'sent' ELSE status END WHERE id=? AND event_id=?",
        Number(verified),Number(verified),a.id,req.eventId)
      audit(req,verified?'admission.verify':'admission.unverify',String(a.id))
    })
    res.json({ok:true})
  })
  router.post('/admission/:id/review',(req,res)=>{
    const user=requireRole(req,'organizator')
    const {ratings,note}=z.strictObject({ratings:z.array(z.number().min(0).max(100)).min(1).max(12),note:z.string().trim().max(2000).default('')}).parse(req.body)
    tx(()=>{
      const a=editable(req)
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
    const {status,reason}=z.strictObject({status:z.enum(['invited','waitlist','rejected']),reason:z.string().trim().min(3).max(500)}).parse(req.body)
    expireInvitations()
    tx(()=>{
      const e=event(req)
      check(e.state==='published' && e.phase!=='results',409,'Bu etkinliğin kabul dönemi kapalı.')
      const a=editable(req)
      if(status==='invited') invite(e,a,reason)
      else decide(e,a,status,reason)
      audit(req,'admission.'+status,String(a.id))
    })
    res.json({ok:true})
  })
}

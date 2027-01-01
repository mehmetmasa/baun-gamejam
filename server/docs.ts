import { randomBytes } from 'node:crypto'
import type { Router } from 'express'
import { z } from 'zod'
import { all, audit, check, db, event, notify, one, requireRole, run, tx, type EventRow } from './base.ts'
import { attendanceSummaries } from './learn.ts'
import { juryProgress, publicResults } from './games.ts'
import { certificatePdf } from './certificate-pdf.ts'

const titles = {
  katilimci: 'Katılım Belgesi', egitmen: 'Eğitmen Belgesi',
  yardimci: 'Yardımcı Eğitmen Belgesi', juri: 'Jüri Belgesi', odul: 'Ödül Belgesi',
}
type Kind = keyof typeof titles
type Target = {user_id:number, name:string, role:Kind, award:string}
type Candidate = Target & {eligible:boolean, detail:string}
const originals: Record<Kind, string> = {
  katilimci: 'Kampın eğitim programını başarıyla tamamlayarak bu belgeyi almaya hak kazanmıştır.',
  egitmen: 'Eğitmen olarak atölyeleri yürütmüş, bilgi ve deneyimlerini katılımcılarla paylaşmıştır.',
  yardimci: 'Yardımcı eğitmen olarak atölyelerde katılımcılara rehberlik etmiştir.',
  juri: 'Jüri üyesi olarak oyunları değerlendirmiş ve takımlara geri bildirim sağlamıştır.',
  odul: 'Game Jam yarışmasında takımıyla birlikte bu ödüle layık görülmüştür.',
}
const template = z.string().trim().min(5).max(220).regex(/^[^\x00-\x1f\x7f]+$/u)
const completion = z.int().min(1).max(100).default(100)
const preference = z.object({
  minimum: z.number().int().min(0).max(100).nullable(),
  instructorMinimum:completion, assistantMinimum:completion, juryMinimum:completion,
  automatic: z.boolean(),
  templates: z.object({katilimci:template, egitmen:template, yardimci:template, juri:template, odul:template}).strict(),
}).strict()
type Preferences=z.infer<typeof preference>
function preferences(id:string):Preferences {
  const row=one('SELECT * FROM certificate_settings WHERE event_id=?',id)
  return row ? {minimum:row.minimum,automatic:!!row.automatic,templates:JSON.parse(row.templates),
    instructorMinimum:row.instructor_minimum,assistantMinimum:row.assistant_minimum,juryMinimum:row.jury_minimum}
    : {minimum:null,automatic:true,templates:originals,instructorMinimum:100,assistantMinimum:100,juryMinimum:100}
}

function evaluate(id:string,prefs:Preferences):Candidate[] {
  const results=publicResults(id)
  const participation=attendanceSummaries(id)
  const judges=new Map(juryProgress(id).judges.map(j=>[j.id,j]))
  const instructors=all(`SELECT s.user_id,s.role,count(*) n,sum(l.finalized) done FROM lesson_staff s
      JOIN lessons l ON l.id=s.lesson_id WHERE l.event_id=? GROUP BY s.user_id,s.role`,id)
  const people=all<Target>(`SELECT u.id user_id,u.name,r.role,'' award
    FROM roles r JOIN users u ON u.id=r.user_id WHERE r.event_id=? AND u.active=1
    AND r.role IN ('katilimci','egitmen','yardimci','juri') ORDER BY r.role,u.name`,id)
  const list=people.map(person=>{
    const {user_id,role}=person
    if(role==='katilimci') {
      const s=participation.get(user_id)!
      const required=prefs.minimum??s.threshold
      const done=s.completed>s.excused && s.total===s.completed
      return {...person,eligible:done && s.rate>=required,
        detail:done?`Devam %${s.rate} · Alt sınır %${required}`:`${s.completed}/${s.total} yoklama kesinleşti`}
    }
    if(role==='juri') {
      const judge=judges.get(user_id)
      const done=judge?.done.length??0
      const total=done+(judge?.pending.length??0)
      // Only count games this judge may review. Compare without rounding.
      const eligible=total>0 && done*100>=prefs.juryMinimum*total && !!results
      return {...person,eligible,detail:!total?'Değerlendirilebilir oyun yok':
        `${done}/${total} oyun puanlandı · Alt sınır %${prefs.juryMinimum}${results?'':' · Sonuçlar bekleniyor'}`}
    }
    const row=instructors.find(s=>s.user_id===user_id && s.role===role)??{n:0,done:0}
    const required=role==='egitmen'?prefs.instructorMinimum:prefs.assistantMinimum
    return {...person,eligible:row.n>0 && row.done*100>=required*row.n,
      detail:`${row.done}/${row.n} atölye tamamlandı · Alt sınır %${required}`}
  })
  for(const prize of results?.awards??[]) {
    // The members credited on the winning build may differ from today's roster.
    const members=all(`SELECT c.user_id,c.name FROM submission_credits c
      JOIN submissions s ON s.id=c.submission_id JOIN users u ON u.id=c.user_id
      WHERE s.event_id=? AND s.id=? AND s.final=1 AND u.active=1`,id,prize.submission_id)
    for(const member of members) list.push({...member,role:'odul',award:prize.name,eligible:true,detail:prize.name})
  }
  return list
}

// The issued contents are snapshots, independent of later edits to the event, profile and templates.
// A revoked grant still occupies its unique key. A scheduled sweep must never reissue it.
function grant(e:EventRow,p:Target,templates:Record<Kind,string>,issuedAt=Date.now(),seedCode?:string) {
  const year=e.start.slice(0,4)
  const code=seedCode??`ADA-${year}-${randomBytes(10).toString('hex').toUpperCase()}`
  const result=run(`INSERT INTO certificates
    (code,event_id,event_name,year,user_id,name,role,award,title,body,issued_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(event_id,user_id,role,award) DO NOTHING`,
    code,e.id,e.name,year,p.user_id,p.name,p.role,p.award,titles[p.role],templates[p.role],issuedAt)
  if(result.changes && !seedCode) notify(e.id,p.user_id,'Belgen hazır',`${e.name} · ${titles[p.role]} için Belgelerim sayfasını açabilirsin.`)
  return result.changes
}

function pending(id:string,prefs:Preferences) {
  const key=(p:Target)=>JSON.stringify([p.user_id,p.role,p.award])
  const existing=new Set(all<Target>('SELECT user_id,role,award FROM certificates WHERE event_id=?',id).map(key))
  return evaluate(id,prefs).filter(p=>!existing.has(key(p)))
}

function issue(e:EventRow,automatic:boolean) {
  if(e.state!=='published' || e.phase==='application') return 0
  const prefs=preferences(e.id)
  if(automatic && !prefs.automatic) return 0
  return pending(e.id,prefs).filter(p=>p.eligible).reduce((count,p)=>count+grant(e,p,prefs.templates),0)
}
export function issueDue(id:string) {
  return tx(()=>{
    const row=one<EventRow>('SELECT * FROM events WHERE id=?',id)
    return row?issue(row,true):0
  })
}
export function tickCertificates() {
  const events=all(`SELECT e.id FROM events e LEFT JOIN certificate_settings s ON e.id=s.event_id
    WHERE e.state='published' AND e.phase!='application' AND coalesce(s.automatic,1)=1`)
  for(const row of events) issueDue(row.id)
}

type RecordRow = {
  code:string, title:string, body:string, name:string, event_name:string, year:string, award:string,
  issued_at:number, revoked_at:number|null, reason:string|null
}
function documentData(row:RecordRow) {
  return {code:row.code, name:row.name, type:row.title, body:row.body, eventName:row.event_name,
    year:row.year, award:row.award, revoked:!!row.revoked_at,
    date:new Date(row.issued_at).toLocaleDateString('tr-TR',{year:'numeric', month:'long', day:'numeric',timeZone:'Europe/Istanbul'})}
}

export function install(router:Router) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS certificates(
      code TEXT PRIMARY KEY NOT NULL,
      event_id TEXT NOT NULL REFERENCES events(id),
      event_name TEXT NOT NULL,
      year TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('katilimci','egitmen','yardimci','juri','odul')),
      award TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      issued_at INTEGER NOT NULL,
      revoked_at INTEGER,
      revoked_by INTEGER REFERENCES users(id),
      reason TEXT,
      UNIQUE(event_id,user_id,role,award)
    );
    CREATE INDEX IF NOT EXISTS documents_by_holder ON certificates(user_id,issued_at);
  `)

  // Verification uses an unguessable code, deliberately independent of the selected edition.
  router.get('/docs/verify/:code',(req,res)=>{
    const row=one<RecordRow>('SELECT * FROM certificates WHERE code=?',req.params.code)
    res.set('Cache-Control','no-store').json(!row?{valid:false}:row.revoked_at
      ?{valid:false,revoked:true}:{valid:true,doc:documentData(row)})
  })
  router.get('/docs/mine',(req,res)=>{
    const user=requireRole(req)
    const rows=all<RecordRow>('SELECT * FROM certificates WHERE user_id=? ORDER BY issued_at DESC',user.id)
    res.set('Cache-Control','no-store').json(rows.map(documentData))
  })
  router.get('/docs/pdf/:code',async(req,res)=>{
    const user=requireRole(req)
    const row=one<RecordRow>('SELECT * FROM certificates WHERE code=? AND user_id=? AND revoked_at IS NULL',req.params.code,user.id)
    check(row,404,'Geçerli belge bulunamadı.')
    const origin=process.env.PUBLIC_URL || `http://localhost:${process.env.PORT||4173}`
    const url=new URL('/#/belge/'+encodeURIComponent(row.code),origin).href
    const pdf=await certificatePdf(documentData(row),url)
    check(one('SELECT 1 FROM certificates WHERE code=? AND revoked_at IS NULL',row.code),404,'Belge iptal edildi.')
    res.set('Cache-Control','no-store').attachment(row.code+'.pdf').type('application/pdf').send(pdf)
  })
  router.get('/docs/manage',(req,res)=>{
    requireRole(req,'organizator')
    const e=event(req)
    const prefs=preferences(e.id)
    const documents=all<RecordRow>('SELECT * FROM certificates WHERE event_id=? ORDER BY issued_at DESC',e.id)
      .map(row=>({...documentData(row),reason:row.reason}))
    res.json({preferences:prefs,titles,documents,candidates:
      e.state==='published' && e.phase!=='application'?pending(e.id,prefs):[]})
  })
  router.post('/docs/settings',(req,res)=>{
    requireRole(req,'organizator')
    const p=preference.parse(req.body)
    tx(()=>{
      run(`INSERT INTO certificate_settings(event_id,minimum,automatic,templates,instructor_minimum,assistant_minimum,jury_minimum)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT(event_id) DO UPDATE SET minimum=excluded.minimum,automatic=excluded.automatic,
        templates=excluded.templates,instructor_minimum=excluded.instructor_minimum,
        assistant_minimum=excluded.assistant_minimum,jury_minimum=excluded.jury_minimum`,
        req.eventId,p.minimum,Number(p.automatic),JSON.stringify(p.templates),p.instructorMinimum,p.assistantMinimum,p.juryMinimum)
      audit(req,'certificates.settings')
    })
    res.json({ok:true})
  })
  router.post('/docs/issue',(req,res)=>{
    requireRole(req,'organizator')
    const count=tx(()=>{
      const e=event(req)
      check(e.state==='published' && e.phase!=='application',409,'Belge düzenlemek için eğitimlerin başlaması gerekiyor.')
      const n=issue(e,false)
      audit(req,'certificates.issue',String(n))
      return n
    })
    res.json({count})
  })
  router.post('/docs/revoke',(req,res)=>{
    const actor=requireRole(req,'organizator')
    const {code,reason}=z.object({code:z.string().min(1).max(36),reason:z.string().trim().min(5).max(300)}).parse(req.body)
    tx(()=>{
      const row=one('SELECT user_id,title FROM certificates WHERE event_id=? AND code=? AND revoked_at IS NULL',req.eventId,code)
      check(row,404,'Geçerli belge bulunamadı.')
      run('UPDATE certificates SET revoked_at=?,revoked_by=?,reason=? WHERE code=?',Date.now(),actor.id,reason,code)
      audit(req,'certificates.revoke',String(row.user_id))
      notify(req.eventId,row.user_id,'Belgen iptal edildi',`${row.title} artık geçerli değil. Ayrıntılar için kamp ekibiyle görüşebilirsin.`)
    })
    res.json({ok:true})
  })
}

export function seed() {
  const e=one<EventRow>("SELECT * FROM events WHERE id='2026'")
  if(!e) return
  const date=Date.parse(e.end+'T20:00:00+03:00')
  let serial=100
  for(const person of evaluate(e.id,preferences(e.id))) {
    if(!person.eligible) continue
    const demoCode=person.user_id===1 && person.role==='katilimci'?'ADA-26-014':'ADA-26-'+serial++
    grant(e,person,originals,date,demoCode)
  }
}

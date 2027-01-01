import {randomInt} from 'node:crypto'
import type {Request,Router} from 'express'
import {z} from 'zod'
import QRCode from 'qrcode'
import {all,one,run,tx,check,audit,event,settings,requireRole,notify} from './base.ts'
import {assertFile} from './files.ts'
import {initials,migrateLessons} from './learn-data.ts'
export {seed} from './learn-data.ts'

const key=z.number().int().positive()
const text=z.string().trim().min(2).max(120).regex(/^[^\x00-\x1f]+$/u)
const activitySchema=z.object({
  id:key.optional(),title:text,room:text,day:z.iso.date(),time:z.iso.time({precision:-1})
})
const lessonSchema=activitySchema.extend({
  minutes:key.max(720),description:z.string().trim().min(2).max(2000),
  staff:z.array(z.object({id:key,role:z.enum(['egitmen','yardimci'])})).min(1).max(50)
})
const percent=z.number().int().min(0).max(100)
const policySchema=z.object({threshold:percent,lateCredit:percent,qrSeconds:key.min(15).max(900)})
const statusSchema=z.enum(['present','late','excused','absent'])
type Policy=z.infer<typeof policySchema>
type Status=z.infer<typeof statusSchema>
type Lesson={id:number,title:string,finalized:number}
type Person={id:number,name:string,avatar:number}
const policy=(eventId:string):Policy=>one<Policy>(`SELECT threshold,late_credit lateCredit,qr_seconds qrSeconds
  FROM learning_settings WHERE event_id=?`,eventId)??{threshold:80,lateCredit:50,qrSeconds:120}

function participants(eventId:string) {
  return all<Person>(`SELECT u.id,u.name,u.avatar FROM roles r JOIN users u ON u.id=r.user_id
    WHERE r.event_id=? AND r.role='katilimci' AND u.active=1 ORDER BY u.name`,eventId)
}

function summaryFor({threshold,lateCredit}:Policy,total:number,completed:number,
  {present=0,late=0,excused=0}={}) {
  const count=completed-excused
  const credits=100*present+late*lateCredit
  // Compare unrounded credits. A 2/3 participation rate cannot clear a 67% threshold.
  const rate=count>0?Math.floor(credits/count):0
  return {total,completed,attended:present+late,excused,rate,threshold,
    eligible:count>0 && completed===total && credits>=count*threshold,
    atRisk:count>0 && credits<count*threshold}
}

function summaries(eventId:string,userIds:number[],single=false) {
  const rule=policy(eventId)
  const totals=one<{total:number,completed:number}>(`SELECT count(*) total,coalesce(sum(finalized),0) completed
      FROM lessons WHERE event_id=?`,eventId)!
  const rows=all(`SELECT a.user_id,sum(a.status='present') present,sum(a.status='late') late,
      sum(a.status='excused') excused FROM attendance a JOIN lessons l ON l.id=a.lesson_id
      WHERE l.event_id=? AND l.finalized=1 ${single?'AND a.user_id=?':''} GROUP BY a.user_id`,
    eventId,...(single?userIds:[]))
  const byUser=new Map(rows.map(row=>[row.user_id,row]))
  return new Map(userIds.map(id=>[id,summaryFor(rule,totals.total,totals.completed,byUser.get(id))]))
}
export function attendanceSummary(eventId:string,userId:number) {
  return summaries(eventId,[userId],true).get(userId)!
}
export function attendanceSummaries(eventId:string) {
  return summaries(eventId,participants(eventId).map(u=>u.id))
}

function lessonFor(req:Request,id=z.coerce.number().int().positive().parse(req.params.id)) {
  const lesson=one<Lesson>('SELECT id,title,finalized FROM lessons WHERE id=? AND event_id=?',id,req.eventId)
  check(lesson,404,'Bu etkinlikte böyle bir atölye bulunamadı.')
  return lesson
}
const manager=(req:Request)=>!!(req.user?.admin || req.user?.roles.includes('organizator'))
function instructor(req:Request,lesson:Lesson) {
  const user=requireRole(req,'egitmen','yardimci','organizator')
  const assignment=one(`SELECT role FROM lesson_staff WHERE lesson_id=? AND user_id=?`,lesson.id,user.id)
  check(manager(req)||(assignment&&user.roles.includes(assignment.role)),403,'Bu atölyeye atanmadın.')
  return user
}
function student(req:Request) {
  const user=requireRole(req,'katilimci')
  check(user.roles.includes('katilimci'),403,'Bu işlem yalnızca kamp katılımcılarına açık.')
  return user
}

function program(req:Request,managed=false) {
  const eventId=req.eventId
  const archived=event(req).state==='archived'
  const member=manager(req)||req.user?.roles.some(r=>['katilimci','egitmen','yardimci'].includes(r))
  const teachers=all(`SELECT s.lesson_id,u.id,u.name,u.avatar,s.role FROM lesson_staff s
    JOIN users u ON u.id=s.user_id JOIN lessons l ON l.id=s.lesson_id
    JOIN roles r ON r.user_id=u.id AND r.role=s.role AND r.event_id=l.event_id
    WHERE l.event_id=? AND u.active=1 ORDER BY s.role,u.name`,eventId)
  const mine=req.user?.roles.includes('katilimci') && req.user
  const lock=managed?`CASE
        WHEN EXISTS (SELECT 1 FROM payments p WHERE p.event_id=l.event_id AND p.lesson_id=l.id) THEN 'pay'
        WHEN EXISTS (SELECT 1 FROM attendance r WHERE r.lesson_id=l.id) THEN 'attendance'
      END AS editLock,`:''
  const lessons=all(`SELECT l.id,l.event_id,l.title,l.description,l.room,l.day,l.time,l.minutes,l.finalized,${lock}
      q.expires_at expiresAt,a.status,c.summary frozen FROM lessons l
    LEFT JOIN lesson_qr q ON q.lesson_id=l.id AND q.expires_at>?
    LEFT JOIN attendance a ON a.lesson_id=l.id AND a.user_id=?
    LEFT JOIN lesson_credits c ON c.lesson_id=l.id
    WHERE l.event_id=? ORDER BY l.day,l.time,l.id`,Date.now(),mine?mine.id:null,eventId)
    .map(({frozen,...row})=>{
      const assigned=teachers.filter(t=>t.lesson_id===row.id)
      const staff=archived?JSON.parse(frozen||'[]'):assigned.map(({role,id,name,avatar})=>
        managed?{role,id,name,avatar}:member?{role,name,avatar}:{role,name:initials(name)})
      return {...row,staff,assigned:assigned.some(t=>t.id===req.user?.id),open:!!row.expiresAt}
    })
  const activities=all('SELECT * FROM activities WHERE event_id=? ORDER BY day,time,id',eventId)
  const {jamStart,jamEnd}=settings(req)
  function marker(ms:number,title:string,room:string) {
    if (!Number.isFinite(ms)) return
    const date=new Date(ms+3*3600000).toISOString()
    activities.push({id:null,event_id:eventId,day:date.slice(0,10),time:date.slice(11,16),title,room})
  }
  marker(jamStart,'Jam başlıyor, tema açıklanıyor','Game Jam')
  marker(jamEnd,'Oyun teslimi sona eriyor','Takım masaları')
  return {lessons,activities,settings:policy(eventId),summary:mine?attendanceSummary(eventId,mine.id):null,serverNow:Date.now()}
}

function announce(req:Request,body:string) {
  if (event(req).state!=='published') return
  const people=all(`SELECT DISTINCT user_id FROM roles r JOIN users u ON u.id=r.user_id
    WHERE event_id=? AND role IN ('katilimci','egitmen','yardimci') AND u.active=1`,req.eventId)
  for(const person of people) notify(req.eventId,person.user_id,'Kamp programı güncellendi',body)
}

function ensureEditable(req:Request,id:number) {
  const l=lessonFor(req,id)
  check(!l.finalized&&!one('SELECT 1 FROM payments WHERE event_id=? AND lesson_id=?',req.eventId,id),
    409,'Hakedişi veya kapanmış yoklaması olan atölye değiştirilemez.')
  check(!one('SELECT 1 FROM attendance WHERE lesson_id=?',id)&&!one('SELECT 1 FROM lesson_qr WHERE lesson_id=? AND expires_at>?',id,Date.now()),
    409,'Yoklaması başlamış bir atölyenin programı değiştirilemez.')
  return l
}

function saveSchedule(req:Request,lesson:boolean) {
  requireRole(req,'organizator')
  const entry=lesson?lessonSchema.parse(req.body):activitySchema.parse(req.body)
  const {id,title,room,day,time}=entry
  const {start,end}=event(req)
  check(day>=start&&day<=end,400,'Program tarihi etkinlik aralığında olmalı.')
  const startMinute=Number(time.slice(0,2))*60+Number(time.slice(3))
  const workshop='staff' in entry ? entry as z.infer<typeof lessonSchema> : null
  const stop=startMinute+(workshop?.minutes??1)
  check(stop<=1440,400,'Atölyenin bitişi ertesi güne sarkamaz.')
  return tx(()=>{
    const occupied=all(`SELECT id,room,60*substr(time,1,2)+substr(time,4,2) AS begins,minutes FROM lessons
      WHERE event_id=? AND day=? AND id<>? AND begins<? AND begins+minutes>?`,
    req.eventId,day,lesson?id??0:0,stop,startMinute)
    const activities=all(`SELECT room FROM activities WHERE event_id=? AND day=? AND id<>?
      AND 60*substr(time,1,2)+substr(time,4,2) BETWEEN ? AND ?`,req.eventId,day,lesson?0:id??0,startMinute,stop-1)
    // SQLite NOCASE covers ASCII only. Treat Turkish room names consistently for both types of event.
    const roomKey=(name:string)=>name.normalize('NFC').toLocaleLowerCase('tr').replace(/\s+/gu,' ')
    const chosen=roomKey(room)
    check(![...activities,...occupied].some(o=>roomKey(o.room)===chosen),
      409,'Bu salonda aynı saatte başka bir etkinlik var.')
    let savedId:number
    if(workshop){
      const {minutes,description,staff}=workshop
      check(staff.some(p=>p.role==='egitmen')&&new Set(staff.map(p=>p.id)).size===staff.length,
        400,'En az bir eğitmen seç ve her kişiye tek görev ver.')
      for (const person of staff) {
        check(one(`SELECT 1 FROM roles r JOIN users u ON u.id=r.user_id
          WHERE r.user_id=? AND r.event_id=? AND r.role=? AND u.active=1`,person.id,req.eventId,person.role),
          400,'Seçtiğin kişi bu etkinlikte bu görevi üstlenemez.')
        check(!occupied.some(o=>one('SELECT 1 FROM lesson_staff WHERE user_id=? AND lesson_id=?',person.id,o.id)),
          409,'Eğitim ekibinden birinin aynı saatte başka bir atölyesi var.')
      }
      if(id){
        ensureEditable(req,id)
        run('UPDATE lessons SET title=?,room=?,day=?,time=?,description=?,minutes=? WHERE id=?',
          title,room,day,time,description,minutes,id)
        run('DELETE FROM lesson_staff WHERE lesson_id=?',id)
        savedId=id
      }else savedId=run(`INSERT INTO lessons(event_id,title,room,day,time,description,minutes)
        VALUES(?,?,?,?,?,?,?)`,req.eventId,title,room,day,time,description,minutes).lastInsertRowid
      for(const p of staff)run('INSERT INTO lesson_staff VALUES(?,?,?)',savedId,p.id,p.role)
    }else if(id){
      check(run('UPDATE activities SET title=?,room=?,day=?,time=? WHERE id=? AND event_id=?',
        title,room,day,time,id,req.eventId).changes,404,'Program kaydı bulunamadı.')
      savedId=id
    }else savedId=run('INSERT INTO activities(event_id,title,room,day,time) VALUES(?,?,?,?,?)',
      req.eventId,title,room,day,time).lastInsertRowid
    announce(req,`${title} · ${day} ${time} · ${room}`)
    audit(req,lesson?'learn.lesson.save':'learn.activity.save',String(savedId))
    return {id:savedId}
  })
}

function planning(router:Router) {
  router.get('/learn',(req,res)=>{res.json(program(req))})
  router.get('/learn/manage',(req,res)=>{
    requireRole(req,'organizator')
    const people=participants(req.eventId)
    const counts=summaries(req.eventId,people.map(p=>p.id))
    const staff=all(`SELECT u.id,u.name,u.avatar,r.role FROM users u JOIN roles r ON u.id=r.user_id
      WHERE r.event_id=? AND r.role IN ('egitmen','yardimci') AND u.active=1 ORDER BY r.role,u.name`,req.eventId)
    res.json({...program(req,true),staff,roster:people.map(p=>({...p,summary:counts.get(p.id)}))})
  })
  router.post('/learn/settings',(req,res)=>{
    requireRole(req,'organizator')
    const {threshold,lateCredit,qrSeconds}=policySchema.parse(req.body)
    tx(()=>{
      const old=policy(req.eventId)
      const prior=event(req).state==='published'&&(threshold!==old.threshold||lateCredit!==old.lateCredit)
        ?attendanceSummaries(req.eventId):null
      run(`INSERT INTO learning_settings(event_id,threshold,late_credit,qr_seconds) VALUES(?,?,?,?)
        ON CONFLICT(event_id) DO UPDATE SET threshold=excluded.threshold,
        late_credit=excluded.late_credit,qr_seconds=excluded.qr_seconds`,req.eventId,threshold,lateCredit,qrSeconds)
      if(prior)for(const [id,summary] of attendanceSummaries(req.eventId)){
        if(summary.atRisk&&!prior.get(id)?.atRisk)
          notify(req.eventId,id,'Devam uyarısı',
            `Devam koşulları güncellendi. Devam oranın %${summary.rate}, gereken en düşük oran %${threshold}. Yoklama sayfasında kayıtlarını inceleyebilirsin.`,
            {role:'katilimci'})
      }
      audit(req,'learn.settings')
    })
    res.json(policy(req.eventId))
  })
  router.post('/learn/lesson',(req,res)=>{res.json(saveSchedule(req,true))})
  router.post('/learn/activity',(req,res)=>{res.json(saveSchedule(req,false))})
  router.post('/learn/lesson/:id/delete',(req,res)=>{
    requireRole(req,'organizator')
    const id=key.parse(Number(req.params.id))
    tx(()=>{
      const l=ensureEditable(req,id)
      check(!one(`SELECT 1 FROM lesson_materials WHERE lesson_id=?
        UNION ALL SELECT 1 FROM lesson_feedback WHERE lesson_id=?
        UNION ALL SELECT 1 FROM lesson_questions WHERE lesson_id=?`,id,id,id),
        409,'İçeriği veya geri bildirimi bulunan atölye silinemez.')
      run('DELETE FROM lessons WHERE id=? AND event_id=?',id,req.eventId)
      announce(req,l.title+' programdan kaldırıldı.')
      audit(req,'learn.lesson.delete',String(id))
    })
    res.json({ok:true})
  })
  router.post('/learn/activity/:id/delete',(req,res)=>{
    requireRole(req,'organizator')
    const id=key.parse(Number(req.params.id))
    tx(()=>{
      const row=one('DELETE FROM activities WHERE id=? AND event_id=? RETURNING title',id,req.eventId)
      check(row,404,'Program kaydı bulunamadı.')
      announce(req,row.title+' programdan kaldırıldı.')
      audit(req,'learn.activity.delete',String(id))
    })
    res.json({ok:true})
  })
}

const lessonPath='/learn/lesson/:id'
const materialInput=z.strictObject({
  title:text,body:z.string().max(8000).default(''),
  kind:z.enum(['note','source','slides','pdf','video','link']).optional(),
  url:z.url({protocol:/^https$/}).max(1500).optional(),fileId:z.string().min(1).max(128).optional()
}).refine(m=>m.body.trim() || m.url || m.fileId)
function materialKind(input:z.infer<typeof materialInput>,mime?:string) {
  const kind=input.kind??(mime?.startsWith('video/')?'video':mime==='application/pdf'?'pdf':
    input.url&&!input.body.trim()&&!mime?'link':'note')
  if(kind==='source')check(!mime||mime==='text/plain',422,'Kaynak kodunu metin veya TXT dosyası olarak paylaş.')
  if(kind==='slides'||kind==='pdf')check(mime==='application/pdf'||(!mime&&input.url),422,'PDF dosyası veya bağlantısı ekle.')
  if(kind==='video')check(mime?.startsWith('video/')||(!mime&&input.url),422,'MP4, WebM veya video bağlantısı ekle.')
  if(kind==='link')check(input.url,422,'Bir HTTPS bağlantısı ekle.')
  return kind
}
const message=z.string().trim().min(2).max(2000)
function workshop(router:Router) {
  function contents(req:Request,staff:boolean) {
    const l=lessonFor(req)
    const user=staff?instructor(req,l):student(req)
    const materials=all(`SELECT m.id,m.title,m.body,m.url,m.file_id fileId,m.created_at createdAt,u.name,
        COALESCE(t.kind,'note') kind,f.mime
      FROM lesson_materials m JOIN users u ON u.id=m.user_id
      LEFT JOIN lesson_material_types t ON t.material_id=m.id
      LEFT JOIN files f ON f.id=m.file_id AND f.event_id=? AND f.kind='material'
      WHERE m.lesson_id=? ORDER BY m.id DESC`,req.eventId,l.id)
    const questions=all(`SELECT q.id,q.body,q.answer,q.created_at createdAt,u.name,t.name answeredBy
      FROM lesson_questions q JOIN users u ON u.id=q.user_id LEFT JOIN users t ON t.id=q.answered_by
      WHERE q.lesson_id=? ORDER BY q.id DESC`,l.id)
    const feedback=staff
      ?all('SELECT rating,body FROM lesson_feedback WHERE lesson_id=?',l.id)
      :all('SELECT rating,body FROM lesson_feedback WHERE lesson_id=? AND user_id=?',l.id,user.id)
    return {materials,questions,feedback}
  }
  router.get(lessonPath,(req,res)=>{res.json(contents(req,false))})
  router.get(lessonPath+'/staff',async(req,res)=>{
    const data=contents(req,true)
    const id=Number(req.params.id)
    const roster=all(`SELECT u.id,u.name,u.avatar,a.status FROM roles r JOIN users u ON u.id=r.user_id
      LEFT JOIN attendance a ON a.lesson_id=? AND a.user_id=u.id
      WHERE r.event_id=? AND r.role='katilimci' AND u.active=1 ORDER BY u.name`,id,req.eventId)
    const history=all(`SELECT h.created_at createdAt,h.previous_status previous,h.status,h.reason,u.name,t.name actor
      FROM attendance_history h JOIN users u ON u.id=h.user_id JOIN users t ON t.id=h.actor_id
      WHERE h.lesson_id=? ORDER BY h.id DESC`,id)
    const pass=one<{code:string,expiresAt:number}>('SELECT code,expires_at expiresAt FROM lesson_qr WHERE lesson_id=? AND expires_at>?',id,Date.now())
    const url=new URL(process.env.PUBLIC_URL || 'http://localhost:'+(process.env.PORT||4173))
    url.searchParams.set('event',req.eventId)
    url.hash='/yoklama/'+id+'/'+pass?.code
    const qr=pass?{...pass,image:await QRCode.toDataURL(url.toString(),{width:384,margin:4})}:null
    res.json({...data,roster,history,qr})
  })
  router.post(lessonPath+'/material',(req,res)=>{
    const l=lessonFor(req),u=instructor(req,l)
    const input=materialInput.parse(req.body)
    const {title,body,url,fileId}=input
    tx(()=>{
      const file=fileId?assertFile(req,fileId,'material'):null
      if(file)check(!one('SELECT id FROM lesson_materials WHERE file_id=?',file.id),409,'Bu dosya daha önce paylaşıldı.')
      const kind=materialKind(input,file?.mime)
      const material=run(`INSERT INTO lesson_materials(lesson_id,user_id,title,body,url,file_id,created_at)
        VALUES(?,?,?,?,?,?,?)`,l.id,u.id,title,kind==='source'?body:body.trim(),url??null,fileId??null,Date.now())
      run('INSERT INTO lesson_material_types(material_id,kind) VALUES(?,?)',material.lastInsertRowid,kind)
      audit(req,'learn.material',String(l.id))
    })
    res.status(201).json({ok:true})
  })
  router.post(lessonPath+'/question',(req,res)=>{
    const u=student(req),l=lessonFor(req)
    const body=message.parse(req.body?.body)
    const result=run('INSERT INTO lesson_questions(lesson_id,user_id,body,created_at) VALUES(?,?,?,?)',l.id,u.id,body,Date.now())
    res.status(201).json({id:result.lastInsertRowid})
  })
  router.post(lessonPath+'/answer',(req,res)=>{
    const l=lessonFor(req),u=instructor(req,l)
    const {id,body}=z.object({id:key,body:message}).parse(req.body)
    tx(()=>{
      const answered=one(`UPDATE lesson_questions SET answer=?,answered_by=? WHERE id=? AND lesson_id=?
        AND answer IS NULL RETURNING user_id`,body,u.id,id,l.id)
      check(answered,409,'Soru bulunamadı veya başka bir eğitmen yanıtladı.')
      notify(req.eventId,answered.user_id,'Sorun yanıtlandı',l.title+' atölyesinin Sorular bölümünü açabilirsin.')
    })
    res.json({ok:true})
  })
  router.post(lessonPath+'/feedback',(req,res)=>{
    const u=student(req),l=lessonFor(req)
    const {rating,body}=z.object({rating:key.max(5),body:z.string().trim().max(2000).default('')}).parse(req.body)
    run(`INSERT INTO lesson_feedback VALUES(?,?,?,?) ON CONFLICT(lesson_id,user_id)
        DO UPDATE SET rating=excluded.rating,body=excluded.body`,l.id,u.id,rating,body)
    res.json({ok:true})
  })
}

// All attendance transitions run inside a write transaction. Manual corrections
// include the last seen value so a stale browser cannot erase a fresh check-in.
function record(req:Request,l:Lesson,userId:number,previous:Status|null,status:Status,reason:string) {
  if(previous===null){
    const insert=run('INSERT INTO attendance VALUES(?,?,?) ON CONFLICT DO NOTHING',l.id,userId,status)
    check(insert.changes,409,'Katılım daha önce kaydedildi. Listeni yenile.')
  }else{
    check(previous!==status,409,'Katılım durumu değişmedi.')
    const update=run('UPDATE attendance SET status=? WHERE lesson_id=? AND user_id=? AND status=?',status,l.id,userId,previous)
    check(update.changes,409,'Katılım başka bir oturumda değişti. Listeni yenile.')
  }
  run(`INSERT INTO attendance_history(lesson_id,user_id,actor_id,created_at,previous_status,status,reason)
    VALUES(?,?,?,?,?,?,?)`,l.id,userId,req.user!.id,Date.now(),previous,status,reason)
  if(status==='late'||status==='absent'){
    notify(req.eventId,userId,'Devam uyarısı',l.title+(status==='late'
      ?' atölyesine geç katıldın.':' atölyesinde yok yazıldın.')+' Yoklama ekranından devam koşullarını inceleyebilirsin.')
  }
}

function rollCall(router:Router) {
  router.post(lessonPath+'/qr',(req,res)=>{
    const {open}=z.object({open:z.boolean()}).parse(req.body)
    const result=tx(()=>{
      const l=lessonFor(req)
      instructor(req,l)
      check(!l.finalized,409,'Bu atölyenin yoklaması kesinleşti.')
      run('DELETE FROM lesson_qr WHERE lesson_id=?',l.id)
      audit(req,open?'learn.qr.open':'learn.qr.close',String(l.id))
      if(!open)return null
      const code=String(randomInt(10000000,100000000))
      const expiresAt=Date.now()+1000*policy(req.eventId).qrSeconds
      run('INSERT INTO lesson_qr VALUES(?,?,?)',l.id,code,expiresAt)
      return {code,expiresAt}
    })
    res.json({qr:result})
  })
  router.post(lessonPath+'/check-in',(req,res)=>{
    const u=student(req)
    const code=z.string().regex(/^\d{8}$/).parse(req.body?.code)
    tx(()=>{
      const l=lessonFor(req)
      const active=one('SELECT 1 FROM lesson_qr WHERE lesson_id=? AND expires_at>? AND code=?',l.id,Date.now(),code)
      check(!l.finalized&&active,410,'Kod geçersiz veya süresi doldu. Eğitmenden güncel kodu al.')
      record(req,l,u.id,null,'present','QR yoklama')
      audit(req,'learn.check-in',String(l.id))
    })
    res.json({ok:true})
  })
  router.post(lessonPath+'/attendance',(req,res)=>{
    const {id,previous,status,reason}=z.object({
      id:key,previous:statusSchema.nullable(),status:statusSchema,reason:z.string().trim().min(3).max(250)
    }).parse(req.body)
    tx(()=>{
      const l=lessonFor(req)
      instructor(req,l)
      check(one(`SELECT 1 FROM roles r JOIN users u ON u.id=r.user_id
        WHERE r.event_id=? AND r.user_id=? AND r.role='katilimci' AND u.active=1`,req.eventId,id),
      404,'Katılımcı bulunamadı.')
      record(req,l,id,previous,status,reason)
      audit(req,'learn.attendance',String(l.id))
    })
    res.json({ok:true})
  })
  router.post(lessonPath+'/finalize',(req,res)=>{
    tx(()=>{
      const l=lessonFor(req)
      instructor(req,l)
      check(!l.finalized,409,'Yoklama zaten kesinleşti.')
      run('UPDATE lessons SET finalized=1 WHERE id=?',l.id)
      run('DELETE FROM lesson_qr WHERE lesson_id=?',l.id)
      const recorded=new Set(all('SELECT user_id FROM attendance WHERE lesson_id=?',l.id).map(a=>a.user_id))
      for(const p of participants(req.eventId)) {
        if(!recorded.has(p.id))record(req,l,p.id,null,'absent','Yoklama kapandığında kayıt yoktu.')
      }
      audit(req,'learn.finalize',String(l.id))
    })
    res.json({ok:true})
  })
}

export function install(router:Router) {
  migrateLessons()
  planning(router)
  workshop(router)
  rollCall(router)
}

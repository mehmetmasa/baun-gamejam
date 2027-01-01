import {randomUUID} from 'node:crypto'
import type {Router} from 'express'
import {z} from 'zod'
import {all,audit,check,db,one,requireRole,run,tx} from './base.ts'
import {deliverMail,migrateMail,queueActivationMail,smtpConfigured,syntheticRecipient} from './alerts-mail.ts'
import {reminderLabels,reminders} from './alerts-reminders.ts'
export {queueSecret,queueVerification} from './alerts-mail.ts'

const topics = {
  'Kamptan':['yelken','kamp','Kamp rehberi'], 'Başvuru':['iskele','basvuru','Başvurunu hazırla'],
  'Program':['atolye','program','Programı incele'], 'Arşiv':['amfi','arsiv','Arşive git'],
  'Game Jam':['degirmen','jam','Yarışmaya git']
} as const
const categories={notice:'İşlem bildirimi',announcement:'Duyuru',...reminderLabels}
type Category=keyof typeof categories
const topic=z.enum(Object.keys(topics) as (keyof typeof topics)[])
const mailState=z.enum(['all','sent','failed','queued','sending','expired'])
const pageSize=20
function pagination(requested:unknown,total:number) {
  const pages=Math.max(1,Math.ceil(total/pageSize))
  const page=Math.min(pages,z.coerce.number().int().positive().default(1).parse(requested))
  return {page,pages,total,offset:(page-1)*pageSize}
}
const defaultMail={subject:'{{etkinlik}} · {{konu}}',body:'Merhaba {{ad}},\n\n{{mesaj}}\n\n{{etkinlik}} ekibi'}
const roleSchema=z.enum(['all','aday','katilimci','egitmen','yardimci','juri','organizator'])
const newsSchema=z.strictObject({
  title:z.string().trim().min(3).max(160).regex(/^[^\n\r]+$/), text:z.string().trim().min(5).max(4000),
  label:topic,role:roleSchema,
  email:z.boolean(),publish_at:z.int().min(0).max(7_258_118_400_000)
})
const templateSchema=z.strictObject({
  category:z.enum(Object.keys(categories) as Category[]),
  subject:z.string().trim().min(3).max(200).regex(/^[^\n\r]+$/).refine(s=>!s.includes('{{mesaj}}')),
  body:z.string().trim().min(5).max(4000).refine(s=>s.split('{{mesaj}}').length===2,
    'E-posta metninde {{mesaj}} bir kez bulunmalı.')
})
const visibility=`(n.role='all' OR EXISTS (
  SELECT 1 FROM roles r WHERE r.event_id=n.event_id AND r.user_id=n.user_id AND r.role=n.role))`
const publicVisibility=`(a.dispatched_at IS NOT NULL OR EXISTS(
  SELECT 1 FROM events e WHERE e.id=a.event_id AND e.state!='archived'))
  AND (a.role='all' OR EXISTS (
  SELECT 1 FROM roles r WHERE r.event_id=a.event_id AND r.user_id=? AND r.role=a.role))`

function migrate() {
  migrateMail()
  db.exec(`
    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id),
      title TEXT NOT NULL, text TEXT NOT NULL, label TEXT NOT NULL, role TEXT NOT NULL,
      email INTEGER NOT NULL CHECK(email IN (0,1)), publish_at INTEGER NOT NULL, dispatched_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS announcements_calendar ON announcements(event_id,publish_at DESC);
    CREATE INDEX IF NOT EXISTS announcements_due ON announcements(publish_at) WHERE dispatched_at IS NULL;
    CREATE TABLE IF NOT EXISTS announcement_reads (
      announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (announcement_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id),
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL, body TEXT NOT NULL, role TEXT NOT NULL,
      created_at INTEGER NOT NULL, read_at INTEGER, dedupe TEXT,
      UNIQUE(event_id,user_id,dedupe)
    );
    CREATE INDEX IF NOT EXISTS notification_inbox ON notifications(event_id,user_id,id DESC);
    CREATE INDEX IF NOT EXISTS notification_count ON notifications(event_id,user_id) WHERE read_at IS NULL;
    CREATE TABLE IF NOT EXISTS mail_templates (
      event_id TEXT NOT NULL REFERENCES events(id), category TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
      PRIMARY KEY(event_id,category)
    );
  `)
}

export function unread(eventId:string,userId:number):number {
  return one(`SELECT count(*) AS total FROM notifications n
    WHERE n.event_id=? AND n.user_id=? AND n.read_at IS NULL AND ${visibility}`,eventId,userId)!.total
}

type Options={category?:Category, email?:boolean, dedupe?:string, role?:string, expiresAt?:number,activationLink?:string}
function enqueue(eventId:string,userId:number,subject:string,body:string,options:Options={}) {
  const {category='notice',email=true,dedupe=null,role='all',expiresAt=null}=options
  const now=Date.now()
  const changed=run(`INSERT INTO notifications(event_id,user_id,subject,body,role,created_at,dedupe)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(event_id,user_id,dedupe) DO NOTHING`,
    eventId,userId,subject,body,role,now,dedupe).changes
  if (!changed || !email) return
  const source=one(`SELECT u.name,u.email,e.name AS event,t.subject,t.body FROM users u CROSS JOIN events e
      LEFT JOIN mail_templates t ON t.event_id=e.id AND t.category=?
      WHERE e.id=? AND u.id=? AND u.active=1`,category,eventId,userId)
  if (!source || syntheticRecipient(source.email)) return
  const tokens:Record<string,string>={ad:source.name,etkinlik:source.event,konu:subject,mesaj:body}
  const expand=(str:string)=>str.replace(/{{(ad|etkinlik|konu|mesaj)}}/g,(_,name)=>tokens[name])
  const mailSubject=expand(source.subject??defaultMail.subject).replace(/[\r\n]/g,' ').trim().slice(0,250) || subject
  const text=expand(source.body??defaultMail.body)
  if (options.activationLink) {
    check(category==='invitation' && expiresAt,500,'Davet süresi belirtilmeli.')
    // Keep the link outside of reusable templates and out of the inbox copy.
    queueActivationMail(eventId,userId,{to:source.email,subject:mailSubject,
      text:text+'\n\nKatılımını onaylamak için tek kullanımlık bağlantıyı aç. Bağlantıyı kimseyle paylaşma.\n'+options.activationLink},expiresAt)
    return
  }
  run(`INSERT INTO mail_outbox(event_id,user_id,subject,body,private,created_at,next_at,expires_at,role)
       VALUES(?,?,?,?,0,?,?,?,?)`,eventId,userId,mailSubject,text,now,now,expiresAt,role)
}

export function notify(eventId:string,userId:number,subject:string,body:string,options:Options={}) {
  tx(()=>enqueue(eventId,userId,subject,body,options))
}

function dispatch(now:number,id:string|null=null) {
  const posts=all(`SELECT a.* FROM announcements a JOIN events e ON e.id=a.event_id
    WHERE e.state='published' AND a.dispatched_at IS NULL AND a.publish_at<=?
      AND (? IS NULL OR a.id=?) ORDER BY a.publish_at LIMIT 10`,now,id,id)
  for(const post of posts) {
    const key='post:'+post.id
    const recipients=all(`SELECT DISTINCT r.user_id FROM roles r JOIN users u ON u.id=r.user_id AND u.active=1
      WHERE r.event_id=? AND (?='all' OR r.role=?)
      AND NOT EXISTS (SELECT 1 FROM notifications n
        WHERE n.event_id=r.event_id AND n.user_id=r.user_id AND n.dedupe=?) LIMIT 100`,
      post.event_id,post.role,post.role,key)
    for (const {user_id} of recipients) {
      enqueue(post.event_id,user_id,post.title,post.text,{
        category:'announcement',dedupe:key,email:!!post.email,role:post.role
      })
    }
    run(`UPDATE notifications AS n SET read_at=? WHERE event_id=? AND dedupe=? AND read_at IS NULL
      AND EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id=? AND r.user_id=n.user_id)`,
      now,post.event_id,key,post.id)
    if (recipients.length<100) run('UPDATE announcements SET dispatched_at=? WHERE id=?',now,post.id)
  }
}

export async function tick() {
  tx(()=>{
    const now=Date.now()
    dispatch(now)
    for(const d of reminders(now)) {
      enqueue(d.event_id,d.user_id,d.subject,d.body,{category:d.category,dedupe:d.dedupe,expiresAt:d.due})
    }
  })
  await deliverMail()
}

export function install(router:Router) {
  migrate()
  router.get('/news',(req,res)=>{
    const uid=req.user?.id??null
    const filter=topic.optional().parse(req.query.label)??null
    const id=z.string().min(1).max(100).optional().parse(req.query.id)??null
    const source=`FROM announcements a
      LEFT JOIN announcement_reads r ON r.announcement_id=a.id AND r.user_id=?
      WHERE a.event_id=? AND a.publish_at<=? AND ${publicVisibility}`
    const args=[uid,req.eventId,Date.now(),uid]
    const grouped=all(`SELECT a.label,count(*) AS total,count(*)-count(r.user_id) AS unread ${source}
      GROUP BY a.label ORDER BY max(a.publish_at) DESC`,...args)
    const total=grouped.reduce((n,r)=>n+(!filter||r.label===filter?r.total:0),0)
    const {page,pages,offset}=pagination(id?1:req.query.page,total)
    const items=all(`SELECT a.id,a.title,a.text,a.label,a.publish_at,r.user_id ${source}
      AND (? IS NULL OR a.label=?) AND (? IS NULL OR a.id=?)
      ORDER BY a.publish_at DESC,a.id LIMIT ? OFFSET ?`,...args,filter,filter,id,id,pageSize,offset)
    const format=new Intl.DateTimeFormat('tr-TR',{dateStyle:'long',timeZone:'Europe/Istanbul'})
    res.json({page,pages:id?1:pages,total:id?items.length:total,labels:grouped.map(row=>row.label),
      unread:uid?grouped.reduce((n,r)=>n+r.unread,0):0,
      items:items.map(({id,title,text,label,publish_at,user_id})=>{
      const [art,path,action]=topics[label as keyof typeof topics]
      return {id,title,text,label,date:format.format(publish_at),read:!!user_id,art,path,action}
    })})
  })

  router.post('/news/read',(req,res)=>{
    const uid=requireRole(req).id
    const {id}=z.strictObject({id:z.string().min(1).max(100).optional()}).parse(req.body)
    const query=`SELECT a.id FROM announcements a WHERE a.event_id=? AND a.publish_at<=?
        AND ${publicVisibility} AND (? IS NULL OR a.id=?)`
    const params=[req.eventId,Date.now(),uid,id??null,id??null]
    tx(()=>{
      if(id) check(one(query,...params),404,'Duyuru bulunamadı.')
      run(`INSERT OR IGNORE INTO announcement_reads SELECT a.id,? FROM (${query}) a`,uid,...params)
      run(`UPDATE notifications SET read_at=? WHERE event_id=? AND user_id=? AND read_at IS NULL
        AND dedupe IN (SELECT 'post:'||id FROM (${query}))`,Date.now(),req.eventId,uid,...params)
    })
    res.json({ok:true,unread:unread(req.eventId,uid)})
  })

  router.post('/news',(req,res)=>{
    requireRole(req,'organizator')
    const entry=newsSchema.parse(req.body)
    const id=randomUUID()
    tx(()=>{
      const now=Date.now()
      run(`INSERT INTO announcements(id,event_id,title,text,label,role,email,publish_at)
        VALUES(?,?,?,?,?,?,?,?)`,id,req.eventId,entry.title,entry.text,entry.label,entry.role,
        Number(entry.email),Math.max(entry.publish_at,now))
      if (entry.publish_at<=now) dispatch(now,id)
      audit(req,'news.create',id)
    })
    res.json({ok:true,id})
  })

  router.post('/news/cancel',(req,res)=>{
    requireRole(req,'organizator')
    const {id}=z.strictObject({id:z.string().max(100)}).parse(req.body)
    tx(()=>{
      const result=run('DELETE FROM announcements WHERE id=? AND event_id=? AND publish_at>? AND dispatched_at IS NULL',
        id,req.eventId,Date.now())
      check(result.changes,409,'Yalnız planlanmış duyurular iptal edilebilir.')
      audit(req,'news.cancel',id)
    })
    res.json({ok:true})
  })

  router.get('/alerts',(req,res)=>{
    const uid=requireRole(req).id
    const source=`FROM notifications n WHERE event_id=? AND user_id=? AND ${visibility}`
    const counts=one(`SELECT count(*) AS total,count(*)-count(read_at) AS unread ${source}`,req.eventId,uid)!
    const {page,pages,total,offset}=pagination(req.query.page,counts.total)
    const items=all(`SELECT id,subject,body,created_at,read_at ${source}
      ORDER BY id DESC LIMIT ? OFFSET ?`,req.eventId,uid,pageSize,offset)
    res.json({page,pages,total,unread:counts.unread,items:items.map(({read_at,...row})=>({...row,read:!!read_at}))})
  })

  router.post('/alerts/read',(req,res)=>{
    const uid=requireRole(req).id
    const {id}=z.strictObject({id:z.int().positive().optional()}).parse(req.body)
    const params=[req.eventId,uid,id??null,id??null]
    const where=`n.event_id=? AND n.user_id=? AND (? IS NULL OR n.id=?) AND ${visibility}`
    tx(()=>{
      if (id) check(one('SELECT 1 FROM notifications n WHERE '+where,...params),404,'Bildirim bulunamadı.')
      run('UPDATE notifications AS n SET read_at=? WHERE n.read_at IS NULL AND '+where,Date.now(),...params)
      run(`INSERT OR IGNORE INTO announcement_reads
            SELECT substr(n.dedupe,6),n.user_id FROM notifications n
            WHERE n.dedupe LIKE 'post:%' AND ${where}`,...params)
    })
    res.json({ok:true})
  })

  router.get('/alerts/manage',(req,res)=>{
    requireRole(req,'organizator')
    const status=mailState.default('all').parse(req.query.status)
    const history=pagination(req.query.newsPage,one('SELECT count(*) AS n FROM announcements WHERE event_id=?',req.eventId)!.n)
    const news=all(`SELECT id,title,text,role,label,publish_at,dispatched_at,email FROM announcements
      WHERE event_id=? ORDER BY publish_at DESC,id LIMIT ? OFFSET ?`,req.eventId,pageSize,history.offset)
    const templates=all('SELECT category,subject,body FROM mail_templates WHERE event_id=?',req.eventId)
    const jobSource=`WITH jobs AS (
      SELECT id,subject,user_id,attempts,created_at,sent_at,
        CASE WHEN status<>'sent' AND expires_at<=? THEN 'expired' ELSE status END AS state
      FROM mail_outbox WHERE event_id=? AND (private=0 OR subject<>''))`
    const now=Date.now()
    const counts:Record<string,number>={all:0,sent:0,failed:0,queued:0,sending:0,expired:0}
    for (const row of all(`${jobSource} SELECT state,count(*) AS n FROM jobs GROUP BY state`,now,req.eventId)) {
      counts[row.state]=row.n
      counts.all+=row.n
    }
    const deliveries=pagination(req.query.mailPage,counts[status])
    const mail=all(`${jobSource} SELECT m.id,m.subject,u.email,m.state AS status,m.attempts,m.created_at,m.sent_at
      FROM jobs m JOIN users u ON u.id=m.user_id WHERE (?='all' OR m.state=?)
      ORDER BY m.id DESC LIMIT ? OFFSET ?`,now,req.eventId,status,status,pageSize,deliveries.offset)
    res.json({newsPage:history.page,newsPages:history.pages,mailPage:deliveries.page,mailPages:deliveries.pages,counts,
      news:news.map(n=>({...n,email:!!n.email})),smtp:smtpConfigured(),
      templates:Object.entries(categories).map(([category,label])=>({
        category,label,...(templates.find(t=>t.category===category)??defaultMail)
      })),
      mail:mail.map(({email,...row})=>({...row,recipient:email.slice(0,1)+'•••@'+email.split('@').pop()}))})
  })

  router.post('/alerts/templates',(req,res)=>{
    requireRole(req,'organizator')
    const template=templateSchema.parse(req.body)
    tx(()=>{
      run(`INSERT INTO mail_templates(event_id,category,subject,body) VALUES(?,?,?,?)
          ON CONFLICT(event_id,category) DO UPDATE SET subject=excluded.subject,body=excluded.body`,
        req.eventId,template.category,template.subject,template.body)
      audit(req,'mail.template',template.category)
    })
    res.json({ok:true})
  })

  router.post('/alerts/retry',(req,res)=>{
    requireRole(req,'organizator')
    const {id}=z.strictObject({id:z.int().positive()}).parse(req.body)
    tx(()=>{
      const changed=run(`UPDATE mail_outbox SET status='queued',next_at=?
        WHERE event_id=? AND id=? AND (private=0 OR subject<>'') AND status='failed' AND (expires_at IS NULL OR expires_at>?)`,
        Date.now(),req.eventId,id,Date.now()).changes
      check(changed,409,'Yalnız başarısız gönderimleri yeniden deneyebilirsin.')
      audit(req,'mail.retry',String(id))
    })
    res.json({ok:true})
  })
}

export function seed() {
  const today=Date.now()
  const deadline=one<{deadline:string}>("SELECT deadline FROM events WHERE id='2027'")!.deadline
  const lastDay=new Date(deadline+'T23:59:00+03:00').toLocaleDateString('tr-TR',{dateStyle:'long',timeZone:'Europe/Istanbul'})
  const examples=[
    ['2027','rota','Program','Atölye programı hazır','Programdan oturumun saatine, eğitmenine ve salonuna bak. Kamp boyunca atölyelerde ilk oyununu adım adım oluşturacaksın.'],
    ['2027','basvuru','Başvuru','Jam Adası’na başvurular açıldı',`Balıkesir Üniversitesi öğrencileri programlama veya oyun tasarımı alanında bireysel başvuru yapabilir. Güncel transkriptini PDF olarak hazırla. Son gün ${lastDay}, saat 23.59.`],
    ['2027','oyunlar','Arşiv','Geçen yılın oyunları yeniden sahnede','2026’nın teması “Yönünü Bul” idi. Geçen yılın ödüllerini ve yarışmaya katılan oyunları etkinlik arşivinde inceleyebilirsin.'],
    ['kis','kis-teslim','Game Jam','Oyun teslimini son saate bırakma','Takımınla birlikte teslim sayfasını kontrol et. Son sürümünüzü jüriye sunmak için kesinleştirmeyi unutma.'],
    ['2026','yaz','Arşiv','2026 kampının sonuçları açıklandı','Yarışmanın sonuçlarını etkinlik arşivinde bulabilirsin.']
  ]
  examples.forEach(([eventId,id,label,title,text],i)=>{
    const at=eventId==='2026'?Date.parse('2026-05-17T20:00:00+03:00'):today-i*86_400_000
    run(`INSERT INTO announcements(id,event_id,title,text,label,role,email,publish_at,dispatched_at)
      VALUES(?,?,?,?,?,'all',0,?,?)`,id,eventId,title,text,label,at,at)
  })
}

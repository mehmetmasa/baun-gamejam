import type {Request, Router} from 'express'
import {z} from 'zod'
import {db, all, one, run, tx, check, audit, requireRole} from './base.ts'

const bodyKey = {
  userId: z.number().int().positive(),
  lessonId: z.number().int().positive(),
  version: z.number().int().nonnegative()
}
const rate = z.number().int().min(0).max(100_000_000)
const minutes = z.number().int().min(1).max(1440)
const changeRate = z.strictObject({
  userId: bodyKey.userId, role: z.enum(['egitmen','yardimci']).optional(),
  rate, version: bodyKey.version.optional()
})
const actual = z.strictObject({...bodyKey, minutes, rate: rate.nullable().optional()})
const override = z.strictObject({...bodyKey, rate: rate.nullable()})
const approve = z.strictObject(bodyKey)
const correct = z.strictObject({...bodyKey, minutes, reason: z.string().trim().min(6).max(500)})
const markPaid = z.strictObject({...bodyKey, paidOn: z.iso.date(), note: z.string().trim().min(3).max(500)})
const queryId = z.coerce.number().int().positive()
const staffQuery = z.object({userId: queryId.optional()})
const historyQuery = z.object({userId: queryId, lessonId: queryId})
const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Istanbul'}).format(new Date())

interface PayRow {
  eventId: string
  userId: number
  name: string
  avatar: number
  role: 'egitmen' | 'yardimci'
  lessonId: number
  title: string
  day: string
  time: string
  planned: number
  minutes: number|null
  rate: number|null
  defaultRate: number|null
  rateVersion: number
  customRate: number|null
  version: number
  status: 'pending'|'approved'|'paid'
  amount: number
  paidOn: string|null
  note: string|null
}

// Only a pending item may inherit its hourly tariff. Approval stores the current
// price in the ledger. Arithmetic is performed in integer kuruş, rounded once.
const schema = `
  CREATE TABLE IF NOT EXISTS pay_rates (
    event_id TEXT NOT NULL REFERENCES events(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK(role IN ('egitmen','yardimci')),
    rate INTEGER NOT NULL CHECK(rate BETWEEN 0 AND 100000000),
    version INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (event_id,user_id,role)
  );
  CREATE TABLE IF NOT EXISTS payments (
    event_id TEXT NOT NULL REFERENCES events(id),
    lesson_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK(role IN ('egitmen','yardimci')),
    minutes INTEGER CHECK(minutes BETWEEN 1 AND 1440),
    rate INTEGER CHECK(rate BETWEEN 0 AND 100000000),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','paid')),
    amount INTEGER GENERATED ALWAYS AS (
      CASE WHEN status='pending' THEN 0 ELSE (minutes*rate+30)/60 END
    ) STORED,
    paid_on TEXT, note TEXT,
    version INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (event_id,lesson_id,user_id),
    FOREIGN KEY(lesson_id,user_id) REFERENCES lesson_staff(lesson_id,user_id),
    CHECK(status='pending' OR (minutes IS NOT NULL AND rate IS NOT NULL)),
    CHECK((status='paid' AND paid_on IS NOT NULL AND note IS NOT NULL)
       OR (status!='paid' AND paid_on IS NULL AND note IS NULL))
  );
  CREATE INDEX IF NOT EXISTS payments_staff ON payments(event_id,user_id,status);
  CREATE TABLE IF NOT EXISTS pay_history (
    id INTEGER PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES events(id),
    lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL,
    user_id INTEGER NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK(role IN ('egitmen','yardimci')),
    actor_id INTEGER NOT NULL REFERENCES users(id),
    action TEXT NOT NULL CHECK(action IN ('rate','actual','override','approve','correct','paid')),
    reason TEXT,
    before_minutes INTEGER, after_minutes INTEGER,
    before_rate INTEGER, after_rate INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS pay_history_record ON pay_history(event_id,user_id,lesson_id,id);
  CREATE VIEW IF NOT EXISTS pay_rows AS
    SELECT l.event_id AS eventId, l.id AS lessonId, l.title, l.day, l.time,
      l.minutes AS planned, s.user_id AS userId, s.role, u.name, u.avatar,
      p.minutes, r.rate AS defaultRate, COALESCE(r.version,0) AS rateVersion,
      COALESCE(p.rate,r.rate) AS rate,
      CASE WHEN p.status='pending' THEN p.rate END AS customRate,
      COALESCE(p.status,'pending') AS status, COALESCE(p.amount,0) AS amount,
      p.paid_on AS paidOn, p.note,
      CASE WHEN p.rate IS NOT NULL THEN p.version
           ELSE max(COALESCE(p.version,0),COALESCE(r.version,0)) END AS version
    FROM lesson_staff s
    JOIN lessons l ON l.id=s.lesson_id
    JOIN users u ON u.id=s.user_id
    LEFT JOIN pay_rates r ON r.event_id=l.event_id AND r.user_id=s.user_id AND r.role=s.role
    LEFT JOIN payments p ON p.event_id=l.event_id AND p.lesson_id=l.id AND p.user_id=s.user_id;
`

export function payTotals(eventId: string) {
  return one<{cost:number,paid:number,minutes:number}>(`
    SELECT COALESCE(SUM(amount),0) AS cost,
      COALESCE(SUM(CASE WHEN status='paid' THEN amount ELSE 0 END),0) AS paid,
      COALESCE(SUM(minutes),0) AS minutes
    FROM payments WHERE event_id=? AND status IN ('approved','paid')`, eventId)!
}

function rows(eventId: string, userId?: number) {
  return all<PayRow>(`SELECT * FROM pay_rows WHERE eventId=? AND (? IS NULL OR userId=?)
    ORDER BY name,userId,day,time,lessonId`, eventId,userId??null,userId??null)
}

function ended(row: PayRow, duration: number) {
  return Date.parse(row.day+'T'+row.time+'+03:00') + duration*60_000 <= Date.now()
}

function getRow(req: Request, key: z.infer<typeof approve>, ownTime=false) {
  const who = requireRole(req,...(ownTime ? ['organizator','egitmen','yardimci'] : ['organizator']))
  const manager = who.admin || who.roles.includes('organizator')
  check(manager || who.id===key.userId, 403, 'Yalnızca kendi süreni bildirebilirsin.')
  check(ownTime || who.id!==key.userId, 403, 'Kendi hakedişini başka bir organizatör yönetmeli.')
  const row = one<PayRow>('SELECT * FROM pay_rows WHERE eventId=? AND userId=? AND lessonId=?',
    req.eventId,key.userId,key.lessonId)
  check(row,404,'Bu etkinlikte böyle bir eğitim görevi yok.')
  check(who.id!==row.userId||who.roles.includes(row.role),403,'Bu atölyedeki eğitim görevin artık etkin değil.')
  check(row.version===key.version,409,'Kayıt değişti. Sayfayı yenileyip tekrar dene.')
  return row
}

// History IDs also serve as monotonically increasing concurrency tokens. A
// changed default invalidates a pending approval but cannot affect a locked price.
function revision(req: Request, row: Pick<PayRow,'userId'|'role'|'rate'> & Partial<PayRow>,
  action:string, nextMinutes:number|null, nextRate:number|null, reason:string|null=null) {
  const {lastInsertRowid} = run(`INSERT INTO pay_history
    (event_id,lesson_id,user_id,role,actor_id,action,reason,before_minutes,after_minutes,before_rate,after_rate,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,req.eventId,row.lessonId??null,row.userId,row.role,req.user!.id,
    action,reason,row.minutes??null,nextMinutes,row.rate,nextRate,Date.now())
  audit(req,'pay.'+action,'pay_history/'+lastInsertRowid)
  return lastInsertRowid
}

function stage(req: Request, action:'override'|'actual') {
  const input = action==='actual' ? actual.parse(req.body) : override.parse(req.body)
  const row = getRow(req,input,action==='actual')
  check(row.status==='pending',409,'Onaylanan kayıtlar kilitlidir. Süre düzeltmesi için gerekçe gir.')
  if(input.rate!==undefined) {
    requireRole(req,'organizator')
    check(req.user!.id!==row.userId,403,'Kendi tarifeni başka bir organizatör yönetmeli.')
  }
  const time = 'minutes' in input ? input.minutes : row.minutes
  if(time!==null) check(ended(row,time),409,'Gerçekleşen süre henüz dolmadı.')
  const price = input.rate===undefined ? row.customRate : input.rate
  const version = revision(req,row,action,time,price??row.defaultRate)
  // Clearing an advance tariff must also unlock the schedule when no time
  // has been logged yet. Its audit entry remains even if the lesson is removed.
  if(time===null && price===null) {
    run('DELETE FROM payments WHERE event_id=? AND lesson_id=? AND user_id=? AND status=\'pending\'',
      req.eventId,row.lessonId,row.userId)
    return {version:row.rateVersion}
  }
  run(`INSERT INTO payments(event_id,lesson_id,user_id,role,minutes,rate,version)
       VALUES(?,?,?,?,?,?,?) ON CONFLICT(event_id,lesson_id,user_id)
       DO UPDATE SET minutes=excluded.minutes,rate=excluded.rate,version=excluded.version`,
    req.eventId,row.lessonId,row.userId,row.role,time,price,version)
  return {version}
}

const states = {pending:'Onay bekliyor',approved:'Onaylandı',paid:'Ödendi'}
function statusLabel(row:PayRow) {
  if(row.status==='pending'&&row.minutes===null)return ended(row,0)?'Süre bekleniyor':'Planlandı'
  return states[row.status]
}
function csvCell(value:unknown) {
  const content = String(value??'').replace(/[\r\n\t]/g,' ').replaceAll('"','""')
  return '"' + (/^\s*[=+@-]/.test(content) ? "'" : '') + content + '"'
}

export function install(router: Router) {
  db.exec(schema)
  router.get('/pay',(req,res)=>{
    const who = requireRole(req,'organizator','egitmen','yardimci')
    const manager = who.admin || who.roles.includes('organizator')
    const {userId} = staffQuery.parse(req.query)
    check(manager || !userId || userId===who.id,403,'Yalnızca kendi hakedişlerini görebilirsin.')
    const records=rows(req.eventId,manager?userId:who.id).map(r=>({
      ...r,statusLabel:statusLabel(r),canReport:ended(r,0)&&(who.id!==r.userId||who.roles.includes(r.role))
    }))
    res.json({manager,today:today(),rows:records})
  })

  router.get('/pay/history',(req,res)=>{
    requireRole(req,'organizator')
    const {userId,lessonId} = historyQuery.parse(req.query)
    const row = one<PayRow>('SELECT * FROM pay_rows WHERE eventId=? AND userId=? AND lessonId=?',
      req.eventId,userId,lessonId)
    check(row,404,'Bu etkinlikte böyle bir eğitim görevi yok.')
    const history = all(`SELECT h.action,h.reason,h.created_at AS createdAt,u.name AS actor,
      h.before_minutes AS beforeMinutes,h.after_minutes AS afterMinutes,
      h.before_rate AS beforeRate,h.after_rate AS afterRate
      FROM pay_history h JOIN users u ON u.id=h.actor_id
      WHERE h.event_id=? AND h.user_id=? AND h.role=? AND (h.lesson_id=? OR h.action='rate')
      ORDER BY h.id DESC`,req.eventId,userId,row.role,lessonId)
    res.json({history})
  })

  router.post('/pay/rate',(req,res)=>{
    const who = requireRole(req,'organizator')
    const input = changeRate.parse(req.body)
    check(input.userId!==who.id,403,'Kendi tarifeni başka bir organizatör yönetmeli.')
    res.json(tx(()=>{
      const available = all<Pick<PayRow,'role'>>(`SELECT DISTINCT role FROM pay_rows
        WHERE eventId=? AND userId=?`,req.eventId,input.userId)
      check(available.length>0,404,'Bu etkinlikte eğitmen görevi bulunamadı.')
      const role = input.role ?? (available.length===1 ? available[0].role : null)
      check(role && available.some(r=>r.role===role),400,'Geçerli bir eğitim görevi seç.')
      const current = one<{rate:number,version:number}>(`SELECT rate,version FROM pay_rates
        WHERE event_id=? AND user_id=? AND role=?`,req.eventId,input.userId,role)
      check(input.version===undefined || input.version===(current?.version??0),409,'Tarife değişti. Sayfayı yenile.')
      const version = revision(req,{userId:input.userId,role,rate:current?.rate??null},'rate',null,input.rate)
      run(`INSERT INTO pay_rates(event_id,user_id,role,rate,version) VALUES(?,?,?,?,?)
        ON CONFLICT(event_id,user_id,role) DO UPDATE SET rate=excluded.rate,version=excluded.version`,
        req.eventId,input.userId,role,input.rate,version)
      return {version}
    }))
  })

  router.post('/pay/actual',(req,res)=>res.json(tx(()=>stage(req,'actual'))))
  router.post('/pay/override',(req,res)=>res.json(tx(()=>stage(req,'override'))))

  router.post('/pay/approve',(req,res)=>{
    res.json(tx(()=>{
      const row = getRow(req,approve.parse(req.body))
      check(row.status==='pending' && row.minutes!==null && row.rate!==null,409,
        'Onay için gerçekleşen süre ve tarife gerekli.')
      check(ended(row,row.minutes),409,'Gerçekleşen süre henüz dolmadı.')
      const version = revision(req,row,'approve',row.minutes,row.rate)
      run(`UPDATE payments SET status='approved',rate=?,version=?
          WHERE event_id=? AND lesson_id=? AND user_id=?`,
        row.rate,version,req.eventId,row.lessonId,row.userId)
      return {version}
    }))
  })

  router.post('/pay/correct',(req,res)=>{
    res.json(tx(()=>{
      const input = correct.parse(req.body)
      const row = getRow(req,input)
      check(row.status==='approved',409,'Yalnızca onaylanmış ve henüz ödenmemiş süre düzeltilebilir.')
      check(ended(row,input.minutes),409,'Gerçekleşen süre henüz dolmadı.')
      check(input.minutes!==row.minutes,400,'Yeni süre önceki süreden farklı olmalı.')
      const version = revision(req,row,'correct',input.minutes,row.rate,input.reason)
      run(`UPDATE payments SET minutes=?,version=? WHERE event_id=? AND lesson_id=? AND user_id=?`,
        input.minutes,version,req.eventId,row.lessonId,row.userId)
      return {version}
    }))
  })

  router.post('/pay/paid',(req,res)=>{
    res.json(tx(()=>{
      const input = markPaid.parse(req.body)
      const row = getRow(req,input)
      check(row.status==='approved',409,'Ödemeden önce hakedişi onayla. Ödenmiş kayıtlar değiştirilemez.')
      check(input.paidOn>=row.day && input.paidOn<=today(),400,'Ödeme tarihi ders günü ile bugün arasında olmalı.')
      const version = revision(req,row,'paid',row.minutes,row.rate)
      run(`UPDATE payments SET status='paid',paid_on=?,note=?,version=?
        WHERE event_id=? AND lesson_id=? AND user_id=?`,
        input.paidOn,input.note,version,req.eventId,row.lessonId,row.userId)
      return {version}
    }))
  })

  router.get('/pay.csv',(req,res)=>{
    requireRole(req,'organizator')
    const amounts = (n:number|null)=> n===null ? '' : (n/100).toFixed(2).replace('.',',')
    const {userId,status}=staffQuery.extend({status:z.enum(['pending','approved','paid']).optional()}).parse(req.query)
    const list=rows(req.eventId,userId).filter(r=>!status||r.status===status)
    const staff=new Map<number,{name:string,planned:number,actual:number,minutes:number,cost:number,paid:number}>()
    const totals={minutes:0,cost:0,paid:0}
    for(const r of list){
      const person=staff.get(r.userId)??{name:r.name,planned:0,actual:0,minutes:0,cost:0,paid:0}
      staff.set(r.userId,person)
      person.planned+=r.planned
      person.actual+=r.minutes??0
      if(r.status==='pending')continue
      for(const entry of [person,totals]){
        entry.minutes+=r.minutes??0
        entry.cost+=r.amount
        if(r.status==='paid')entry.paid+=r.amount
      }
    }
    const data = [
      ['Ad soyad','Görev','Eğitim','Tarih','Plan (dk)','Gerçekleşen (dk)','Saatlik (TL)','Hakediş (TL)','Durum','Ödeme tarihi','Açıklama'],
      ...list.map(r=>[r.name,r.role==='egitmen'?'Eğitmen':'Yardımcı eğitmen',r.title,r.day,
        r.planned,r.minutes,amounts(r.rate),r.status==='pending'?'':amounts(r.amount),statusLabel(r),r.paidOn,r.note]),
      ['Toplam onaylanan','','','','',totals.minutes,'',amounts(totals.cost)],
      ['Toplam ödenen','','','','','','',amounts(totals.paid)],
      ['Ödenecek','','','','','','',amounts(totals.cost-totals.paid)],
      [],
      ['Ad soyad','Planlanan (dk)','Bildirilen (dk)','Onaylı süre (dk)','Hakediş (TL)','Ödenen (TL)','Ödenecek (TL)'],
      ...[...staff.values()].map(s=>[s.name,s.planned,s.actual,s.minutes,amounts(s.cost),amounts(s.paid),amounts(s.cost-s.paid)])
    ]
    audit(req,'pay.export')
    res.attachment('hakedis.csv').type('text/csv').send('\uFEFF'+data.map(r=>r.map(csvCell).join(';')).join('\r\n'))
  })
}

export function seed() {
  for(const eventId of ['2027','kis','2026']) {
    run(`INSERT OR IGNORE INTO pay_rates(event_id,user_id,role,rate)
      VALUES(?,5,'egitmen',90000),(?,6,'yardimci',45000)`,eventId,eventId)
    if(eventId==='2027') continue
    for(const userId of [5,6]) {
      const completed = rows(eventId,userId).filter(r=>ended(r,r.planned))
      completed.forEach((row,i)=>{
        if(eventId==='kis' && i>2) return
        const status = eventId==='2026'||i===0 ? 'paid' : i===1 ? 'approved' : 'pending'
        run(`INSERT OR IGNORE INTO payments(event_id,lesson_id,user_id,role,minutes,rate,status,paid_on,note)
          VALUES(?,?,?,?,?,?,?,?,?)`,eventId,row.lessonId,userId,row.role,row.planned,
          status==='pending'?null:row.rate,status,status==='paid'?row.day:null,
          status==='paid'?'Örnek banka ödemesi':null)
      })
    }
  }
}

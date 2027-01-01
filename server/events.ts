import { createHash, randomUUID } from 'node:crypto'
import type { Router } from 'express'
import { z } from 'zod'
import { all, audit, check, db, event, one, requireRole, run, tx, type EventRow } from './base.ts'
import { install as installArchive, snapshotStaff } from './archive.ts'
import { copyJamRules } from './teams.ts'
import { issueDue } from './docs.ts'
import { juryPolicy } from './games.ts'

const scene = z.enum(['ada','aksam','amfi','atolye','degirmen','gece','iskele','kutuphane','liman','teras','yelken',
  'kare-1','kare-2','kare-3','kare-4','kare-5','kare-6'])
const text = (length:number) => z.string().trim().min(1).max(length)
const dates = {
  start:z.iso.date(),
  end:z.iso.date(),
  deadline:z.iso.date()
}
const basic = {name:text(90), place:text(150), ...dates}
const createSchema = z.strictObject({...basic, source:text(64).optional()})
const phase = z.enum(['application','camp','jam','results'])

// Explicit allow list shared by the public response and the editing form.
// Do not forward the database JSON: other modules may store private settings.
const visual = z.object({
  description:z.string().trim().max(2500),
  contact:z.union([z.literal(''),z.email().max(180)]),
  rules:z.string().trim().max(6000),
  faq:z.array(z.strictObject({question:text(180),answer:text(1500)})).max(25),
  color:z.string().regex(/^#[a-fA-F0-9]{6}$/).refine(hex => {
    // Limit accents to colours readable against dark ink.
    const [r,g,b] = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    const linear = (v:number)=>v<=0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4
    return .2126*linear(r)+.7152*linear(g)+.0722*linear(b) >= .42
  }, 'Yazının okunabilmesi için daha açık bir vurgu rengi seçin.'),
  font:z.enum(['sans','serif','display']),
  logo:z.enum(['boat','waves','gamepad-2','sailboat','compass']),
  cover:scene, background:scene, layout:z.enum(['map','compact']), countdown:z.boolean(),
  quotaProgrammer:z.int().min(0).max(10000), quotaDesigner:z.int().min(0).max(10000),
  replyHours:z.int().min(1).max(720),
  jamStart:z.int().positive(), jamEnd:z.int().positive()
})
type Config = z.infer<typeof visual>
const updateSchema = z.strictObject({
  ...basic, phase, state:z.enum(['draft','published','archived']),
  config:visual.strict(), revision:text(64)
})

const dayMs = 86_400_000
const midnight = (day:string) => Date.parse(day+'T00:00:00+03:00')
const trDay = (ms:number) => new Date(ms + 3*3600000).toISOString().slice(0,10)
function defaultJam(start:string,end:string) {
  const jamEnd = midnight(end) + 16 * 3600000
  return {jamEnd, jamStart:Math.max(midnight(start)+9*3600000, jamEnd-2*dayMs)}
}
function defaults(start:string,end:string):Config {
  return {
    description:'Oyun programlama ve tasarım atölyelerinin ardından takımınla bir oyun geliştir.',
    rules:'Başvuru bireyseldir. Takımınla geliştirdiğin oyunda yalnızca kullanma hakkınız olan içeriklere yer verin.',
    contact:'', faq:[], color:'#ffd05b', font:'display', logo:'boat', cover:'ada', background:'aksam', layout:'map',
    countdown:true, quotaProgrammer:16, quotaDesigner:8, replyHours:72, ...defaultJam(start,end)
  }
}
export function publicConfig(row:EventRow):Config {
  return visual.parse({...defaults(row.start,row.end), ...JSON.parse(row.config)})
}

function editable(row:EventRow) {
  const safe = {...row,config:publicConfig(row)}
  return {...safe,revision:createHash('sha256').update(JSON.stringify(safe)).digest('hex')}
}

function insert(row:Omit<EventRow,'config'>,overrides:Partial<Config>={}) {
  const config = visual.parse({...defaults(row.start,row.end), ...overrides})
  run(`INSERT INTO events(id,name,start,end,deadline,place,state,phase,config)
       VALUES(?,?,?,?,?,?,?,?,?)`,row.id,row.name,row.start,row.end,row.deadline,row.place,row.state,row.phase,JSON.stringify(config))
}

const main = {id:'2027',name:'Jam Adası',start:'2027-05-10',end:'2027-05-16',deadline:'2027-04-25',
  place:'Çağış Kampüsü, Balıkesir',state:'published',phase:'application'} as const

export function seedStarter() {
  if (one('SELECT id FROM events LIMIT 1')) return
  const now = Date.now()
  insert({...main, start:trDay(now+30*dayMs),end:trDay(now+36*dayMs),deadline:trDay(now+15*dayMs)})
}

export function seed() {
  const now = Date.now()
  insert(main,{
    description:'Balıkesir Üniversitesi öğrencilerine açık beş günlük atölye ve 48 saatlik oyun maratonu.',
    contact:'kamp@example.test'
  })
  insert({...main,id:'kis',name:'Kış Jam’i',phase:'jam',start:trDay(now-5*dayMs),end:trDay(now+dayMs),
    deadline:trDay(now-15*dayMs)}, {
    description:'Kış atölyeleri tamamlandı. Takımlar ilk oyunlarını jüriye sunmak için çalışıyor.',
    color:'#a9e3ea', cover:'gece', background:'teras', logo:'compass', layout:'compact',
    jamStart:now-dayMs,jamEnd:now+dayMs
  })
  insert({...main,id:'2026',start:'2026-05-11',end:'2026-05-17',deadline:'2026-04-25',phase:'results',state:'archived'}, {
    description:'Cuma akşamı amfide iki kelime duyuldu. “Yönünü Bul.” Kırk sekiz saat sonra bir tekne, bir deniz feneri ve bir uçurtma aynı perdede buluştu.',
    color:'#ffc79b', cover:'kare-5', background:'liman', logo:'sailboat', font:'serif', layout:'compact', countdown:false
  })
}

function validDates(data:{start:string,end:string,deadline:string}) {
  check(data.start >= '2000-01-01' && data.end <= '2199-12-31' && data.start <= data.end &&
    data.deadline <= data.start && data.deadline >= '1999-01-01', 422,
    'Son başvuru kamp başlangıcından, başlangıç ise bitişten sonra olamaz.')
}

function validateSchedule(row:EventRow,data:z.infer<typeof updateSchema>) {
  validDates(data)
  const {jamStart,jamEnd,quotaProgrammer,quotaDesigner} = data.config
  check(jamStart >= midnight(data.start) && jamStart < jamEnd && jamEnd < midnight(data.end)+dayMs,
    422, 'Yarışma başlangıcı ve bitişi sırayla kamp tarihleri içinde olmalı.')
  check(quotaProgrammer + quotaDesigner > 0,422,'En az bir kişilik kontenjan açın.')
  const prior = publicConfig(row)
  const configuredResults = one("SELECT json_extract(config,'$.resultsAt') AS moment FROM game_policies WHERE event_id=?",row.id)?.moment
  if (configuredResults) {
    check(jamEnd < configuredResults,409,'Teslimler sonuçlardan önce bitmeli. Önce jüri takvimini güncelleyin.')
  }
  if (Date.now() >= juryPolicy(row.id).resultsAt) {
    check(data.end===row.end && prior.jamEnd===jamEnd,409,'Sonuçları açıklanmış bir etkinliğin takvimi değiştirilemez.')
  }
  if (Date.now() >= prior.jamStart) {
    check(prior.jamStart === jamStart,409,'Başlamış bir yarışmanın açıklanma zamanı değiştirilemez.')
    check(jamEnd === prior.jamEnd,409,'Başlamış bir yarışmanın süresini Takımlar sayfasından uzatabilirsiniz.')
  }
  if (data.start !== row.start || data.end !== row.end) {
    check(!one(`SELECT 1 FROM lessons WHERE event_id=? AND day NOT BETWEEN ? AND ?
                UNION ALL SELECT 1 FROM activities WHERE event_id=? AND day NOT BETWEEN ? AND ? LIMIT 1`,
    row.id,data.start,data.end,row.id,data.start,data.end),409,
    'Yeni tarih aralığının dışında kalan program kayıtları var. Önce programı güncelleyin.')
  }
  for(const item of all(`SELECT track,count(*) used FROM applications
    WHERE event_id=? AND status IN ('accepted','invited') GROUP BY track`,row.id)) {
    check(item.used <= (item.track==='programmer'?quotaProgrammer:quotaDesigner),409,
      'Kontenjan, kesin kayıt ve davet sayısının altına indirilemez.')
  }
}

// Only carry rules across events. No users, applications, teams, payments,
// mail delivery records, files or secret competition theme are copied.
function copyRules(source:string,id:string) {
  const statements = [
    'INSERT INTO admission_rules(event_id,rules) SELECT ?,rules FROM admission_rules WHERE event_id=?',
    'INSERT INTO learning_settings(event_id,threshold,late_credit,qr_seconds) SELECT ?,threshold,late_credit,qr_seconds FROM learning_settings WHERE event_id=?',
    `INSERT INTO game_policies(event_id,config) SELECT ?,json_remove(config,'$.resultsAt') FROM game_policies WHERE event_id=?`,
    'INSERT INTO mail_templates(event_id,category,subject,body) SELECT ?,category,subject,body FROM mail_templates WHERE event_id=?',
    'INSERT INTO certificate_settings(event_id,minimum,automatic,templates) SELECT ?,minimum,automatic,templates FROM certificate_settings WHERE event_id=?'
  ]
  for (const sql of statements) run(sql,id,source)
  copyJamRules(source,id)
}

export function install(router:Router) {
  db.exec(`
    CREATE INDEX IF NOT EXISTS events_by_state_date ON events(state,start DESC);
    CREATE TRIGGER IF NOT EXISTS freeze_archived_event BEFORE UPDATE ON events
      WHEN OLD.state='archived' BEGIN SELECT RAISE(ABORT,'archived event'); END;
    CREATE TRIGGER IF NOT EXISTS keep_archived_event BEFORE DELETE ON events
      WHEN OLD.state='archived' BEGIN SELECT RAISE(ABORT,'archived event'); END;
  `)
  installArchive(router)
  router.get('/events/manage',(req,res)=>{
    requireRole(req,'organizator')
    res.json(editable(event(req)))
  })
  router.post('/events',(req,res)=>{
    const user = requireRole(req,'yonetici')
    check(user.admin,403,'Yalnızca sistem yöneticisi etkinlik oluşturabilir.')
    const {source,...fields} = createSchema.parse(req.body)
    validDates(fields)
    const id = randomUUID()
    tx(()=>{
      const previous = source && one<EventRow>('SELECT * FROM events WHERE id=?',source)
      check(!source || previous,404,'Kaynak etkinlik bulunamadı.')
      insert({id,...fields,state:'draft',phase:'application'},
        previous ? {...publicConfig(previous),...defaultJam(fields.start,fields.end)} : {})
      if (source) copyRules(source,id)
      audit(req,'event.create',id)
    })
    res.status(201).json({id})
  })
  router.post('/events/settings',(req,res)=>{
    const user = requireRole(req,'organizator')
    const data = updateSchema.parse(req.body)
    tx(()=>{
      const row = event(req)
      check(row.state !== 'archived',409,'Arşivlenmiş etkinlik değiştirilemez.')
      check(editable(row).revision === data.revision,409,'Ayarlar başka bir oturumda değişti. Sayfayı yenileyin.')
      if (row.state==='published' && data.state==='draft') {
        check(one("SELECT 1 FROM events WHERE id<>? AND state<>'draft' LIMIT 1",row.id),409,
          'Ana sayfa ve giriş ekranı için en az bir etkinlik görünür olmalı. Önce başka bir etkinlik yayımlayın.')
      }
      if (data.state === 'archived') {
        check(user.admin,403,'Arşivleme için sistem yöneticisi yetkisi gerekli.')
        check(row.state==='published' && data.phase==='results' && data.config.jamEnd<=Date.now() &&
          juryPolicy(row.id).resultsAt<=Date.now(),409,
          'Yalnızca yarışması bitmiş ve sonuçları açıklanmış bir etkinlik arşivlenebilir.')
      }
      validateSchedule(row,data)
      const config = JSON.stringify({...JSON.parse(row.config),...data.config})
      run(`UPDATE events SET name=?,place=?,start=?,end=?,deadline=?,state=?,phase=?,config=? WHERE id=?`,
        data.name,data.place,data.start,data.end,data.deadline,data.state==='archived'?'published':data.state,data.phase,config,row.id)
      if (data.state==='archived') {
        issueDue(row.id)
        snapshotStaff(row.id)
        run("UPDATE events SET state='archived' WHERE id=?",row.id)
      }
      audit(req,'event.update',row.id+' '+row.state+' → '+data.state+' / '+data.phase)
    })
    res.json({id:req.eventId})
  })
}

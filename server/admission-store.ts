import { z } from 'zod'
import { all, one, run, db, check, type EventRow } from './base.ts'

const label = z.string().trim().min(1).max(120)
const year = z.number().int().min(0).max(6)
const unique = (names: string[]) => new Set(names.map(s => s.toLocaleLowerCase('tr'))).size === names.length
const criteria = z.array(z.object({name:label, weight:z.number().positive().max(100)})).min(1).max(12)
  .refine(rows => unique(rows.map(c => c.name)), 'Ölçüt adlarını tekrarlamayın.')
  .refine(rows => Math.abs(rows.reduce((sum,c) => sum+c.weight, 0) - 100) < 1e-8, 'Ağırlıkların toplamı 100 olmalı.')

export const ruleSchema = z.strictObject({
  criteria, classBonus:z.number().min(0).max(20), priorBonus:z.number().min(0).max(20),
  priorityYears:z.array(year).max(7).refine(rows => new Set(rows).size===rows.length),
  faculties:z.array(z.object({name:label,departments:z.array(label).min(1).max(80).refine(unique)}))
    .min(1).max(40).refine(rows => unique(rows.map(c => c.name)), 'Fakülte adlarını tekrarlamayın.'),
  fields:z.array(z.object({label,required:z.boolean()})).max(12)
    .refine(rows => unique(rows.map(c => c.label)), 'Alan adlarını tekrarlamayın.')
})
export type Rules = z.infer<typeof ruleSchema>
const defaults: Rules = {
  criteria:[{name:'Motivasyon',weight:40},{name:'Portfolyo',weight:35},{name:'Deneyim',weight:25}],
  priorityYears:[2,3], classBonus:5, priorBonus:3,
  faculties:[
    {name:'Mühendislik Fakültesi', departments:['Bilgisayar Mühendisliği','Elektrik-Elektronik Mühendisliği','Makine Mühendisliği','Endüstri Mühendisliği','İnşaat Mühendisliği']},
    {name:'Güzel Sanatlar Fakültesi', departments:['Grafik Sanatlar','Resim','Baskı Sanatları']},
    {name:'Fen-Edebiyat Fakültesi', departments:['Matematik','Fizik','Kimya','Biyoloji']},
    {name:'Balıkesir Meslek Yüksekokulu',departments:['Bilgisayar Programcılığı','Grafik Tasarımı']},
    {name:'Necatibey Eğitim Fakültesi',departments:['Bilgisayar ve Öğretim Teknolojileri Eğitimi','Resim-İş Eğitimi','Müzik Eğitimi']}
  ],fields:[]
}
const text = z.string().trim().max(1500).default('')
export const track = z.enum(['programmer','designer'])
export const statuses = ['sent','invited','accepted','waitlist','rejected','declined','expired'] as const
export const applicationSchema = z.strictObject({
  name:z.string().trim().min(3).max(100), student_no:z.string().regex(/^\d{6,15}$/, 'Öğrenci numaran 6–15 rakam olmalı.'),
  phone:z.string().min(10).max(16).regex(/^\+?\d{10,15}$/, 'Telefon numaranı kontrol et.'),
  faculty:label, department:label, year, gpa:z.number().min(0).max(4), track,
  transcript:z.string().min(1).max(128), github:z.string().trim().regex(/^(?:https:\/\/github\.com\/[A-Za-z0-9][A-Za-z0-9-]{0,38}\/?|)$/, 'GitHub profil adresini gir.').default(''),
  portfolio:z.union([z.literal(''),z.url({protocol:/^https$/}).max(500)]).default(''),
  experience:text, tools:text, motivation:text, extras:z.array(z.string().trim().max(1000)).max(12).default([])
})
type Entry = z.infer<typeof applicationSchema>
export type Candidate = Omit<Entry, 'transcript'> & {
  transcript:string|null; event_id:string; id:number; user_id:number; email:string;
  submitted_at:number; status:typeof statuses[number]; verified:number; expires_at:number|null; reason:string
}
export type Ranked = Candidate & {score:number|null; reviews:number; prior:boolean; review:{ratings:number[];note:string}|null}

export function migrate(){
  db.function('admission_lower',{deterministic:true},s=>String(s).toLocaleLowerCase('tr'))
  db.exec(`
    CREATE TABLE IF NOT EXISTS admission_rules (
      event_id TEXT PRIMARY KEY REFERENCES events(id), rules TEXT NOT NULL CHECK(json_valid(rules))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS admission_drafts (
      event_id TEXT NOT NULL REFERENCES events(id), user_id INTEGER NOT NULL REFERENCES users(id),
      data TEXT NOT NULL CHECK(json_valid(data)), updated_at INTEGER NOT NULL,
      PRIMARY KEY (event_id,user_id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id), user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL, student_no TEXT NOT NULL, phone TEXT NOT NULL, faculty TEXT NOT NULL, department TEXT NOT NULL,
      year INTEGER NOT NULL CHECK(year BETWEEN 0 AND 6), gpa REAL NOT NULL CHECK(gpa BETWEEN 0 AND 4),
      track TEXT NOT NULL CHECK(track IN ('programmer','designer')), transcript TEXT REFERENCES files(id) ON DELETE SET NULL,
      github TEXT NOT NULL DEFAULT '', portfolio TEXT NOT NULL DEFAULT '', experience TEXT NOT NULL DEFAULT '',
      tools TEXT NOT NULL DEFAULT '', motivation TEXT NOT NULL DEFAULT '', extras TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(extras)),
      status TEXT NOT NULL DEFAULT 'sent' CHECK(status IN ('sent','invited','accepted','waitlist','rejected','declined','expired')),
      reason TEXT NOT NULL DEFAULT '', verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)),
      submitted_at INTEGER NOT NULL, expires_at INTEGER,
      UNIQUE(event_id,user_id), UNIQUE(event_id,student_no)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS applications_rank ON applications(event_id,status,track,submitted_at);
    CREATE INDEX IF NOT EXISTS applications_expiry ON applications(status,expires_at);
    CREATE INDEX IF NOT EXISTS applications_history ON applications(user_id,status);
    CREATE INDEX IF NOT EXISTS applications_number ON applications(student_no,status);
    CREATE TABLE IF NOT EXISTS admission_reviews (
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      reviewer INTEGER NOT NULL REFERENCES users(id), ratings TEXT NOT NULL CHECK(json_valid(ratings)),
      score REAL NOT NULL CHECK(score BETWEEN 0 AND 100), note TEXT NOT NULL, updated_at INTEGER NOT NULL,
      PRIMARY KEY (application_id,reviewer)
    ) STRICT;
  `)
}

export function getRules(eventId:string): Rules {
  const row=one('SELECT rules FROM admission_rules WHERE event_id=?',eventId)
  return row ? JSON.parse(row.rules) : defaults
}
export function updateRules(eventId:string, rules:Rules){
  const old=getRules(eventId)
  if (one('SELECT 1 FROM applications WHERE event_id=? LIMIT 1',eventId)){
    check(old.fields.every((f,i)=>rules.fields[i]?.label===f.label),409,'Mevcut yanıtların alanlarını koru. Yeni alanları listenin sonuna ekleyebilirsin.')
    if (JSON.stringify(rules.criteria)!==JSON.stringify(old.criteria)){
      check(!one('SELECT 1 FROM admission_reviews r JOIN applications a ON a.id=r.application_id WHERE a.event_id=? LIMIT 1', eventId),
        409,'Puan verilmiş bir etkinliğin ölçütleri değiştirilemez.')
    }
  }
  run('INSERT INTO admission_rules VALUES (?,?) ON CONFLICT(event_id) DO UPDATE SET rules=excluded.rules', eventId,JSON.stringify(rules))
}

export function saveEntry(eventId:string,userId:number,data:Entry,update:boolean) {
  const rules=getRules(eventId)
  check(rules.faculties.find(f=>f.name===data.faculty)?.departments.includes(data.department),
    400,'Fakülte ve bölümünü listeden seç.')
  check(data.extras.length===rules.fields.length && rules.fields.every((f,i)=>!f.required || data.extras[i]),
    400,'Başvuru alanlarını kontrol edip zorunlu soruları yanıtla.')
  const previous=one<Candidate>('SELECT * FROM applications WHERE event_id=? AND user_id=?',eventId,userId)
  if(update) check(previous?.status==='sent',409,'Yalnızca incelemedeki başvurunu güncelleyebilirsin.')
  else check(!previous,409,'Bu etkinlik için zaten bir başvurun var.')
  check(!one('SELECT 1 FROM applications WHERE event_id=? AND student_no=? AND user_id<>?',eventId,data.student_no,userId),409,
    'Bu öğrenci numarasıyla zaten başvuru yapılmış.')
  const values=[data.name,data.student_no,data.phone,data.faculty,data.department,data.year,data.gpa,data.track,
    data.transcript,data.github,data.portfolio,data.experience,data.tools,data.motivation,JSON.stringify(data.extras)]
  if(previous){
    // Verification and reviews concern the previous version of the transcript and answers.
    run(`UPDATE applications SET name=?,student_no=?,phone=?,faculty=?,department=?,year=?,gpa=?,track=?,transcript=?,
      github=?,portfolio=?,experience=?,tools=?,motivation=?,extras=?,verified=0 WHERE id=?`,...values,previous.id)
    run('DELETE FROM admission_reviews WHERE application_id=?',previous.id)
    return previous.id
  }
  const created=run(`INSERT INTO applications
    (name,student_no,phone,faculty,department,year,gpa,track,transcript,github,portfolio,experience,tools,motivation,extras,
     event_id,user_id,submitted_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,...values,eventId,userId,Date.now())
  run("INSERT OR IGNORE INTO roles(event_id,user_id,role) VALUES (?,?,'aday')",eventId,userId)
  run('DELETE FROM admission_drafts WHERE event_id=? AND user_id=?',eventId,userId)
  return created.lastInsertRowid
}

const rankFilter=z.object({
  status:z.union([z.enum(statuses),z.literal('')]).optional(),
  track:z.union([track,z.literal('')]).optional(),search:z.string().trim().max(120).optional(),
  page:z.coerce.number().int().min(1).max(100000).default(1),sort:z.enum(['score','recent']).default('score')
})
export function ranked(eventId:string,reviewer:number,query:unknown,paginate=true) {
  const filter=rankFilter.parse(query)
  const rules=getRules(eventId)
  const where=['a.event_id=?']
  const params:any[]=[eventId]
  if(filter.status){ where.push('a.status=?');params.push(filter.status) }
  if(filter.track){ where.push('a.track=?');params.push(filter.track) }
  if(filter.search){
    where.push("instr(admission_lower(a.name || ' ' || a.student_no || ' ' || a.department),admission_lower(?))>0")
    params.push(filter.search)
  }
  const condition=where.join(' AND ')
  const total=one(`SELECT count(*) n FROM applications a WHERE ${condition}`,...params)!.n
  const limit=12
  const page=Math.min(filter.page,Math.max(1,Math.ceil(total/limit)))
  const order=filter.sort==='recent' ? 'submitted_at DESC,id DESC' : 'score DESC,submitted_at ASC,id'
  const rows=all(`
    WITH base AS (
      SELECT a.*,u.email,u.active,
        EXISTS(SELECT 1 FROM applications prev JOIN events e ON e.id=prev.event_id
          WHERE (prev.user_id=a.user_id OR prev.student_no=a.student_no) AND prev.status='rejected'
            AND substr(e.start,1,4)<substr(current.start,1,4)) AS prior,
        (SELECT avg(score) FROM admission_reviews r WHERE r.application_id=a.id) AS avg_rating,
        (SELECT count(*) FROM admission_reviews r WHERE r.application_id=a.id) AS reviews,
        mine.ratings,mine.note
      FROM applications a JOIN users u ON u.id=a.user_id JOIN events current ON current.id=a.event_id
      LEFT JOIN admission_reviews mine ON mine.application_id=a.id AND mine.reviewer=?
      WHERE ${condition}
    )
    SELECT *,round(avg_rating + prior*? + CASE WHEN year IN (SELECT value FROM json_each(?)) THEN ? ELSE 0 END,2) score
    FROM base ORDER BY ${order} LIMIT ? OFFSET ?`,reviewer,...params,
    rules.priorBonus,JSON.stringify(rules.priorityYears),rules.classBonus,paginate?limit:-1,paginate?(page-1)*limit:0)
  return {
    total,page,limit,rules,
    rows:rows.map(({ratings,note,avg_rating,...row})=>({
      ...row,prior:!!row.prior,extras:JSON.parse(row.extras),review:ratings ? {ratings:JSON.parse(ratings),note} : null
    })) as (Ranked & {active:number})[]
  }
}

export function capacity(e:EventRow){
  const config=JSON.parse(e.config)
  const rows=all(`SELECT track,count(*) used FROM applications WHERE event_id=? AND status IN ('accepted','invited') GROUP BY track`,e.id)
  return (['programmer','designer'] as const).map(track=>({
    track, used:rows.find(row=>row.track===track)?.used??0,
    total:track==='programmer'?config.quotaProgrammer:config.quotaDesigner
  }))
}

export function seedEntries() {
  const now=Date.now()
  for (const id of ['2026','2027','kis']) {
    run('INSERT OR IGNORE INTO admission_rules(event_id,rules) VALUES (?,?)',id,JSON.stringify(defaults))
    const year=id==='2026'?2026:2027
    for(const userId of [1,2,3,4,11,12,10,...(id==='2026'?[15,16,17]:[])]){
      if (userId===10 && id==='kis') continue
      const design=userId===3||userId===12||userId===17
      const faculty=defaults.faculties[design?1:0]
      const status=userId===10?(id==='2026'?'rejected':'sent'):'accepted'
      run(`INSERT OR IGNORE INTO applications(event_id,user_id,name,student_no,phone,faculty,department,year,gpa,track,
          verified,submitted_at,status,motivation)
        SELECT ?,id,name,?,?,?,?,?,?,?,?,?,?,? FROM users WHERE id=?`,
        id,'202300'+String(userId).padStart(3,'0'),'05000000000',faculty.name,faculty.departments[0],
        Math.min(4,year-2025+userId%3),2.65+(userId%13)/10,design?'designer':'programmer',status==='sent'?0:1,
        (id==='2026'?Date.parse('2026-04-15'):now-86400000)+userId,status,
        design?'Çizimlerimi oynanabilir dünyalara dönüştürmek istiyorum.':'Takımımla bir bulmaca oyunu geliştirip yayımlamak istiyorum.',userId)
    }
  }
}

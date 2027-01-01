import type {Request, Router} from 'express'
import {z} from 'zod'
import {all, audit, check, db, event, notify, one, requireRole, run, tx} from './base.ts'
import {assertFile} from './files.ts'
import {payTotals} from './pay.ts'

// All monetary values are integer kuruş. Cash gifts are never copied into the ledger.
export function budgetTotals(eventId:string) {
  const {cost:fees} = payTotals(eventId)
  const {sponsorship} = one<{sponsorship:number}>(
    'SELECT coalesce(sum(cash),0) sponsorship FROM sponsors WHERE event_id=?',eventId)!
  const totals = one<{income:number,expense:number}>(`
    SELECT coalesce(sum(amount) FILTER (WHERE kind='Gelir'),0) income,
           coalesce(sum(amount) FILTER (WHERE kind='Gider'),0) expense
      FROM budget_items WHERE event_id=?`,eventId)!
  const income = totals.income + sponsorship
  const expense = totals.expense + fees
  return {income,expense,fees,sponsorship,balance:income-expense}
}

export function publicSponsors(eventId:string) {
  return all<{id:number,name:string,category:string,url:string|null,logo:string|null}>(
    'SELECT id,name,category,url,logo FROM sponsors WHERE event_id=? ORDER BY id',eventId)
}

export function getTeamEquipment(eventId:string,teamId:number) {
  return all<{kind:'equipment'|'workspace',name:string,location:string,qty:number}>(`
    SELECT kind,name,location,qty FROM ops_inventory
    WHERE event_id=? AND team_id=? ORDER BY kind DESC,name`,eventId,teamId)
}

const key = z.int().positive()
const text = (length:number)=> z.string().trim().min(1).max(length)
const quantity = z.int().min(1).max(99999)
const cents = z.int().min(0).max(99999999999)
const identity = {id:key.optional(),version:key.optional(),name:text(90)}
const schemas = {
  sponsors:z.strictObject({...identity,category:text(50),cash:cents,in_kind:z.string().trim().max(350).default(''),
    url:z.url({protocol:/^https$/}).max(500).refine(raw=>{
      const url = URL.parse(raw)
      return !!url && !url.username && !url.password && /^https:\/\//i.test(raw)
    }).nullable().default(null),
    logo:text(160).nullable().default(null)
  }),
  budget:z.strictObject({...identity,category:text(50),kind:z.enum(['Gelir','Gider']),amount:cents.positive()}),
  inventory:z.strictObject({...identity,kind:z.enum(['equipment','workspace']),qty:quantity,team_id:key.nullable(),location:text(90)}),
  meals:z.strictObject({...identity,date:z.iso.date(),time:z.iso.time({precision:-1}),menu:text(350),qty:quantity}),
  tasks:z.strictObject({...identity,date:z.iso.date(),person:key,done:z.boolean()})
}
const removal = z.strictObject({id:key,version:key})
const allocation = removal.extend({qty:quantity,team_id:key.nullable(),location:text(90)})
const tables = {budget:'budget_items',inventory:'ops_inventory',meals:'ops_meals',tasks:'ops_tasks',sponsors:'sponsors'} as const
type Collection = keyof typeof tables

function currentRow(req:Request,collection:Collection,id:number,version:number) {
  const row = one(`SELECT * FROM ${tables[collection]} WHERE id=? AND event_id=?`,id,req.eventId)
  check(row,404,'Bu etkinlikte böyle bir kayıt bulunamadı.')
  check(row.version===version,409,'Başka bir organizatör bu kaydı değiştirdi. Sayfayı yenileyip tekrar dene.')
  return row
}

function validateTeam(eventId:string, teamId:number|null) {
  if(teamId!==null) check(one('SELECT id FROM teams WHERE id=? AND event_id=? AND active=1',teamId,eventId),
    400,'Etkinliğe ait aktif bir takım seç.')
}

// Split a stock record under the same lock as its version and quantity checks.
// Each resulting row represents physical units in exactly one location.
function allocate(req:Request) {
  const {id,version,qty,location,team_id}=allocation.parse(req.body)
  const item=currentRow(req,'inventory',id,version)
  check(item.kind==='equipment',400,'Çalışma alanını bir bütün olarak düzenle.')
  validateTeam(req.eventId,team_id)
  check(team_id!==item.team_id,400,'Farklı bir takım veya ortak stok seç.')
  check(qty<=item.qty,409,'Stoktaki adetten fazla ekipman ayrılamaz.')
  let destination=id
  if(qty===item.qty) {
    run('UPDATE ops_inventory SET team_id=?,location=?,version=version+1 WHERE id=? AND event_id=?',
      team_id,location,id,req.eventId)
  } else {
    run('UPDATE ops_inventory SET qty=qty-?,version=version+1 WHERE id=? AND event_id=?',qty,id,req.eventId)
    destination=run(`INSERT INTO ops_inventory (event_id,name,kind,qty,location,team_id)
      VALUES (?,?,'equipment',?,?,?)`,req.eventId,item.name,qty,location,team_id).lastInsertRowid
  }
  audit(req,'ops.inventory.assign',JSON.stringify({id,destination,qty,from:item.team_id,to:team_id}))
  return {id:destination,version:destination===id?version+1:1,remaining:item.qty-qty}
}

function save(req:Request, collection:Collection) {
  const eventId = req.eventId
  const row = schemas[collection].parse(req.body)
  const {id,version,...fields} = row
  check(Boolean(id)===Boolean(version),400,'Kayıt ve sürüm bilgisini birlikte gönder.')
  const previous = id ? currentRow(req,collection,id,version!) : undefined
  if ('cash' in row) {
    check(row.cash>0 || row.in_kind,400,'Nakdi destek tutarı veya ayni destek açıklaması ekle.')
    check(!one('SELECT id FROM sponsors WHERE event_id=? AND ops_name(name)=ops_name(?) AND id<>?',
      eventId,row.name,id??0),409,'Bu sponsor kayıtlı. Desteği mevcut kayıttan güncelle.')
    if (row.logo && row.logo!==previous?.logo) assertFile(req,row.logo,'sponsor')
  }
  if ('team_id' in row) {
    validateTeam(eventId,row.team_id)
    if (row.kind==='workspace') {
      check(!one(`SELECT id FROM ops_inventory WHERE event_id=? AND kind='workspace'
        AND ops_name(location)=ops_name(?) AND ops_name(name)=ops_name(?) AND id<>?`,eventId,row.location,row.name,id??0),
        409,'Bu çalışma alanı kayıtlı. Tahsisi mevcut kayıttan güncelle.')
    }
  }
  if ('menu' in row) {
    const camp = event(req)
    check(row.date>=camp.start && row.date<=camp.end,400,'Öğün günü etkinlik tarihleri içinde olmalı.')
  }
  if ('person' in row) {
    check(one(`SELECT 1 FROM roles r JOIN users u ON u.id=r.user_id WHERE r.event_id=? AND r.role='organizator'
      AND u.active=1 AND r.user_id=?`,eventId,row.person),400,'Bu etkinlikte görevli bir organizatör seç.')
  }

  // The only SQL identifiers here are literal table names and keys of the strict schemas above.
  const table = tables[collection]
  const cols = Object.keys(fields)
  const values = Object.values(fields).map(value=>typeof value==='boolean'?Number(value):value)
  let recordId = id
  if (recordId) {
    run(`UPDATE ${table} SET ${cols.map(col=>col+'=?').join(',')},version=version+1 WHERE id=? AND event_id=? AND version=?`,
      ...values,recordId,eventId,version!)
  } else {
    recordId = run(`INSERT INTO ${table} (event_id,${cols.join(',')}) VALUES (?,${cols.map(()=>'?').join(',')})`,
      eventId,...values).lastInsertRowid
  }
  if ('person' in row && row.person!==previous?.person && row.person!==req.user?.id && !row.done) {
    notify(eventId,row.person,'Yeni organizasyon görevin',`${row.name} · Son gün ${row.date}. Organizasyon sayfasından takip edebilirsin.`)
  }
  audit(req,`ops.${collection}.${id?'update':'create'}`,String(recordId))
  return {id:recordId,version:(version??0)+1}
}

export function install(router:Router) {
  // SQLite NOCASE alone only matches ASCII. Keep its I/i equivalence, too.
  db.function('ops_name',{deterministic:true},value=>
    String(value).normalize('NFC').toLocaleLowerCase('tr-TR').replaceAll('ı','i').replace(/\s+/gu,' ').trim())
  db.exec(`
    CREATE TABLE IF NOT EXISTS sponsors(
      id INTEGER PRIMARY KEY AUTOINCREMENT,event_id TEXT NOT NULL REFERENCES events(id),
      name TEXT NOT NULL COLLATE NOCASE,category TEXT NOT NULL,url TEXT,logo TEXT REFERENCES files(id),
      cash INTEGER NOT NULL CHECK(cash>=0),in_kind TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,UNIQUE(event_id,name),CHECK(cash>0 OR length(in_kind)>0)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS budget_items(
      id INTEGER PRIMARY KEY AUTOINCREMENT,event_id TEXT NOT NULL REFERENCES events(id),
      name TEXT NOT NULL,category TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('Gelir','Gider')),
      amount INTEGER NOT NULL CHECK(amount>0),version INTEGER NOT NULL DEFAULT 1
    ) STRICT;
    CREATE INDEX IF NOT EXISTS budget_by_event ON budget_items(event_id,kind);
    CREATE TABLE IF NOT EXISTS ops_inventory(
      id INTEGER PRIMARY KEY AUTOINCREMENT,event_id TEXT NOT NULL REFERENCES events(id),
      name TEXT NOT NULL COLLATE NOCASE,kind TEXT NOT NULL CHECK(kind IN ('equipment','workspace')),
      qty INTEGER NOT NULL CHECK(qty>0),location TEXT NOT NULL COLLATE NOCASE,
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,version INTEGER NOT NULL DEFAULT 1
    ) STRICT;
    CREATE INDEX IF NOT EXISTS inventory_by_team ON ops_inventory(event_id,team_id);
    CREATE UNIQUE INDEX IF NOT EXISTS ops_single_workspace ON ops_inventory(event_id,location,name) WHERE kind='workspace';
    CREATE TABLE IF NOT EXISTS ops_meals(
      id INTEGER PRIMARY KEY AUTOINCREMENT,event_id TEXT NOT NULL REFERENCES events(id),
      name TEXT NOT NULL,date TEXT NOT NULL,time TEXT NOT NULL,menu TEXT NOT NULL,qty INTEGER NOT NULL CHECK(qty>0),
      version INTEGER NOT NULL DEFAULT 1
    ) STRICT;
    CREATE INDEX IF NOT EXISTS meals_by_event ON ops_meals(event_id,date,time);
    CREATE TABLE IF NOT EXISTS ops_tasks(
      id INTEGER PRIMARY KEY AUTOINCREMENT,event_id TEXT NOT NULL REFERENCES events(id),
      name TEXT NOT NULL,date TEXT NOT NULL,person INTEGER NOT NULL REFERENCES users(id),
      done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1)),version INTEGER NOT NULL DEFAULT 1
    ) STRICT;
    CREATE INDEX IF NOT EXISTS tasks_by_event ON ops_tasks(event_id,done,date);
  `)
  router.get('/ops/sponsors',(req,res)=>{
    if (event(req).state==='draft') requireRole(req,'organizator')
    res.json({sponsors:publicSponsors(req.eventId)})
  })
  router.get('/ops',(req,res)=>{
    requireRole(req,'organizator')
    const id = req.eventId
    res.json({
      budget:all('SELECT * FROM budget_items WHERE event_id=? ORDER BY id DESC',id),
      inventory:all('SELECT * FROM ops_inventory WHERE event_id=? ORDER BY kind DESC,name',id),
      meals:all('SELECT * FROM ops_meals WHERE event_id=? ORDER BY date,time',id),
      tasks:all(`SELECT t.*,u.name AS assignee,u.avatar FROM ops_tasks t JOIN users u ON t.person=u.id
        WHERE t.event_id=? ORDER BY done,date,t.id`,id).map(t=>({...t,done:Boolean(t.done)})),
      sponsors:all('SELECT * FROM sponsors WHERE event_id=? ORDER BY name',id),
      organizers:all(`SELECT u.id,u.name FROM users u JOIN roles r ON r.user_id=u.id
        WHERE r.event_id=? AND r.role='organizator' AND u.active=1 ORDER BY u.name`,id),
      teams:all(`SELECT t.id,t.name,COUNT(m.user_id) AS size FROM teams t
        LEFT JOIN team_members m ON m.team_id=t.id AND m.event_id=t.event_id
        WHERE t.event_id=? AND t.active=1 GROUP BY t.id ORDER BY t.name`,id),
      totals:budgetTotals(id)
    })
  })
  router.post('/ops/inventory/assign',(req,res)=>{
    requireRole(req,'organizator')
    res.json(tx(()=>allocate(req)))
  })
  for (const collection of Object.keys(tables) as Collection[]) {
    router.post('/ops/'+collection,(req,res)=>{
      requireRole(req,'organizator')
      res.json(tx(()=>save(req,collection)))
    })
    router.post('/ops/'+collection+'/remove',(req,res)=>{
      requireRole(req,'organizator')
      const {id,version} = removal.parse(req.body)
      tx(()=>{
        currentRow(req,collection,id,version)
        run(`DELETE FROM ${tables[collection]} WHERE id=? AND event_id=?`,id,req.eventId)
        audit(req,'ops.'+collection+'.remove',String(id))
      })
      res.json({ok:true})
    })
  }
}

export function seed() {
  for (const camp of all<{id:string,start:string,state:string}>('SELECT id,start,state FROM events')) {
    const {id,start} = camp
    const teams = all('SELECT id FROM teams WHERE event_id=? AND active=1 ORDER BY id',id)
    run(`INSERT INTO sponsors(event_id,name,category,cash,in_kind) VALUES
      (?,'Poyraz Yazılım','Ana sponsor',3500000,''),
      (?,'Kıyı Atölyesi','Donanım desteği',0,'6 çizim tableti ve 4 oyun kumandası')`,id,id)
    run(`INSERT INTO budget_items(event_id,name,kind,category,amount) VALUES
      (?,'Kamp desteği','Gelir','Üniversite',6000000),
      (?,'Yemek ve ara öğünler','Gider','İkram',2380000),
      (?,'Donanım kiralama','Gider','Ekipman',1150000),
      (?,'Ödül setleri','Gider','Ödüller',600000)`,id,id,id,id)
    run(`INSERT INTO ops_inventory(event_id,name,kind,qty,location,team_id) VALUES
      (?,'Masa 1','workspace',3,'Zemin kat',?),
      (?,'Çizim tableti','equipment',2,'Masa 1',?),
      (?,'Oyun kumandası','equipment',4,'Oyun laboratuvarı',?),
      (?,'Dizüstü bilgisayar','equipment',6,'Depo',NULL)`,id,teams[0]?.id??null,id,teams[0]?.id??null,id,teams[1]?.id??null,id)
    run(`INSERT INTO ops_meals(event_id,name,date,time,menu,qty) VALUES
      (?,'Kahvaltı',?,'08:30','Ayvalık tostu, meyve ve çay',32),
      (?,'Öğle yemeği',?,'12:30','Zeytinyağlı enginar, pilav ve ayran',32)`,id,start,id,start)
    run(`INSERT INTO ops_tasks(event_id,name,person,date,done) VALUES
      (?,'Yaka kartlarını baskıya ver',8,date(?,'-7 days'),1),
      (?,'Atölye bilgisayarlarına oyun motorunu kur',14,date(?,'-3 days'),?),
      (?,'Eğitim materyallerini kontrol et',8,date(?,'-1 day'),?)`,
      id,start,id,start,Number(camp.state==='archived'),id,start,Number(camp.state==='archived'))
  }
}

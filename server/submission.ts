import type {Request, Router} from 'express'
import {z} from 'zod'
import {db, all, one, run, tx, audit, check, requireRole, event, notify} from './base.ts'
import {myTeam, jamDates} from './teams.ts'
import {assertFile, fileBytes} from './files.ts'
import {juryPolicy} from './games.ts'

const text = (max: number) => z.string().trim().min(1).max(max)
const link = text(1000).refine(raw => {
  if (!/^https:\/\//i.test(raw) || /[\s\\]/.test(raw) || !URL.canParse(raw)) return false
  const url = new URL(raw)
  return url.protocol==='https:' && !url.username && !url.password
}, 'Kullanıcı bilgisi içermeyen bir HTTPS bağlantısı gir.')
const art = z.enum(['kiyi','fener','ruzgari'])
const id = z.number().int().positive()
const submission = z.object({
  baseVersion: z.number().int().min(0),
  title: text(90), description: text(2000), genre: text(70), engine: text(70), technologies: text(300),
  cover: z.union([art, z.uuid()]), screenshots: z.array(z.uuid()).max(6)
    .refine(ids=>new Set(ids).size===ids.length,'Aynı ekran görüntüsünü bir kez ekle.').default([]),
  video: z.union([z.literal(''),z.uuid(),link]).default(''), source: link, controls: text(1000),
  url: z.union([z.literal(''),link]).default(''), file: z.union([z.literal(''),z.uuid()]).default(''),
  members: z.array(z.object({id, duty: text(120)}).strict()).min(1)
}).strict().refine(value => value.file || value.url, 'HTML5 oyununu veya indirme adresini ekle.')

type Entry = z.infer<typeof submission>
type Member = {id:number, name:string, track:string}
type Row = Omit<Entry, 'baseVersion'|'members'|'screenshots'|'file'> & {
  id:number, team_id:number, team:string, slug:string, version:number, created_at:number,
  final:number, published:number, credits:string, images:string, file:string
}

function roster(eventId:string, team:number) {
  return all<Member>(`SELECT u.id, u.name, m.track FROM team_members m JOIN users u ON u.id=m.user_id
    WHERE m.event_id=? AND m.team_id=? ORDER BY u.id`, eventId, team)
}

function versions(eventId:string, visibility:'public'|'jury'|'staff'|number) {
  const filter = typeof visibility === 'number' ? 'AND s.team_id=?'
    : visibility === 'public' ? 'AND s.published=1' : visibility === 'jury' ? 'AND s.final=1' : ''
  const rows = all<Row>(`SELECT s.id, s.team_id, s.team, s.slug, s.version, s.title, s.description, s.genre,
     s.engine, s.technologies, s.cover, coalesce(v.file_id,s.video) video, s.source, s.url, s.controls, s.created_at, s.final, s.published,
     (SELECT json_group_array(json_object('id', c.user_id, 'name', c.name, 'duty', c.duty) ORDER BY c.user_id)
       FROM submission_credits c WHERE c.submission_id=s.id) credits,
     (SELECT json_group_array(a.file_id ORDER BY a.position) FROM submission_assets a
       WHERE a.submission_id=s.id AND a.kind='screen') images,
     COALESCE((SELECT file_id FROM submission_assets a WHERE a.submission_id=s.id AND a.kind='game'),'') file
    FROM submissions s LEFT JOIN submission_trailers v ON v.submission_id=s.id
    WHERE s.event_id=? ${filter} ORDER BY s.team_id,s.version DESC`,
    eventId,...(typeof visibility === 'number' ? [visibility] : []))
  return rows.map(({credits,images,...row}) => {
    const members: {id?:number,name:string,duty:string}[] = JSON.parse(credits)
    if (visibility === 'public' || visibility === 'jury') {
      for (const member of members) {
        delete member.id
        member.name=member.name.trim().split(/\s+/).map(part=>part.charAt(0).toLocaleUpperCase('tr')+'.').join(' ')
      }
    }
    return {...row, demo: art.safeParse(row.slug).success, members, screenshots: JSON.parse(images) as string[]}
  })
}

export function publicGames(eventId:string, jury=false) {
  return versions(eventId, jury ? 'jury' : 'public')
}

export function submissionFileUsed(eventId:string, fileId:string) {
  return !!one(`SELECT 1 FROM submission_file_links a JOIN submissions s ON a.submission_id=s.id
    WHERE a.file_id=? AND s.event_id=? LIMIT 1`, fileId, eventId)
}

function canView(req:Request, row:{team_id:number,final:number,published:number}) {
  if (row.published) return true
  const user = req.user
  if (!user) return false
  if (user.admin || user.roles.includes('organizator') || (row.final && user.roles.includes('juri'))) return true
  return user.roles.includes('katilimci') && myTeam(req)?.id === row.team_id
}

export function canReadSubmissionFile(req:Request, fileId:string) {
  return all(`SELECT s.team_id,s.published,s.final FROM submission_file_links a
    JOIN submissions s ON s.id=a.submission_id WHERE s.event_id=? AND a.file_id=?`,
    req.eventId,fileId).some(row=>canView(req,row))
}

function timeline(req:Request) {
  const {start,end} = jamDates(req)
  const {phase,state} = event(req)
  const now = Date.now()
  const open = state === 'published' && phase === 'jam' && start <= now && now < end
  return {start,end,open,now}
}

function checkWindow(req:Request) {
  check(timeline(req).open,409,'Teslim süresi dışında oyun gönderilemez veya kesinleştirilemez.')
}

function checkResults(req:Request) {
  check(Date.now()<juryPolicy(req.eventId).resultsAt,409,'Sonuçlar açıklandı. Jüri listesi ve yayınlar kilitlendi.')
}

// A teammate can carry forward an asset already linked to this team, never a guessed file ID.
function attach(req:Request, team:number, submissionId:number, file:string,
                kind:'cover'|'screen'|'game', position=0) {
  const reused = one(`SELECT 1 FROM submission_assets a JOIN submissions s ON s.id=a.submission_id
    WHERE s.event_id=? AND s.team_id=? AND a.file_id=? AND (a.kind='game')=? LIMIT 1`,
    req.eventId,team,file,Number(kind==='game'))
  if (!reused) {
    check(!submissionFileUsed(req.eventId,file),404,'Dosya bulunamadı.')
    assertFile(req,file,kind==='game' ? 'game' : 'cover')
  }
  run('INSERT INTO submission_assets(submission_id,file_id,kind,position) VALUES(?,?,?,?)',submissionId,file,kind,position)
}

function attachTrailer(req:Request, team:number, submissionId:number, file:string) {
  const reused = one(`SELECT 1 FROM submission_trailers v JOIN submissions s ON s.id=v.submission_id
    WHERE s.event_id=? AND s.team_id=? AND v.file_id=? LIMIT 1`,req.eventId,team,file)
  if (!reused) {
    const media = assertFile(req,file,'media')
    check(media.mime==='video/mp4'||media.mime==='video/webm',422,'Tanıtım videosu için MP4 veya WebM dosyası seç.')
    check(!one('SELECT 1 FROM album_posts WHERE file_id=?',file),409,'Albümde kullanılan bir videoyu teslim için yeniden yükle.')
  }
  run('INSERT INTO submission_trailers(submission_id,file_id) VALUES(?,?)',submissionId,file)
}

function insert(eventId:string, team:{id:number,name:string}, data:Entry, creator:number, now:number, demoSlug?:string) {
  const members = roster(eventId,team.id)
  check(members.length===data.members.length && members.every(m=>data.members.some(c=>c.id===m.id)),
    409,'Takım listesi değişti. Güncel üyeler için görevleri tekrar belirt.')
  const {lastInsertRowid} = run(`INSERT INTO submissions(event_id,team_id,team,slug,version,title,description,genre,
      engine,technologies,cover,video,source,url,controls,created_by,created_at,final,published)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    eventId,team.id,team.name,demoSlug??null,data.baseVersion+1,data.title,data.description,data.genre,data.engine,
    data.technologies,data.cover,z.uuid().safeParse(data.video).success?'':data.video,data.source,data.url,data.controls,
    creator,now,Number(!!demoSlug),Number(!!demoSlug))
  if (!demoSlug) run("UPDATE submissions SET slug='oyun-'||id WHERE id=?",lastInsertRowid)
  for (const member of members) {
    const duty = data.members.find(c=>c.id===member.id)!.duty
    run('INSERT INTO submission_credits(submission_id,user_id,name,duty) VALUES(?,?,?,?)',
      lastInsertRowid,member.id,member.name,duty)
  }
  return lastInsertRowid
}

const isolation = [
  'sandbox allow-scripts', "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  'img-src data: blob:', 'font-src data:', 'media-src data: blob:', "frame-ancestors 'self'",
  "form-action 'none'", "base-uri 'none'", "connect-src 'none'", "object-src 'none'"
].join('; ')

export function install(router:Router) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS submissions(
      id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id), team_id INTEGER NOT NULL,
      team TEXT NOT NULL, slug TEXT, version INTEGER NOT NULL CHECK(version>0), title TEXT NOT NULL,
      description TEXT NOT NULL, genre TEXT NOT NULL, engine TEXT NOT NULL, technologies TEXT NOT NULL, cover TEXT NOT NULL,
      video TEXT NOT NULL, source TEXT NOT NULL, url TEXT NOT NULL, controls TEXT NOT NULL,
      created_by INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL,
      final INTEGER NOT NULL DEFAULT 0 CHECK(final IN(0,1)), published INTEGER NOT NULL DEFAULT 0 CHECK(published IN(0,1)),
      CHECK(published<=final), UNIQUE(event_id,team_id,version), UNIQUE(event_id,slug),
      FOREIGN KEY(event_id,team_id) REFERENCES teams(event_id,id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS submissions_final ON submissions(event_id,team_id) WHERE final=1;
    CREATE TABLE IF NOT EXISTS submission_credits(
      submission_id INTEGER NOT NULL REFERENCES submissions(id), user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,duty TEXT NOT NULL, PRIMARY KEY(submission_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS submission_assets(
      submission_id INTEGER NOT NULL REFERENCES submissions(id), file_id TEXT NOT NULL REFERENCES files(id),
      kind TEXT NOT NULL CHECK(kind IN('game','screen','cover')), position INTEGER NOT NULL,
      PRIMARY KEY(submission_id,kind,position)
    );
    CREATE INDEX IF NOT EXISTS submission_by_file ON submission_assets(file_id,submission_id);
    CREATE VIEW IF NOT EXISTS submission_file_links AS
      SELECT submission_id,file_id FROM submission_assets UNION ALL
      SELECT submission_id,file_id FROM submission_trailers;
  `)

  router.get('/submissions', (req,res)=>{
    requireRole(req,'katilimci')
    const team = myTeam(req)
    res.json({...timeline(req),team:team??null,members:team?roster(req.eventId,team.id):[],
      versions:team?versions(req.eventId,team.id):[]})
  })

  router.get('/submissions/manage',(req,res)=>{
    requireRole(req,'organizator')
    const teams = all('SELECT id,name FROM teams WHERE event_id=? AND active=1 ORDER BY id',req.eventId)
    res.json({...timeline(req),teams,versions:versions(req.eventId,'staff'),resultsAt:juryPolicy(req.eventId).resultsAt})
  })

  router.post('/submissions',(req,res)=>{
    const user = requireRole(req,'katilimci')
    const data = submission.parse(req.body)
    const result = tx(()=>{
      checkWindow(req)
      const team = myTeam(req)
      check(team,403,'Bir takım üyesi olmalısın.')
      const status = one('SELECT COALESCE(MAX(version),0) latest,MAX(final) locked FROM submissions WHERE event_id=? AND team_id=?',req.eventId,team.id)!
      check(!status.locked,409,'Jüri sürümü kesinleşti. Yeni sürüm eklenemez.')
      check(status.latest===data.baseVersion,409,'Takımın yeni bir sürüm gönderdi. Sayfayı yenileyip bu sürümü kontrol et.')
      const versionId = insert(req.eventId,team,data,user.id,Date.now())
      if (!art.safeParse(data.cover).success) attach(req,team.id,versionId,data.cover,'cover')
      for (const [index,file] of data.screenshots.entries()) attach(req,team.id,versionId,file,'screen',index)
      if (data.file) attach(req,team.id,versionId,data.file,'game')
      if (z.uuid().safeParse(data.video).success) attachTrailer(req,team.id,versionId,data.video)
      audit(req,'submission.create',String(versionId))
      return {id:versionId,version:data.baseVersion+1}
    })
    res.status(201).json(result)
  })

  router.post('/submissions/:id/final',(req,res)=>{
    const user = requireRole(req,'katilimci','organizator')
    const versionId = z.coerce.number().int().positive().parse(req.params.id)
    tx(()=>{
      const row = one('SELECT team_id FROM submissions WHERE id=? AND event_id=?',versionId,req.eventId)
      check(row,404,'Teslim bulunamadı.')
      checkResults(req)
      const staff = user.admin || user.roles.includes('organizator')
      if (!staff) {
        check(myTeam(req)?.id===row.team_id,403,'Yalnızca kendi takımının teslimini kesinleştirebilirsin.')
        checkWindow(req)
      } else {
        check(event(req).state==='published',409,'Yalnızca yayındaki etkinlikte sürüm kesinleştirilebilir.')
      }
      check(!one('SELECT id FROM submissions WHERE event_id=? AND team_id=? AND final=1',req.eventId,row.team_id),
        409,'Bu takımın jüri sürümü daha önce kesinleştirildi.')
      run('UPDATE submissions SET final=1 WHERE id=? AND event_id=?',versionId,req.eventId)
      audit(req,'submission.final',String(versionId))
    })
    res.json({ok:true})
  })

  router.post('/submissions/:id/publish',(req,res)=>{
    requireRole(req,'organizator')
    const versionId = z.coerce.number().int().positive().parse(req.params.id)
    tx(()=>{
      check(event(req).state==='published',409,'Yalnızca yayındaki etkinlikte oyun yayımlanabilir.')
      checkResults(req)
      const row = one('SELECT team_id,title FROM submissions WHERE id=? AND event_id=?',versionId,req.eventId)
      check(row,404,'Teslim bulunamadı.')
      const result = run('UPDATE submissions SET published=1 WHERE id=? AND event_id=? AND final=1 AND published=0',versionId,req.eventId)
      check(result.changes,409,'Yalnızca yayımlanmamış jüri sürümüne onay verebilirsin.')
      audit(req,'submission.publish',String(versionId))
      for (const member of roster(req.eventId,row.team_id)) {
        notify(req.eventId,member.id,'Oyunun yayımlandı',row.title+' artık oyun galerisinde.')
      }
    })
    res.json({ok:true})
  })

  // Even a direct navigation never gets unsandboxed, same-origin HTML. No evaluation on the server.
  router.get('/submissions/:id/play',(req,res)=>{
    const versionId = z.coerce.number().int().positive().parse(req.params.id)
    const row = one(`SELECT s.team_id,s.published,s.final,a.file_id FROM submissions s
      JOIN submission_assets a ON a.submission_id=s.id AND a.kind='game' WHERE s.event_id=? AND s.id=?`,
      req.eventId,versionId)
    check(row && canView(req,row),404,'Oynanabilir sürüm bulunamadı.')
    check(req.get('sec-fetch-dest')==='iframe',403,'Oyunu kendi sayfasındaki Oyna düğmesiyle aç.')
    const content = fileBytes(req,row.file_id,'game')
    res.set({
      'Content-Security-Policy':isolation, 'Content-Type':'text/html; charset=utf-8',
      'X-Frame-Options':'SAMEORIGIN','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store',
      'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=(), clipboard-read=(), clipboard-write=()',
      'Referrer-Policy':'no-referrer'
    }).send(content)
  })
}

export function seed() {
  const games = [
    {slug:'kiyi', title:'Kıyı Çizgisi', description:'Küçük teknenle iki iskeleyi birbirine bağla. On kayayı geçince koya ulaşacaksın.',
      controls:'Tekneyi sürükle veya sağ ve sol oklarla dümeni çevir. Kayalardan uzak dur.'},
    {slug:'fener',title:'Gece Feneri',description:'Dalgaların arasında kaybolan beş tekneye fenerin ışığıyla yol göster.',
      controls:'Işığı sürükle veya yön tuşlarıyla döndür. Her teknenin üzerinde halka dolana kadar bekle.'},
    {slug:'ruzgari',title:'Rüzgârı Yakala',description:'Rüzgârı takip et. Uçurtmanı havada tutarak sekiz martı sürüsünü geride bırak.',
      controls:'Yükselmek için ekrana ya da boşluk tuşuna basılı tut. Alçalmak için bırak.'}
  ]
  for (const [eventId,teamId,index] of [['kis',4,0],['2026',5,0],['2026',6,1],['2026',7,2]] as const) {
    const team = one('SELECT id,name FROM teams WHERE event_id=? AND id=?',eventId,teamId)
    if (!team) continue
    const members = roster(eventId,teamId)
    if(!members.length) continue
    const game = games[index]
    const created = eventId==='kis'?Date.now()-60000:Date.parse('2026-05-17T14:00:00+03:00')+index*60000
    insert(eventId,team,{
      ...game,baseVersion:0, cover:game.slug, screenshots:[], source:'', file:'', video:'', url:'',
      engine:'Canvas', genre:'Beceri', technologies:'JavaScript, HTML5',
      members:members.map((m,i)=>({id:m.id,duty:['Oynanış programlama','Fizik ve kontroller','Görsel tasarım'][i]||m.track}))
    },members[0].id,created,game.slug)
  }
}

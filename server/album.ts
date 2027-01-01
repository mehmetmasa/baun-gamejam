import {randomUUID} from 'node:crypto'
import type {Request, Router} from 'express'
import {z} from 'zod'
import {all, audit, check, db, event, one, requireRole, run, tx, type EventRow} from './base.ts'
import {assertFile} from './files.ts'

const pageSize = 18
const categories = z.enum(['Ada hayatı', 'Atölye', 'Game Jam'])
const memberRoles = ['katilimci', 'egitmen', 'yardimci', 'juri', 'organizator']
const number = z.number().int().positive()
const page = z.coerce.number().int().min(1).max(100000).default(1)
const lastAvailablePage = (requested:number,total:number) => Math.min(requested,Math.max(1,Math.ceil(total/pageSize)))
const archive = z.string().min(1).max(100).optional()
type AlbumEvent = Pick<EventRow,'id'|'name'|'start'|'end'|'state'>
interface Post {
  id:string; art:string|null; fileId:string|null; video:number; title:string; alt:string; story:string
  day:string; category:z.infer<typeof categories>; visibility:'event'|'public'; status:'pending'|'approved'|'rejected'
  author:string; team:string|null; person:string|null; likes:number; liked:number; commentCount:number
}
interface Report {post_id:string; commentId:number|null; reason:string; text:string|null}
interface Comment {id:number; name:string; text:string; owner:number}
const postSchema = z.object({
  title: z.string().trim().min(3).max(80),
  story: z.string().trim().min(8).max(600),
  alt: z.string().trim().max(200).default(''),
  day: z.iso.date(),
  category: categories,
  visibility: z.enum(['public','event']),
  art: z.enum(['iskele','atolye','degirmen','amfi']).optional(),
  fileId: z.string().min(1).max(100).optional(),
  personId: number.optional(),
  teamId: number.optional()
}).strict().refine(v => !!v.art !== !!v.fileId, 'Bir görsel veya dosya seç.')

function scope(req:Request) {
  // A landing page can request a public archive without changing the selected event.
  // Never apply roles for the selected event to another event.
  const source = archive.parse(req.query.archive)
  const target = source
    ? one<AlbumEvent>("SELECT id,name,start,end,state FROM events WHERE id=? AND state='archived'",source)
    : event(req)
  check(target,404,'Albüm bulunamadı.')
  const {id,name,start,end,state} = target
  const staff = !source && !!(req.user?.admin || req.user?.roles.includes('organizator'))
  const member = !source && !!(staff || req.user?.roles.some(r => memberRoles.includes(r)))
  check(state !== 'draft' || staff,404,'Albüm bulunamadı.')
  const publicOnly = !member || req.query.wall === '1'
  return {id,name,start,end,state,staff,member,publicOnly}
}

function requireMember(req:Request) {
  const user = requireRole(req,...memberRoles)
  check(event(req).state !== 'archived',409,'Arşiv salt okunur.')
  return user
}

const projection = `SELECT p.id,p.art,p.file_id fileId,p.video,p.title,p.alt,p.story,p.day,p.category,
  p.visibility,p.status,u.name author,t.name team,tag.name person,
  (SELECT count(*) FROM album_likes WHERE post_id=p.id) likes,
  EXISTS(SELECT 1 FROM album_likes WHERE post_id=p.id AND user_id=?) liked,
  (SELECT count(*) FROM album_comments WHERE post_id=p.id) commentCount
  FROM album_posts p JOIN users u ON u.id=p.user_id
  LEFT JOIN teams t ON t.id=p.team_id AND t.event_id=p.event_id
  LEFT JOIN users tag ON tag.id=p.person_id`
const dateFormat = new Intl.DateTimeFormat('tr-TR',{day:'numeric', month:'long',timeZone:'Europe/Istanbul'})
function credit(name:string) {
  const [first, ...others] = name.trim().split(/\s+/)
  return [first,...others.map(word=>word.charAt(0)+'.')].join(' ')
}
function card(row:Post, publicOnly:boolean) {
  return {...row, liked:!!row.liked, video:!!row.video, date:dateFormat.format(new Date(row.day)),
    author:publicOnly ? credit(row.author) : row.author,person:publicOnly ? null : row.person}
}

function visiblePost(req:Request,album=scope(req)) {
  const row = one<Post>(`${projection} WHERE p.event_id=? AND p.id=? AND p.status='approved'
    AND (?=0 OR p.visibility='public')`,album.publicOnly ? null : req.user?.id,album.id,req.params.id,Number(album.publicOnly))
  check(row,404,'Paylaşım bulunamadı.')
  return card(row,album.publicOnly)
}
function writablePost(req:Request) {
  const user = requireMember(req)
  // Read-only archive filters must never redirect a write to a different event.
  check(!req.query.archive,400,'Arşivden işlem yapılamaz.')
  return {post:visiblePost(req),user}
}

export function install(router:Router) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS album_posts (
      id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id), user_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL, story TEXT NOT NULL, alt TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, category TEXT NOT NULL,
      art TEXT, file_id TEXT UNIQUE REFERENCES files(id), video INTEGER NOT NULL DEFAULT 0 CHECK(video IN (0,1)),
      person_id INTEGER REFERENCES users(id) ON DELETE SET NULL, team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
      visibility TEXT NOT NULL CHECK(visibility IN ('public','event')),
      created_at INTEGER NOT NULL, CHECK((art IS NULL) <> (file_id IS NULL))
    );
    CREATE INDEX IF NOT EXISTS album_timeline ON album_posts(event_id,status,created_at DESC);
    CREATE INDEX IF NOT EXISTS album_days ON album_posts(event_id,day,category);
    CREATE TABLE IF NOT EXISTS album_likes (
      post_id TEXT NOT NULL REFERENCES album_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY(post_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS album_comments (
      id INTEGER PRIMARY KEY, post_id TEXT NOT NULL REFERENCES album_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id), text TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS album_thread ON album_comments(post_id,id);
    CREATE TABLE IF NOT EXISTS album_reports (
      id INTEGER PRIMARY KEY, post_id TEXT NOT NULL REFERENCES album_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id), comment_id INTEGER REFERENCES album_comments(id) ON DELETE CASCADE,
      reason TEXT NOT NULL, created_at INTEGER NOT NULL, resolved_at INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS album_open_reports ON album_reports(post_id,user_id,coalesce(comment_id,0))
      WHERE resolved_at IS NULL;
    CREATE INDEX IF NOT EXISTS album_pending_reports ON album_reports(post_id,resolved_at);
  `)

  router.get('/album',(req,res)=>{
    const album = scope(req)
    const query = z.object({category:categories.optional(),day:z.iso.date().optional(),liked:z.literal('1').optional(),page}).parse(req.query)
    const viewer = album.publicOnly ? null : req.user?.id
    const terms = ["p.event_id=?", "p.status='approved'"]
    const values:(string|number)[] = [album.id]
    if (album.publicOnly) terms.push("p.visibility='public'")
    if (query.category) {terms.push('p.category=?');values.push(query.category)}
    if (query.day) {terms.push('p.day=?');values.push(query.day)}
    if (query.liked) {
      check(viewer,403,'Beğenilerini görmek için etkinlik üyesi olmalısın.')
      terms.push('EXISTS(SELECT 1 FROM album_likes WHERE user_id=? AND post_id=p.id)')
      values.push(viewer)
    }
    const where = terms.join(' AND ')
    const total = one(`SELECT count(*) n FROM album_posts p WHERE ${where}`,...values)!.n
    const current = lastAvailablePage(query.page,total)
    const posts = all<Post>(`${projection} WHERE ${where} ORDER BY p.created_at DESC,p.id LIMIT ? OFFSET ?`,
      viewer,...values,pageSize,(current-1)*pageSize)
    res.json({posts:posts.map(p=>card(p,album.publicOnly)),total,page:current,pageSize,
      event:{id:album.id,name:album.name,start:album.start,end:album.end,state:album.state}})
  })

  router.get('/album/options',(req,res)=>{
    const user = requireRole(req,'katilimci','organizator')
    const people = all(`SELECT DISTINCT u.id,u.name FROM users u JOIN roles r ON r.user_id=u.id
      WHERE r.event_id=? AND r.role<>'aday' AND u.active=1 ORDER BY u.name`,req.eventId)
    const teams = all('SELECT id,name FROM teams WHERE event_id=? AND active=1 ORDER BY name',req.eventId)
    const mine = all('SELECT title,status FROM album_posts WHERE event_id=? AND user_id=? ORDER BY created_at DESC LIMIT 25',
      req.eventId,user.id)
    res.json({people,teams,mine})
  })

  router.get('/album/review',(req,res)=>{
    const user = requireRole(req,'organizator')
    const status = z.enum(['all','reported','pending','approved','rejected']).default('all').parse(req.query.status)
    const reported = 'EXISTS(SELECT 1 FROM album_reports WHERE post_id=p.id AND resolved_at IS NULL)'
    const counts = one<Record<string,number>>(`SELECT count(*) AS 'all',count(*) FILTER(WHERE ${reported}) reported,
      count(*) FILTER(WHERE p.status='pending') pending,count(*) FILTER(WHERE p.status='approved') approved,
      count(*) FILTER(WHERE p.status='rejected') rejected FROM album_posts p WHERE p.event_id=?`,req.eventId)!
    const total = counts[status]
    const current = lastAvailablePage(page.parse(req.query.page),total)
    const filter = status==='all'?'':status==='reported'?' AND '+reported:' AND p.status=?'
    const params = status==='all'||status==='reported'?[]:[status]
    const rows = all<Post>(`${projection} WHERE p.event_id=?${filter} ORDER BY
      ${reported} DESC,p.status='pending' DESC,p.created_at DESC,p.id LIMIT ? OFFSET ?`,
      user.id,req.eventId,...params,pageSize,(current-1)*pageSize)
    const reports = rows.length ? all<Report>(`SELECT r.post_id,r.comment_id commentId,r.reason,c.text FROM album_reports r
      LEFT JOIN album_comments c ON c.id=r.comment_id WHERE r.resolved_at IS NULL
      AND r.post_id IN (${rows.map(()=>'?').join(',')}) ORDER BY r.created_at`,...rows.map(p=>p.id)) : []
    res.json({counts,total,pending:counts.pending,page:current,pageSize,posts:rows.map(p=>({...card(p,false),reports:reports.filter(r=>r.post_id===p.id)}))})
  })

  router.get('/album/:id',(req,res)=>{
    const album = scope(req)
    const post = visiblePost(req,album)
    const before = z.coerce.number().int().positive().optional().parse(req.query.before)
    const comments = all<Comment>(`SELECT c.id,u.name,c.text,c.user_id owner FROM album_comments c
      JOIN users u ON c.user_id=u.id WHERE c.post_id=? AND c.id<? ORDER BY c.id DESC LIMIT 51`,post.id,before ?? Number.MAX_SAFE_INTEGER)
    const more = comments.length>50
    res.json({post,more,comments:comments.slice(0,50).reverse().map(({id,name,text,owner})=>({
      id,name:album.publicOnly ? credit(name) : name,text,
      removable:!album.publicOnly && album.state!=='archived' && (owner===req.user?.id || album.staff)
    }))})
  })

  router.post('/album',(req,res)=>{
    const user = requireRole(req,'katilimci','organizator')
    const data = postSchema.parse(req.body)
    const camp = event(req)
    check(camp.state!=='archived',409,'Arşiv salt okunur.')
    check(data.day>=camp.start && data.day<=camp.end,400,'Etkinlik tarihlerinden bir gün seç.')
    const id = randomUUID()
    tx(()=>{
      if (data.teamId) check(one('SELECT 1 FROM teams WHERE id=? AND event_id=? AND active=1',data.teamId,req.eventId),400,'Takım bulunamadı.')
      if (data.personId) check(one(`SELECT 1 FROM roles JOIN users ON users.id=roles.user_id
        WHERE user_id=? AND event_id=? AND role<>'aday' AND users.active=1`,data.personId,req.eventId),400,'Kişi bulunamadı.')
      const file = data.fileId ? assertFile(req,data.fileId,'media') : null
      if (data.fileId) check(!one('SELECT 1 FROM album_posts WHERE file_id=?',data.fileId),409,'Bu dosya zaten kullanılıyor.')
      run(`INSERT INTO album_posts(id,event_id,user_id,title,story,alt,day,category,visibility,art,file_id,video,person_id,team_id,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,id,req.eventId,user.id,data.title,data.story,data.alt,data.day,data.category,
        data.visibility,data.art ?? null,data.fileId ?? null,Number(!!file?.mime.startsWith('video/')),data.personId ?? null,data.teamId ?? null,Date.now())
      audit(req,'album.create',id)
    })
    res.status(201).json({id})
  })

  router.post('/album/:id/review',(req,res)=>{
    requireRole(req,'organizator')
    const {status} = z.object({status:z.enum(['pending','approved','rejected'])}).parse(req.body)
    tx(()=>{
      const result = run('UPDATE album_posts SET status=? WHERE event_id=? AND id=?',status,req.eventId,req.params.id)
      check(result.changes,404,'Paylaşım bulunamadı.')
      if (status!=='pending') run('UPDATE album_reports SET resolved_at=? WHERE post_id=? AND resolved_at IS NULL',Date.now(),req.params.id)
      audit(req,'album.'+status,String(req.params.id))
    })
    res.json({status})
  })

  router.post('/album/:id/like',(req,res)=>{
    const {post,user} = writablePost(req)
    const {liked} = z.object({liked:z.boolean()}).parse(req.body)
    const likes = tx(()=>{
      if (liked) run('INSERT INTO album_likes(post_id,user_id) VALUES(?,?) ON CONFLICT DO NOTHING',post.id,user.id)
      else run('DELETE FROM album_likes WHERE post_id=? AND user_id=?',post.id,user.id)
      return one('SELECT count(*) n FROM album_likes WHERE post_id=?',post.id)!.n
    })
    res.json({likes,liked})
  })

  router.post('/album/:id/comments',(req,res)=>{
    const {post,user} = writablePost(req)
    const {text} = z.object({text:z.string().trim().min(1).max(230)}).parse(req.body)
    const {lastInsertRowid} = run('INSERT INTO album_comments(post_id,user_id,text,created_at) VALUES(?,?,?,?)',post.id,user.id,text,Date.now())
    res.status(201).json({id:lastInsertRowid})
  })

  router.post('/album/:id/comments/:cid/remove',(req,res)=>{
    const user = requireMember(req)
    const cid = z.coerce.number().int().positive().parse(req.params.cid)
    tx(()=>{
      const row = one(`SELECT c.user_id,p.status FROM album_comments c JOIN album_posts p ON p.id=c.post_id
        WHERE c.id=? AND p.id=? AND p.event_id=?`,cid,req.params.id,req.eventId)
      check(row,404,'Yorum bulunamadı.')
      if (row.user_id!==user.id || row.status!=='approved') requireRole(req,'organizator')
      run('DELETE FROM album_comments WHERE id=?',cid)
      audit(req,'album.comment.remove',String(cid))
    })
    res.json({removed:true})
  })

  router.post('/album/:id/report',(req,res)=>{
    const {post,user} = writablePost(req)
    const {reason,commentId} = z.object({reason:z.string().trim().min(4).max(300),commentId:number.optional()}).parse(req.body)
    tx(()=>{
      if (commentId) check(one('SELECT 1 FROM album_comments WHERE id=? AND post_id=?',commentId,post.id),404,'Yorum bulunamadı.')
      const result = run(`INSERT INTO album_reports(post_id,user_id,comment_id,reason,created_at)
        VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING`,post.id,user.id,commentId ?? null,reason,Date.now())
      check(result.changes,409,'Bu içeriği daha önce bildirdin.')
      audit(req,'album.report',post.id)
    })
    res.json({reported:true})
  })
}

export function seed() {
  const scenes = [
    ['Ada hayatı','İlk vapurla geldik','İskeleye ilk adımımız. Bavullardan birinde sadece kablolar ve iki eski oyun kolu vardı.','İskelede bavullarıyla vapurdan inen katılımcılar',11,2],
    ['Atölye','Kalemin ucunda bir ada','Denizi üç ton maviyle çizmeye çalıştık. Sonra bir de güneşin suya vuran sarısını ekledik.','Atölyede çizim tabletiyle çalışan bir katılımcı',12,3],
    ['Game Jam','Gece vardiyası','Saat ikiyi geçmişti. Tekneler sonunda dalgaların üstünde batmadan durabiliyordu.','Gece bilgisayar başında birlikte kod yazan ekip',16,1],
    ['Ada hayatı','Bir sandalye daha','Masa her yemeğe oturduğumuzda biraz daha uzadı. Son akşam yan masadan dört sandalye ödünç aldık.','Açık havada uzun bir akşam sofrası',16,4],
    ['Game Jam','Sıra seyircide','Oyun ilk defa kendi ekibimizin dışına çıktı. Son bölümde bütün amfi aynı anda sağa dön diye bağırdı!','Amfide oyun sunumunu alkışlayan seyirciler',17,8],
    ['Game Jam','Son alkış','Bir haftanın son karesi. Konfetileri hâlâ klavyemizin aralarında buluyoruz.','Konfetiler altında kupayı kaldıran takım',17,8]
  ] as const
  scenes.forEach(([category,title,story,alt,day,userId],i)=>{
    const key = 'kare-'+(i+1)
    run(`INSERT INTO album_posts(id,event_id,user_id,title,story,alt,day,category,visibility,art,status,created_at)
      VALUES(?,'2026',?,?,?,?,?,?,'public',?,'approved',?)`,key,userId,title,story,alt,'2026-05-'+day,category,key,Date.UTC(2026,4,day,12,i))
    for (const user of [1,2,3,4,11,12].slice(0,i+1)) run('INSERT INTO album_likes VALUES(?,?)',key,user)
  })
  run("INSERT INTO album_comments(post_id,user_id,text,created_at) VALUES('kare-1',4,?,?)",'O bavulu ben taşıdım!',Date.UTC(2026,4,11,14))
  const day = one("SELECT start FROM events WHERE id='kis'")!.start
  for (const [i,[category,title,story,alt]] of scenes.slice(0,3).entries()) {
    run(`INSERT INTO album_posts(id,event_id,user_id,title,story,alt,day,category,visibility,art,status,created_at)
      VALUES(?,'kis',?,?,?,?,?,?,?,?,?,?)`,'kis-'+i,1+i,title,story,alt,day,category,i===1?'event':'public','kare-'+(i+1),i===2?'pending':'approved',Date.now()-i*60000)
  }
}

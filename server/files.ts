import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Request, Response, Router } from 'express'
import multer from 'multer'
import { audit, check, db, event, one, requireRole, run, tx } from './base.ts'
import { identify } from './auth.ts'
import { byteLimit, inspect, kindSchema, type Kind } from './file-checks.ts'
import { canReadSubmissionFile, submissionFileUsed } from './submission.ts'

const MiB=1024**2
const purposes:Record<Kind,string[]>={
  transcript:[], game:['katilimci'], cover:['katilimci'], image:['katilimci'],
  material:['egitmen','yardimci','organizator'], media:['katilimci','organizator'], sponsor:['organizator']
}
const extensions:Record<string,string>={
  'image/webp':'webp','video/mp4':'mp4','video/webm':'webm','application/pdf':'pdf','text/html':'html','text/plain':'txt'
}
type FileInfo={id:string,user_id:number,kind:Kind,size:number,mime:string}
const missing='Dosya bulunamadı.'
function lookup(req:Request,id:string) {
  const file=one<FileInfo>('SELECT id,user_id,kind,size,mime FROM files WHERE event_id=? AND id=?',req.eventId,id)
  check(file,404,missing)
  return file
}

// Called inside the business transaction before linking a newly uploaded file.
// A UUID does not confer any privilege, including on an organizer.
export function assertFile(req:Request,id:string,kind:Kind) {
  const file=lookup(req,id)
  check(file.user_id===req.user?.id && file.kind===kind,404,missing)
  // An uploaded trailer may be shared by versions of its own team, but it
  // must never become public via a separate album post or another team.
  if (kind==='media') check(!submissionFileUsed(req.eventId,id),404,missing)
  return file
}

function visible(req:Request,file:FileInfo):boolean {
  const user=req.user, eventId=req.eventId, id=file.id
  const owner=user?.id===file.user_id
  const staff=!!(user?.admin||user?.roles.includes('organizator'))
  if(!staff && event(req).state==='draft') return false
  switch(file.kind) {
    case 'transcript':
      return owner || (staff && !!one('SELECT 1 FROM applications WHERE event_id=? AND transcript=?',eventId,id))
    case 'sponsor':
      return owner || !!one('SELECT 1 FROM sponsors WHERE event_id=? AND logo=?',eventId,id)
    case 'media': {
      if (submissionFileUsed(eventId,id)) return canReadSubmissionFile(req,id)
      const row=one('SELECT status,visibility FROM album_posts WHERE event_id=? AND file_id=?',eventId,id)
      if(!row) return owner
      const member=!!user?.roles.some(role=>role!=='aday')
      return staff || owner || (row.status==='approved' && (row.visibility==='public'||member))
    }
    case 'image': {
      if(!one('SELECT 1 FROM teams WHERE event_id=? AND logo=?',eventId,id)) return owner
      return !!(user?.roles.includes('katilimci') && one(
        `SELECT 1 FROM teams t JOIN team_members m ON m.team_id=t.id AND m.event_id=t.event_id
           WHERE t.event_id=? AND t.logo=? AND t.active=1 AND m.user_id=?`,eventId,id,user.id))
    }
    case 'material': {
      const lesson=one(`SELECT l.id FROM lessons l JOIN lesson_materials m ON l.id=m.lesson_id
        WHERE l.event_id=? AND m.file_id=?`,eventId,id)
      if(!lesson) return owner
      if(!user) return false
      if(staff || user.roles.includes('katilimci')) return true
      const teaching=one('SELECT role FROM lesson_staff WHERE lesson_id=? AND user_id=?',lesson.id,user.id)
      return !!teaching && user.roles.includes(teaching.role)
    }
    case 'cover':
    case 'game':
      return submissionFileUsed(eventId,id) ? canReadSubmissionFile(req,id) : owner
  }
}

// Used by the isolated game player. Keep the same authorization as downloads.
export function fileBytes(req:Request,id:string,kind:Kind):Buffer {
  const file=lookup(req,id)
  check(file.kind===kind && visible(req,file),404,missing)
  return Buffer.from(one('SELECT content FROM files WHERE event_id=? AND id=?',req.eventId,id)!.content)
}

function serve(req:Request,res:Response) {
  const file=lookup(req,String(req.params.id))
  check(visible(req,file),404,missing)
  // Never run an HTML upload on this endpoint. Only transcoded pictures and
  // validated video containers are displayed inline.
  const inline=/^(image|video)\//.test(file.mime)
  const mime=file.kind==='game'?'application/octet-stream':file.mime
  const name=[file.kind,file.id].join('-')+'.'+extensions[file.mime]
  res.set({
    'Content-Type':mime,'Cache-Control':'private, no-store','Accept-Ranges':'bytes',
    'Content-Security-Policy':"sandbox; default-src 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
    'Content-Disposition':(inline?'inline':'attachment')+'; filename="'+name+'"'
  })
  let start=0,end=file.size-1
  const ranges=req.range(file.size)
  if (ranges!==undefined) {
    if(typeof ranges==='number' || ranges.type!=='bytes' || ranges.length!==1) {
      res.status(416).set('Content-Range','bytes */'+file.size).end()
      return
    }
    start=ranges[0].start
    end=ranges[0].end
    res.status(206).set('Content-Range',`bytes ${start}-${end}/${file.size}`)
  }
  if(file.kind==='transcript') audit(req,'file.transcript.read',file.id)
  res.set('Content-Length',String(end-start+1))
  if(req.method==='HEAD') {res.end();return}
  // SQLite can return just the requested slice of the BLOB without exposing
  // the remainder of a 40 MiB video to a small browser range request.
  const bytes=one('SELECT substr(content,?,?) AS data FROM files WHERE event_id=? AND id=?',
    start+1,end-start+1,req.eventId,file.id)!.data
  res.end(bytes)
}

let active=0
async function receive(req:Request,res:Response) {
  const kind=kindSchema.parse(req.query.kind)
  const user=requireRole(req,...purposes[kind])
  const limit=byteLimit(kind)
  check(active<4,429,'Yükleme kapasitesi dolu. Biraz sonra tekrar dene.')
  check(req.is('multipart/form-data'),400,'Bir dosya seç.')
  check(Number(req.headers['content-length']||0)<=limit+65536,413,'Dosya boyut sınırını aşıyor.')
  const load=multer({storage:multer.memoryStorage(),preservePath:true,
    limits:{files:1,fields:0,parts:1,fileSize:limit}}).single('file')
  active++
  try {
    const error=await new Promise<unknown>(resolve=>load(req,res,resolve))
    check(!(error instanceof multer.MulterError && error.code==='LIMIT_FILE_SIZE'),413,'Dosya boyut sınırını aşıyor.')
    check(!error && req.file,400,'Tek bir geçerli dosya seç.')
    const {content,mime}=await inspect(req.file,kind)
    const id=randomUUID(),size=content.length
    tx(()=>{
      // Authorizations may have changed during a long scan.
      req.user=identify(req)
      check(requireRole(req,...purposes[kind]).id===user.id,403,'Oturum değişti. Tekrar giriş yap.')
      check(event(req).state!=='archived',409,'Arşiv salt okunur.')
      const usage=one('SELECT count(*) n,coalesce(sum(size),0) bytes FROM files WHERE user_id=? AND event_id=?',
        user.id,req.eventId)!
      check(usage.n<500 && usage.bytes+size<=200*MiB,413,'Bu etkinlikteki dosya kotan doldu.')
      run('INSERT INTO files(id,event_id,user_id,kind,mime,size,content,created_at) VALUES (?,?,?,?,?,?,?,?)',
        id,req.eventId,user.id,kind,mime,size,content,Date.now())
      audit(req,'file.upload',kind)
    })
    res.status(201).json({id,size,mime})
  } finally {active--}
}

// Keep references in submitted records and owned application drafts. A removed
// or superseded file immediately loses its business ACL, then expires here.
export function purgeOrphans() {
  return tx(()=>run(`DELETE FROM files AS f WHERE f.created_at<?
    AND NOT EXISTS (SELECT 1 FROM applications WHERE event_id=f.event_id AND user_id=f.user_id AND transcript=f.id)
    AND NOT EXISTS (SELECT 1 FROM admission_drafts WHERE event_id=f.event_id AND user_id=f.user_id
      AND json_extract(data,'$.data.transcript')=f.id)
    AND NOT EXISTS (SELECT 1 FROM album_posts WHERE file_id=f.id)
    AND NOT EXISTS (SELECT 1 FROM lesson_materials WHERE file_id=f.id)
    AND NOT EXISTS (SELECT 1 FROM teams WHERE event_id=f.event_id AND logo=f.id)
    AND NOT EXISTS (SELECT 1 FROM sponsors WHERE event_id=f.event_id AND logo=f.id)
    AND NOT EXISTS (SELECT 1 FROM submission_file_links WHERE file_id=f.id)`,Date.now()-86400_000).changes)
}

export function install(router:Router) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id), user_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL CHECK(kind IN ('transcript','image','sponsor','cover','game','media','material')),
      mime TEXT NOT NULL, size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 41943040),
      content BLOB NOT NULL CHECK(length(content)=size), created_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS files_by_owner ON files(event_id,user_id,size);
    CREATE INDEX IF NOT EXISTS files_by_time ON files(created_at);
  `)
  router.post('/files',receive)
  router.get('/files/:id',serve)
}

export function seed() {
  const row=one("SELECT id FROM applications WHERE event_id='2027' AND user_id=10 AND transcript IS NULL")
  if(!row) return
  const file=readFileSync(new URL('./fixtures/sentetik-transkript.pdf',import.meta.url))
  const id=randomUUID()
  run(`INSERT INTO files(id,event_id,user_id,kind,mime,size,content,created_at)
    VALUES (?,'2027',10,'transcript','application/pdf',?,?,?)`,id,file.length,file,Date.now())
  run('UPDATE applications SET transcript=? WHERE id=?',id,row.id)
}

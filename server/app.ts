import express, { type ErrorRequestHandler } from 'express'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { ZodError } from 'zod'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { MulterError } from 'multer'
import {checkDatabaseMode,publicOrigin} from './environment.ts'
import { db, demo, production, evaluation, all, one, run, tx, event, check, ApiError, type EventRow } from './base.ts'
import * as auth from './auth.ts'
import * as alerts from './alerts.ts'
import * as events from './events.ts'
import * as admission from './admission.ts'
import * as learn from './learn.ts'
import * as pay from './pay.ts'
import * as teams from './teams.ts'
import * as submission from './submission.ts'
import * as games from './games.ts'
import * as files from './files.ts'
import * as album from './album.ts'
import * as docs from './docs.ts'
import * as ops from './ops.ts'
import * as stats from './stats.ts'
import { snapshotStaff } from './archive.ts'

const origin=publicOrigin(process.env.PUBLIC_URL)
const root=fileURLToPath(new URL('../',import.meta.url))
const migrations=join(root,'server','migrations')
const modules=[events,auth,alerts,admission,learn,pay,teams,submission,games,album,docs,ops,stats,files]
const api=express.Router({caseSensitive:true,strict:true})
tx(()=>{
  db.exec('CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)')
  for(const name of readdirSync(migrations).filter(n=>/^\d+_.*\.sql$/.test(n)).sort()) {
    if(one('SELECT 1 FROM migrations WHERE name=?',name)) continue
    db.exec(readFileSync(join(migrations,name),'utf8'))
    run('INSERT INTO migrations VALUES(?,?)',name,Date.now())
  }
  for(const module of modules) module.install(api)
  const marker=demo?'demo':evaluation?'evaluation':null
  const saved=one("SELECT name FROM migrations WHERE name IN ('demo','evaluation')")?.name ?? null
  if(!one('SELECT id FROM events LIMIT 1') && !saved) {
    if(marker) {
      for(const module of modules) module.seed()
      snapshotStaff('2026')
      run("INSERT INTO migrations VALUES(?,?)",marker,Date.now())
    } else events.seedStarter()
  }
  checkDatabaseMode(db)
})

export const app=express()
app.disable('x-powered-by')
if(process.env.TRUST_PROXY==='1') app.set('trust proxy',1)
app.use(helmet({
  contentSecurityPolicy:{directives:{
    defaultSrc:["'self'"], styleSrc:["'self'","'unsafe-inline'"], scriptSrc:["'self'"],
    imgSrc:["'self'",'data:','blob:'], mediaSrc:["'self'",'blob:'], frameSrc:["'self'"],
    baseUri:["'none'"],frameAncestors:["'none'"],formAction:["'self'"],
    upgradeInsecureRequests:production?[]:null
  }},
  strictTransportSecurity:production?undefined:false,
  referrerPolicy:{policy:'no-referrer'}
}))
app.use((req,res,next)=>{
  if(production && !req.secure) return res.status(403).json({message:'HTTPS bağlantısı gerekli.'})
  res.set('Permissions-Policy','camera=(), microphone=(), geolocation=()')
  next()
})
// Only explicitly public entrypoints are served. No project, backup or data directory.
app.get(['/','/index.html','/styles.css','/theme.css','/core.js','/client.js','/main.js','/brand.js'],(req,res)=>{
  res.sendFile(req.path==='/'?'index.html':req.path.slice(1),{root})
})
app.use('/assets',express.static(join(root,'assets'),{index:false,maxAge:'1h'}))
app.use('/pages',express.static(join(root,'pages'),{index:false}))
app.get('/api/health',(_req,res)=>{res.json({ok:!!one('SELECT 1')})})
app.use('/api',rateLimit({windowMs:60_000, limit:process.env.NODE_ENV==='test'?5000:360,
  standardHeaders:'draft-7',legacyHeaders:false,message:{message:'Çok fazla istek. Lütfen bir dakika bekle.'}}),
  (req,res,next)=>{
    res.set('Cache-Control','private, no-store')
    const write=!['GET','HEAD'].includes(req.method)
    if(write) {
      const expected=production?origin:req.protocol+'://'+req.get('host')
      check(req.get('X-Requested-With')==='JamAdasi' &&
        (!req.get('Origin') || req.get('Origin')===expected) &&
        (!req.get('Sec-Fetch-Site') || req.get('Sec-Fetch-Site')==='same-origin'),403,'Güvenli istek doğrulanamadı.')
    }
    const selected=req.query.event??req.get('X-Event')
    check(selected===undefined || typeof selected==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(selected),400,'Etkinlik kodu geçersiz.')
    req.eventId=selected || one("SELECT id FROM events WHERE state<>'draft' ORDER BY state='published' DESC,start DESC LIMIT 1")?.id || '2027'
    req.user=auth.identify(req)
    const row=event(req)
    if(!req.path.startsWith('/auth/')) {
      check(row.state!=='draft'||req.user?.admin||req.user?.roles.includes('organizator'),404,'Etkinlik bulunamadı.')
      if(write && row.state==='archived') {
        check(['/events','/docs/revoke','/news/read','/alerts/read'].includes(req.path),409,'Arşivlenmiş etkinlikte değişiklik yapılamaz.')
      }
    }
    next()
  },express.json({limit:'256kb'}))
app.get('/api/session',(req,res)=>{
  const rows=all<EventRow>(`SELECT * FROM events WHERE state<>'draft' OR ?=1 OR EXISTS (
    SELECT 1 FROM roles WHERE roles.event_id=events.id AND user_id=? AND role='organizator')
    ORDER BY start DESC`,Number(!!req.user?.admin),req.user?.id??0)
  const available=rows.map(row=>({...row,config:events.publicConfig(row)}))
  const current=available.find(row=>row.id===req.eventId)
  check(current,404,'Etkinlik bulunamadı.')
  res.json({user:req.user,event:current,events:available,config:current.config,demo,evaluation,
    unread:req.user?alerts.unread(req.eventId,req.user.id):0})
})
app.use('/api',api)
app.use((_req,res)=>{res.status(404).json({message:'Kayıt veya sayfa bulunamadı.'})})
const errors:ErrorRequestHandler=(err,_req,res,next)=>{
  if(res.headersSent) return next(err)
  let status=500, message='İşlem tamamlanamadı. Lütfen tekrar dene.'
  if(err instanceof ApiError) { status=err.status; message=err.message }
  else if(err instanceof ZodError) {
    status=422
    const issue=err.issues[0]
    message=issue?.code==='custom' && issue.message!=='Invalid input' ? issue.message
      : 'Formdaki eksik veya geçersiz bilgileri kontrol et.'
  } else if(err instanceof MulterError || err?.type==='entity.too.large') {
    status=413; message='Dosya veya istek boyutu uygun değil.'
  } else if(err?.type==='entity.parse.failed'||err instanceof URIError) {
    status=400; message='İstek biçimi geçersiz.'
  } else if(err?.code==='ERR_SQLITE_ERROR' && (err.errcode & 255)===19) {
    status=409; message='İşlem mevcut kayıtlarla çakışıyor.'
  }
  if(status===500) console.error(production?'İşlem hatası '+(err?.code||'500'):err)
  res.status(status).json({message,error:message})
}
app.use(errors)

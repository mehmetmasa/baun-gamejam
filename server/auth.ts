import {createHash, randomBytes} from 'node:crypto'
import {encode, matches} from './password.ts'
import {evaluationHashes} from './evaluation.ts'
import type { Request, Response, Router } from 'express'
import { z } from 'zod'
import { queueSecret } from './alerts.ts'
import { canRemoveJudge } from './games.ts'
import { db, all, one, run, tx, check, audit, event, requireRole, production, demo, evaluation, type User } from './base.ts'

const cookie = production ? '__Host-ada' : 'ada_session'
const hour = 3_600_000
const lifetime = 12 * hour
const validRole = z.enum(['aday', 'katilimci', 'egitmen', 'yardimci', 'juri', 'organizator'])
const roles = z.array(validRole).max(validRole.options.length).refine(a => new Set(a).size === a.length)
const emailAddress = z.string().trim().email().max(254).toLowerCase()
const nameField = z.string().trim().min(2).max(80).regex(/^[^\x00-\x1f\x7f]+$/u)
const newPassword = z.string().min(12).max(128).refine(p => p.trim().length >= 12)
const tokenField = z.string().regex(/^[\w-]{43}$/)
const idField = z.number().int().positive()
const token = () => randomBytes(32).toString('base64url')
const digest = (value:string) => createHash('sha256').update(value).digest('hex')
const domainList = (process.env.STUDENT_DOMAINS || (production?'':'ogr.balikesir.edu.tr,balikesir.edu.tr'))
  .split(',').map(d => d.trim().toLowerCase()).filter(Boolean)

export function studentEmail(email:string, userId?:number): boolean {
  const valid = emailAddress.safeParse(email)
  if (!valid.success) return false
  const domain = valid.data.split('@')[1]
  if(domain === 'example.test') {
    // Only the two pre-verified sample applicants may use this reserved domain.
    // The registration route never supplies a signed-in user ID.
    return demo || (evaluation && (userId===10 || userId===18) && valid.data==='user'+userId+'@example.test')
  }
  return domainList.includes(domain)
}

type Account = {id:number, name:string, email:string, avatar:number, admin:number}
function rolesOf(eventId:string,id:number): string[] {
  return all<{role:string}>('SELECT role FROM roles WHERE event_id=? AND user_id=? ORDER BY role',eventId,id).map(r=>r.role)
}
function forEvent(account:Account,eventId:string): User {
  const assigned = rolesOf(eventId,account.id)
  if (account.admin) assigned.unshift('yonetici')
  return {id:account.id,name:account.name,email:account.email,avatar:account.avatar,admin:!!account.admin,roles:assigned}
}
function sessionHash(req:Request) {
  const raw = req.headers.cookie?.split(';').map(c=>c.trim()).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1)
  return raw && tokenField.safeParse(raw).success ? digest(raw) : ''
}

export function identify(req:Request): User|null {
  const hash = sessionHash(req)
  if (!hash) return null
  const account = one<Account>(`SELECT u.id,u.name,u.email,u.avatar,u.admin
    FROM auth_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.hash=? AND s.expires_at>? AND u.active=1 AND u.verified=1`,hash,Date.now())
  return account ? forEvent(account,req.eventId) : null
}

const cookieOptions = {httpOnly:true, secure:production, sameSite:'lax' as const, path:'/'}
function startSession(req:Request,res:Response,id:number) {
  const secret = token()
  const account = one<Account>('SELECT id,name,email,avatar,admin FROM users WHERE id=? AND active=1 AND verified=1',id)
  check(account,401,'Giriş yapılamadı. Hesap bilgilerini kontrol et.')
  tx(()=>{
    run('DELETE FROM auth_sessions WHERE hash=? OR expires_at<=?', sessionHash(req),Date.now())
    run('INSERT INTO auth_sessions(hash,user_id,expires_at) VALUES(?,?,?)',digest(secret),id,Date.now()+lifetime)
    req.user = forEvent(account,req.eventId)
    audit(req,'auth.login')
  })
  res.cookie(cookie,secret,{...cookieOptions,maxAge:lifetime})
  res.json({user:req.user})
}

function revoke(id:number) {
  run('DELETE FROM auth_sessions WHERE user_id=?',id)
  run('DELETE FROM auth_keys WHERE user_id=?',id)
  run('UPDATE admission_memberships SET activation_hash=NULL WHERE application_id IN (SELECT id FROM applications WHERE user_id=?)',id)
  run("DELETE FROM mail_outbox WHERE user_id=? AND private=1 AND subject=''",id)
  run(`UPDATE mail_outbox SET body='', expires_at=min(expires_at,?)
       WHERE user_id=? AND private=1 AND subject<>'' AND status<>'sent'`,Date.now(),id)
}

// Persist both per-address and per-network budgets. Increment before asynchronous
// password verification, so concurrent submissions cannot bypass the ceiling.
function limit(req:Request,kind:string,email:string,perAccount:number,perIp:number) {
  return tx(()=>{
    const now = Date.now()
    const keys = [digest(kind+':mail:'+email),digest(kind+':ip:'+req.ip)]
    run('DELETE FROM auth_limits WHERE until_at<=?', now)
    for (const [i,key] of keys.entries()) {
      const current = one<{attempts:number}>('SELECT attempts FROM auth_limits WHERE bucket=?',key)
      check(!current || current.attempts < (i===0?perAccount:perIp),429,'Çok fazla deneme yaptın. 15 dakika sonra tekrar dene.')
      run(`INSERT INTO auth_limits(bucket,attempts,until_at) VALUES(?,1,?)
           ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1`,key,now+hour/4)
    }
    return keys
  })
}

function createAccount(name:string,email:string) {
  return run(`INSERT INTO users(name,email,password,active,verified,avatar,admin,created_at)
    VALUES(?,?,'',1,0,1,0,?)`,name,email,Date.now()).lastInsertRowid
}
function assign(eventId:string,id:number,assigned:string[]) {
  const before = rolesOf(eventId,id)
  // Removing membership can cascade to team access. Preserve unchanged rows.
  for(const role of before) {
    if(!assigned.includes(role)) run('DELETE FROM roles WHERE event_id=? AND user_id=? AND role=?',eventId,id,role)
  }
  for(const role of assigned) {
    if(!before.includes(role)) run('INSERT INTO roles(event_id,user_id,role) VALUES(?,?,?)',eventId,id,role)
  }
}

type Grant = {user_id:number, hash:string, expires_at:number}
function validKey(raw:string) {
  const grant = one<Grant>(`SELECT k.* FROM auth_keys k JOIN users u ON u.id=k.user_id
    WHERE k.hash=? AND k.expires_at>? AND u.active=1`,digest(raw),Date.now())
  check(grant,410,'Bağlantının süresi dolmuş veya bağlantı daha önce kullanılmış. Yeni bir bağlantı iste.')
  return grant
}

function requestLink(req:Request,id:number,activation:boolean) {
  const secret = token()
  const duration = activation ? 24 * hour : hour/2
  run('DELETE FROM auth_keys WHERE user_id=? OR expires_at<=?',id,Date.now())
  run('INSERT INTO auth_keys(hash,user_id,expires_at) VALUES(?,?,?)',digest(secret),id,Date.now()+duration)
  const link = '#/giris/sifre/'+secret
  const subject = activation ? 'Jam Adası hesabını etkinleştir' : 'Jam Adası şifreni yenile'
  const note = activation ? '24 saat içinde şifreni belirleyerek hesabını etkinleştir.' : 'Şifreni yenilemek için 30 dakika içinde bağlantıyı aç.'
  const site = (process.env.PUBLIC_URL || 'http://localhost:4173').replace(/\/+$/,'')
  // Draft workspaces require an existing session, so invitations must first
  // land on the public sign-in page. The key is always tied to its owner.
  const scope = event(req).state==='draft' ? '' : '?event='+encodeURIComponent(req.eventId)
  const destination = site+'/'+scope+link
  queueSecret(req.eventId,id,subject,note+' Bu tek kullanımlık bağlantıyı kimseyle paylaşma.\n\n'+destination,Date.now()+duration)
  return demo ? link : undefined
}

export function install(router:Router) {
  db.function('auth_search_key',{deterministic:true},value =>
    String(value).normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i').toLowerCase())
  db.exec(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions(user_id);
    CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions(expires_at);
    CREATE TABLE IF NOT EXISTS auth_keys (
      hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_keys_expiry ON auth_keys(expires_at);
    CREATE TABLE IF NOT EXISTS auth_limits (
      bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, until_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_limits_expiry ON auth_limits(until_at);
    CREATE TABLE IF NOT EXISTS profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      bio TEXT NOT NULL DEFAULT ''
    );
  `)

  if(demo) router.get('/auth/demo',(req,res)=>{
    const accounts = all<Pick<Account,'id'|'avatar'|'admin'>>(`SELECT id,avatar,admin FROM users
      WHERE active=1 AND verified=1 AND id BETWEEN 1 AND 14
        AND email=('user'||id||'@example.test') ORDER BY id`)
    res.json(accounts.map(({id,avatar,admin})=>({
      id,avatar,roles:admin ? ['yonetici'] : rolesOf(req.eventId,id)
    })))
  })

  if(demo) router.post('/auth/demo',(req,res)=>{
    const {id} = z.object({id:idField.max(14)}).parse(req.body)
    // Never let a user-created account be impersonated by its numeric ID.
    check(one('SELECT 1 FROM users WHERE id=? AND email=?',id,'user'+id+'@example.test'),404,'Örnek hesap bulunamadı.')
    startSession(req,res,id)
  })

  router.post('/auth/login',async(req,res)=>{
    const {email,password} = z.object({email:emailAddress,password:z.string().min(1).max(128)}).parse(req.body)
    const keys = limit(req,'login',email,8,50)
    const account = one<{id:number,password:string}>('SELECT id,password FROM users WHERE email=? AND active=1 AND verified=1',email)
    const correct = await matches(password,account?.password)
    check(correct && account && one('SELECT 1 FROM users WHERE id=? AND password=?',account.id,account.password),
      401,'E-posta veya şifre hatalı ya da hesap etkin değil.')
    for(const key of keys) run('UPDATE auth_limits SET attempts=attempts-1 WHERE bucket=?',key)
    startSession(req,res,account.id)
  })

  router.post('/auth/logout',(req,res)=>{
    run('DELETE FROM auth_sessions WHERE hash=?',sessionHash(req))
    if (req.user) audit(req,'auth.logout')
    res.clearCookie(cookie,cookieOptions).json({ok:true})
  })

  router.post('/auth/register',(req,res)=>{
    const {name,email} = z.object({name:nameField,email:emailAddress}).parse(req.body)
    check(studentEmail(email),422,'BAÜN öğrenci e-posta adresini kullan.')
    check(event(req).state==='published',409,'Bu etkinlik yeni kayıtlara açık değil.')
    limit(req,'mail',email,4,20)
    const link = tx(()=>{
      const previous = one('SELECT id,active,verified FROM users WHERE email=?',email)
      if (previous?.verified || previous?.active===0) return
      const id = previous?.id || createAccount(name,email)
      if(!previous) assign(req.eventId,id,['aday'])
      audit(req,'auth.register',String(id))
      return requestLink(req,id,true)
    })
    res.json({ok:true,link})
  })

  router.post('/auth/forgot',(req,res)=>{
    const {email} = z.object({email:emailAddress}).parse(req.body)
    limit(req,'mail',email,4,20)
    const account = one('SELECT id,verified FROM users WHERE email=? AND active=1',email)
    const link = account ? tx(()=>requestLink(req,account.id,!account.verified)) : undefined
    res.json({ok:true,link})
  })

  router.post('/auth/reset',async(req,res)=>{
    const {token,password} = z.object({token:tokenField,password:newPassword}).parse(req.body)
    validKey(token)
    const encoded = await encode(password)
    const id = tx(()=>{
      // Re-read under lock after asynchronous hashing to enforce single use.
      const user = validKey(token).user_id
      revoke(user)
      run('UPDATE users SET password=?,verified=1 WHERE id=?',encoded,user)
      audit(req,'auth.reset',String(user))
      return user
    })
    startSession(req,res,id)
  })

  router.post('/auth/password',async(req,res)=>{
    const {id,email} = requireRole(req)
    const {current,password} = z.object({current:z.string().min(1).max(128),password:newPassword}).parse(req.body)
    check(current!==password,422,'Yeni şifren mevcut şifrenden farklı olmalı.')
    limit(req,'change',email,8,50)
    const previous = one('SELECT password FROM users WHERE id=?',id)?.password
    check(await matches(current,previous),401,'Mevcut şifre hatalı.')
    const encoded = await encode(password)
    tx(()=>{
      check(identify(req)?.id===id,401,'Oturumun sona erdi.')
      check(run('UPDATE users SET password=? WHERE id=? AND password=?',encoded,id,previous).changes===1,
         409,'Şifren değişti. Tekrar giriş yap.')
      revoke(id)
      audit(req,'auth.password')
    })
    startSession(req,res,id)
  })

  router.get('/auth/profile',(req,res)=>{
    const user = requireRole(req)
    res.json({...user,bio:one('SELECT bio FROM profiles WHERE user_id=?',user.id)?.bio||''})
  })

  router.post('/auth/profile',(req,res)=>{
    const user = requireRole(req)
    const {name,bio,avatar} = z.object({name:nameField,bio:z.string().trim().max(260),avatar:z.number().int().min(1).max(8)}).strict().parse(req.body)
    tx(()=>{
      run('UPDATE users SET name=?,avatar=? WHERE id=?',name,avatar,user.id)
      run('INSERT INTO profiles(user_id,bio) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio',user.id,bio)
      audit(req,'profile.update')
    })
    res.json({ok:true})
  })
  installAdmin(router)
}

function installAdmin(router:Router) {
  router.get('/auth/users',(req,res)=>{
    requireRole(req,'yonetici')
    const {q,page} = z.object({q:z.string().trim().max(120).default(''),page:z.coerce.number().int().min(1).max(100000).default(1)}).parse(req.query)
    const filter = 'WHERE instr(auth_search_key(name),auth_search_key(?))>0 OR instr(lower(email),lower(?))>0'
    const total = one('SELECT count(*) AS n FROM users '+filter,q,q)?.n || 0
    const users = all(`SELECT id,name,email,avatar,active,verified,admin,
      (SELECT json_group_array(role) FROM roles WHERE event_id=? AND user_id=u.id) AS assigned
      FROM users u ${filter} ORDER BY id LIMIT 20 OFFSET ?`,req.eventId,q,q,20*(page-1))
      .map(({assigned,admin,verified,active,...rest})=>({
        ...rest,admin:!!admin,verified:!!verified,active:!!active,roles:JSON.parse(assigned)
      }))
    res.json({users,total})
  })

  router.post('/auth/invite',(req,res)=>{
    requireRole(req,'yonetici')
    check(event(req).state!=='archived',409,'Arşivlenmiş etkinliğe rol atanamaz.')
    const {name,email,roles:assigned} = z.object({name:nameField,email:emailAddress,roles}).strict().parse(req.body)
    const link = tx(()=>{
      check(!one('SELECT id FROM users WHERE email=?',email),409,'Bu kişi kayıtlı. Kullanıcı listesinden rol ata.')
      const id = createAccount(name,email)
      assign(req.eventId,id,assigned)
      audit(req,'auth.invite',String(id))
      return requestLink(req,id,true)
    })
    res.json({ok:true,link})
  })

  router.post('/auth/users',(req,res)=>{
    const actor = requireRole(req,'yonetici')
    const {id,active,roles:assigned} = z.object({id:idField,active:z.boolean(),roles}).strict().parse(req.body)
    check(id!==actor.id || active,409,'Kendi hesabını pasifleştiremezsin.')
    tx(()=>{
      const previous = one('SELECT active FROM users WHERE id=?',id)
      check(previous,404,'Kullanıcı bulunamadı.')
      const before = rolesOf(req.eventId,id)
      if (before.join(',')!==assigned.sort().join(',')) {
        check(event(req).state!=='archived',409,'Arşivlenmiş etkinliğin rolleri değiştirilemez.')
        if (before.includes('juri') && !assigned.includes('juri'))
          check(canRemoveJudge(req.eventId,id),409,'Kesinleşmiş değerlendirmesi olan jüri üyesinin rolü kaldırılamaz.')
        assign(req.eventId,id,assigned)
        audit(req,'roles.update',JSON.stringify({id,before,after:assigned}))
      }
      if(!!previous.active!==active) {
        run('UPDATE users SET active=? WHERE id=?',Number(active),id)
        if (!active) revoke(id)
        audit(req,active?'auth.activate':'auth.deactivate',String(id))
      }
    })
    res.json({ok:true})
  })

  router.post('/auth/revoke',(req,res)=>{
    requireRole(req,'yonetici')
    const {id} = z.object({id:idField}).parse(req.body)
    check(one('SELECT 1 FROM users WHERE id=?',id),404,'Kullanıcı bulunamadı.')
    tx(()=>{
      revoke(id)
      audit(req,'auth.revoke',String(id))
    })
    res.json({ok:true})
  })
}

export async function bootstrapAdmin() {
  if(one('SELECT 1 FROM users WHERE admin=1 AND active=1 AND verified=1')) return
  const email = emailAddress.safeParse(process.env.ADMIN_EMAIL)
  const password = newPassword.safeParse(process.env.ADMIN_PASSWORD)
  if(!email.success || !password.success)
    throw new Error('İlk açılışta ADMIN_EMAIL ve en az 12 karakterli ADMIN_PASSWORD gereklidir.')
  const encoded = await encode(password.data)
  tx(()=>{
    if (one('SELECT 1 FROM users WHERE admin=1 AND active=1 AND verified=1')) return
    const id = createAccount('Sistem Yöneticisi',email.data)
    run('UPDATE users SET admin=1,verified=1,password=? WHERE id=?',encoded,id)
  })
}

export function seed() {
  if(!demo && !evaluation) return
  const hashes=evaluation ? evaluationHashes(process.env.EVALUATION_HASHES) : null
  const examples:[string,string,number][] = [
    ['Deniz Kaya','katilimci',1],['Ege Akın','katilimci',2],['İdil Şen','katilimci',3],
    ['Mert Yalçın','katilimci',4],['Selin Acar','egitmen',5],['Can Eren','yardimci',6],
    ['Nehir Kurt','juri',7],['Okan Demir','organizator',8],['Ada Yel','yonetici',3],
    ['Lale Duru','aday',4],['Beril Uz','katilimci',2],['Pelin Gül','katilimci',6],
    ['Bora Altan','juri',1],['Mira Boz','organizator',5],
    ['Derya Can','katilimci',1],['Cem Çelik','katilimci',4],['Sıla Akın','katilimci',3],
  ]
  if(evaluation) examples.push(['Seda Kılıç','aday',4])
  examples.forEach(([name,role,avatar],index)=>{
    const id = index+1
    // Real administration always uses bootstrapAdmin, never a sample password.
    if(evaluation && role==='yonetici') return
    const password=hashes?.[String(id)] || ''
    run(`INSERT INTO users(id,name,email,password,active,avatar,admin,verified,created_at)
         VALUES(?,?,?,?,1,?,?,1,?)`,id,name,'user'+id+'@example.test',password,avatar,Number(role==='yonetici'),Date.now())
    if(role!=='yonetici') {
      for (const eventId of id===18?['2027']:id>14?['2026']:['2027','kis','2026'])
        run('INSERT INTO roles(event_id,user_id,role) VALUES(?,?,?)',eventId,id,role)
    }
  })
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import nodemailer from 'nodemailer'
import { check, db, one, run, tx } from './base.ts'

export function migrateMail() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS mail_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL REFERENCES events(id),
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL, body TEXT NOT NULL,
      private INTEGER NOT NULL CHECK(private IN (0,1)), role TEXT NOT NULL DEFAULT 'all',
      created_at INTEGER NOT NULL, expires_at INTEGER,
      status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sending','sent','failed')),
      attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, sent_at INTEGER,
      CHECK(private=1 OR user_id IS NOT NULL)
    );
    CREATE INDEX IF NOT EXISTS mail_due ON mail_outbox(status,next_at);
    CREATE INDEX IF NOT EXISTS mail_history ON mail_outbox(event_id,private,id DESC);
    CREATE INDEX IF NOT EXISTS mail_retention ON mail_outbox(expires_at);
    CREATE INDEX IF NOT EXISTS mail_age ON mail_outbox(created_at) WHERE private=0;
  `)
}

// Authentication mail has no public subject. A time-limited invitation also
// has an encrypted body but exposes its ordinary subject for delivery tracking.
// Neither the link nor the encrypted contents are part of the tracking API.
const secret = process.env.MAIL_SECRET
const key = secret && secret.length >= 32 ? createHash('sha256').update(secret).digest()
  : process.env.NODE_ENV === 'production' ? null : randomBytes(32)

type Letter = { to: string, subject: string, text: string }
type Job = { id: number, event_id: string, user_id: number|null, subject: string, body: string,
  private: number, attempts: number, email: string|null, active: number|null }

// Password-protected evaluation accounts use a reserved domain. Keep their
// in-app notifications without handing synthetic recipients to an SMTP relay.
export function syntheticRecipient(address:string) {
  return process.env.NODE_ENV==='production' && /@example\.test$/i.test(address)
}

function secureJob(eventId:string, userId:number|null, message:Letter, expiresAt:number, publicSubject='') {
  if(syntheticRecipient(message.to)) return
  check(key,503,'Güvenli posta ayarları eksik.')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm',key,iv)
  cipher.setAAD(Buffer.from(JSON.stringify([eventId,userId])))
  const encrypted = Buffer.concat([iv,cipher.update(JSON.stringify(message)),cipher.final(),cipher.getAuthTag()])
  const now=Date.now()
  run(`INSERT INTO mail_outbox(event_id,user_id,subject,body,private,created_at,next_at,expires_at)
       VALUES(?,?,?,?,1,?,?,?)`,eventId,userId,publicSubject,encrypted.toString('base64'),now,now,expiresAt)
}

export function queueSecret(eventId:string, userId:number, subject:string, body:string, expiresAt=Date.now()+1_800_000) {
  const account=one<{email:string}>('SELECT email FROM users WHERE id=? AND active=1',userId)
  if (account) tx(()=>{
    // The authentication service issues a single current link per person.
    run("DELETE FROM mail_outbox WHERE user_id=? AND private=1 AND subject=''",userId)
    secureJob(eventId,userId,{to:account.email,subject,text:body},expiresAt)
  })
}

export function cancelActivationMail(eventId:string,userId:number) {
  run(`UPDATE mail_outbox SET body='', expires_at=min(expires_at,?)
       WHERE event_id=? AND user_id=? AND private=1 AND subject<>'' AND status<>'sent'`,
       Date.now(),eventId,userId)
}

export function queueActivationMail(eventId:string,userId:number,message:Letter,expiresAt:number) {
  cancelActivationMail(eventId,userId)
  secureJob(eventId,userId,message,expiresAt,message.subject)
}

export function queueVerification(eventId:string, email:string, subject:string, body:string, expiresAt=Date.now()+1_800_000) {
  secureJob(eventId,null,{to:email,subject,text:body},expiresAt)
}

function openJob(job: Job): Letter {
  check(key,503,'Güvenli posta ayarları eksik.')
  const data = Buffer.from(job.body,'base64')
  const decipher = createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
  decipher.setAAD(Buffer.from(JSON.stringify([job.event_id,job.user_id])))
  decipher.setAuthTag(data.subarray(-16))
  const message:Letter = JSON.parse(Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()]).toString())
  check(job.user_id===null || job.email===message.to,409,'Hesap adresi değişti.')
  return message
}

export function smtpConfigured() {
  return process.env.NODE_ENV!=='test' && !!process.env.SMTP_URL && !!process.env.MAIL_FROM
}

async function smtp(letter:Letter) {
  check(!syntheticRecipient(letter.to),409,'Örnek hesaba e-posta gönderilemez.')
  check(smtpConfigured(),503,'Posta sunucusu ayarlanmadı.')
  const url = new URL(process.env.SMTP_URL!)
  const secure = url.protocol==='smtps:'
  check(secure || url.protocol==='smtp:',503,'Geçersiz posta sunucusu.')
  const transport = nodemailer.createTransport({
    host:url.hostname, port:Number(url.port)||(secure?465:587), secure, requireTLS:true,
    auth:url.username ? {user:decodeURIComponent(url.username),pass:decodeURIComponent(url.password)} : undefined,
    connectionTimeout:10_000, greetingTimeout:10_000, socketTimeout:20_000,
    disableFileAccess:true, disableUrlAccess:true
  })
  await transport.sendMail({...letter,from:process.env.MAIL_FROM})
}

// Claim a job under a short transaction. A lease also lets a new process
// recover work interrupted by a restart. No transaction spans SMTP I/O.
function claim(now:number) {
  return tx(()=>{
    const job=one<Job>(`SELECT m.*, u.email,u.active AND (m.role='all' OR EXISTS (
          SELECT 1 FROM roles r WHERE r.event_id=m.event_id AND r.user_id=m.user_id AND r.role=m.role
        )) AS active FROM mail_outbox m LEFT JOIN users u ON u.id=m.user_id
      WHERE m.status IN ('queued','sending') AND m.next_at<=?
        AND (m.expires_at IS NULL OR m.expires_at>?)
      ORDER BY m.private DESC,m.next_at,m.id LIMIT 1`,now,now)
    if (!job) return
    run("UPDATE mail_outbox SET status='sending',attempts=attempts+1,next_at=? WHERE id=?",now+15*60_000,job.id)
    return job
  })
}

export async function deliverMail(send:(letter:Letter)=>Promise<void>=smtp) {
  const now=Date.now()
  run("DELETE FROM mail_outbox WHERE private=1 AND subject='' AND expires_at<=?",now)
  run("UPDATE mail_outbox SET body='' WHERE expires_at<=? AND body<>''",now)
  run("DELETE FROM mail_outbox WHERE (private=0 OR subject<>'') AND created_at<?",now-180*86_400_000)
  async function processOne() {
    const job=claim(Date.now())
    if (!job) return false
    const attempt=job.attempts+1
    try {
      check(job.user_id===null || (job.active && job.email),409,'Hesap etkin değil.')
      const letter = job.private ? openJob(job) : {to:job.email!,subject:job.subject,text:job.body}
      await send(letter)
      run(`UPDATE mail_outbox SET status='sent',sent_at=?,body='' WHERE id=? AND status='sending' AND attempts=?`,
        Date.now(),job.id,attempt)
    } catch {
      // Do not log SMTP error strings: they may contain addresses or credentials.
      const retry=attempt<3 && (send!==smtp || smtpConfigured())
      run(`UPDATE mail_outbox SET status=?,next_at=? WHERE id=? AND status='sending' AND attempts=?`,
        retry?'queued':'failed',Date.now()+60_000*attempt,job.id,attempt)
    }
    return true
  }
  await Promise.all(Array.from({length:3},async()=>{
    for (let i=0;i<10;i++) if (!await processOne()) break
  }))
}

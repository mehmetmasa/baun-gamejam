import { backup, DatabaseSync } from 'node:sqlite'
import { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import {checkDatabaseMode,defaultPath} from '../server/environment.ts'
const root=fileURLToPath(new URL('../',import.meta.url))

export function paths(action:'backup'|'restore'){
  if (process.argv.length!==3 || !process.argv[2]) throw new Error('Kullanım: npm run '+action+' -- yedek.sqlite')
  if (process.env.NODE_ENV==='test' && !process.env.DATABASE_PATH) throw new Error('Test için ayrı bir DATABASE_PATH gerekli.')
  const live=resolve(process.env.DATABASE_PATH || defaultPath)
  const archive=resolve(process.argv[2])
  const destination=action==='backup'?archive:live
  const source=action==='backup'?live:archive
  if (live===archive || !lstatSync(source).isFile()) throw new Error('Kaynak için hedefle aynı olmayan normal bir dosya seçin.')
  if (!/\.(sqlite3?|db)$/i.test(destination)) throw new Error('Hedef .sqlite, .sqlite3 veya .db uzantılı olmalı.')
  mkdirSync(dirname(destination),{recursive:true,mode:0o700})
  const directory=realpathSync(dirname(destination))+sep
  if (['assets','pages'].some(dir=>directory.startsWith(join(root,dir)+sep))) {
    throw new Error('Veritabanı ve yedekler herkese açık dizinlerde tutulamaz.')
  }
  return {live,archive}
}

export function offline(path:string) {
  if (['-wal','-shm','-journal'].some(s=>existsSync(path+s))) {
    throw new Error('SQLite işlem dosyası var. Uygulamayı ve diğer bağlantıları düzgün şekilde kapatın.')
  }
}

function verify(db:DatabaseSync){
  const checks=db.prepare('PRAGMA integrity_check').all()
  if (checks.length!==1 || checks[0].integrity_check!=='ok' || db.prepare('PRAGMA foreign_key_check').get()) {
    throw new Error('SQLite bütünlük veya yabancı anahtar denetimi başarısız.')
  }
  if (!db.prepare("SELECT 1 FROM migrations WHERE name='001_core.sql'").get() ||
      !db.prepare('SELECT 1 FROM events LIMIT 1').get()) throw new Error('Jam Adası veritabanı gerekli.')
  checkDatabaseMode(db)
  db.prepare('SELECT id,user_id,content FROM files LIMIT 0').all()
}

// Prepare the snapshot on the target filesystem. The destination only appears
// after SQLite finishes copying committed pages and both consistency checks pass.
export async function snapshot(source:string, target:string, restore=false) {
  const temp=mkdtempSync(join(dirname(target),'.jam-snapshot-'))
  const stage=join(temp,'copy.sqlite')
  try {
    // A writable backup source connection lets SQLite clean up the WAL on
    // last close. Never change the operator's backup when restoring.
    const input=new DatabaseSync(source,{readOnly:restore})
    try { await backup(input,stage) } finally { input.close() }
    chmodSync(stage,0o600)
    const copy=new DatabaseSync(stage)
    try {
      copy.exec('PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL')
      verify(copy)
      if (restore) {
        // Old snapshots must not revive logged-out sessions or consumed tokens.
        const invitations=copy.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='admission_memberships'").get()
        copy.exec(`BEGIN IMMEDIATE;
          ${invitations ? 'UPDATE admission_memberships SET activation_hash=NULL;' : ''}
          DELETE FROM auth_sessions;
          DELETE FROM auth_keys;
          DELETE FROM lesson_qr;
          DELETE FROM mail_outbox WHERE private=1 AND subject='';
          UPDATE mail_outbox SET body='',expires_at=unixepoch()*1000 WHERE private=1 AND status<>'sent';
          UPDATE mail_outbox SET status='failed' WHERE status IN ('queued','sending');
          COMMIT;`)
        verify(copy)
      }
    } finally { copy.close() }
    offline(stage)
    return {stage, cleanup:()=>rmSync(temp,{recursive:true,force:true})}
  } catch(error) {
    rmSync(temp,{recursive:true,force:true})
    throw error
  }
}

export async function save(source:string,target:string) {
  offline(target)
  if (existsSync(target)) throw new Error('Aynı adda bir dosya var. Yeni bir ad seçin.')
  const {stage,cleanup}=await snapshot(source,target)
  try {
    // Atomic no-replace publish, even if another backup job finishes first.
    linkSync(stage,target)
  } finally { cleanup() }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {live,archive}=paths('backup')
  await save(live,archive)
  console.log('Yedek doğrulandı ve kaydedildi.',basename(archive))
}

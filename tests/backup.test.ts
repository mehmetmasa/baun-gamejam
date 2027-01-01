import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import assert from 'node:assert/strict'

test('WAL yedeği dosyaları kapsar, geri yükleme önceki kayıtları saklar ve oturumları iptal eder',t=>{
  const dir=mkdtempSync(join(tmpdir(),'jam-restore-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const live=join(dir,'development.sqlite')
  const archive=join(dir,'kopya.sqlite')
  function exec(args:string[],path=live,demo=true){
    return spawnSync(process.execPath,['--import','tsx',...args],{encoding:'utf8',env:{
      ...process.env,NODE_ENV:'development',DATABASE_PATH:path,DEMO:String(demo)
    }})
  }
  const sample=exec(['--input-type=module','-e',"import './server/app.ts';import {db} from './server/base.ts';db.close()"])
  assert.equal(sample.status,0,sample.stderr)
  const save=['scripts/backup.ts',archive], restore=['scripts/restore.ts',archive]
  const before=new DatabaseSync(live)
  let transcript
  try {
    before.exec(`PRAGMA journal_mode=WAL;
      UPDATE events SET name='Yedekteki ad' WHERE id='2027';
      INSERT INTO auth_sessions VALUES('deneme',1,9999999999999);
      INSERT INTO auth_keys VALUES('eski',1,9999999999999);
      INSERT INTO admission_memberships(application_id,activation_hash,created_at)
      SELECT id,lower(hex(randomblob(32))),123 FROM applications WHERE event_id='2027' AND user_id=10;`)
    transcript=before.prepare("SELECT content FROM files WHERE kind='transcript'").get()!.content
    const saved=exec(save)
    assert.equal(saved.status,0,saved.stderr)
    assert.equal(statSync(archive).mode & 0o777,0o600)
    assert.notEqual(exec(save).status,0)
    before.exec("UPDATE events SET name='Yeni ad' WHERE id='2027'")
    assert.match(exec(restore).stderr,/işlem dosyası/)
  } finally {before.close()}
  const bytes=readFileSync(archive)
  assert.match(exec(restore,live,false).stderr,/ortamları/)
  const restored=exec(restore)
  assert.equal(restored.status,0,restored.stderr)
  const safety=readdirSync(dir).find(f=>f.startsWith('development.sqlite.before-'))
  assert.ok(safety)
  const previous=new DatabaseSync(join(dir,safety),{readOnly:true})
  const after=new DatabaseSync(live,{readOnly:true})
  try {
    const query="SELECT name FROM events WHERE id='2027'"
    assert.equal(previous.prepare(query).get()!.name,'Yeni ad')
    assert.equal(after.prepare(query).get()!.name,'Yedekteki ad')
    assert.deepEqual(after.prepare("SELECT content FROM files WHERE kind='transcript'").get()!.content,transcript)
    assert.equal(after.prepare('SELECT count(*) n FROM admission_memberships WHERE activation_hash IS NOT NULL').get()!.n,0)
    for (const table of ['auth_sessions','auth_keys'])assert.equal(after.prepare('SELECT 1 FROM '+table).get(),undefined)
  } finally {after.close();previous.close()}
  assert.deepEqual(readFileSync(archive),bytes)
  assert.equal(exec(restore,join(dir,'yeni.sqlite')).status,0)
  const badPath=join(dir,'bozuk.sqlite')
  const bad=new DatabaseSync(badPath)
  bad.exec('PRAGMA foreign_keys=OFF;CREATE TABLE parent(id INTEGER PRIMARY KEY);CREATE TABLE child(ref INTEGER REFERENCES parent(id));INSERT INTO child VALUES(42)')
  bad.close()
  assert.match(exec(['scripts/restore.ts',badPath]).stderr,/yabancı anahtar/)
  assert.deepEqual(readFileSync(archive),bytes)
})

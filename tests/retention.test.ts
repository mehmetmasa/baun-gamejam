import test from 'node:test'
import assert from 'node:assert/strict'
import '../server/app.ts'
import { db, one, run } from '../server/base.ts'
import { privateRetention } from '../server/retention.ts'

test('Arşiv saklama süresi ve ön izleme korunur, temizleme etkinlik kararlarını etkilemez',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2030-01-01')})
  run("INSERT INTO admission_drafts(event_id,user_id,data,updated_at) VALUES ('2026',1,'{}',?)",Date.now())
  run(`INSERT INTO files(id,event_id,user_id,kind,mime,size,content,created_at)
    SELECT 'old','2026',user_id,kind,mime,size,content,created_at FROM files WHERE event_id='2027' AND user_id=10`)
  run("UPDATE applications SET transcript='old' WHERE event_id='2026' AND user_id=10")
  const expected=[{event_id:'2026',transcripts:1,drafts:1}]
  assert.throws(()=>privateRetention(db,-1,true))
  assert.deepEqual(privateRetention(db,3650,true),[])
  assert.deepEqual(privateRetention(db,365).map(r=>({...r})),expected)
  assert.ok(one("SELECT 1 FROM files WHERE id='old'"))
  assert.deepEqual(privateRetention(db,365,true).map(r=>({...r})),expected)
  assert.equal(one("SELECT 1 FROM files WHERE id='old'"),undefined)
  assert.equal(one("SELECT 1 FROM admission_drafts WHERE event_id='2026'"),undefined)
  assert.ok(one("SELECT 1 FROM applications WHERE event_id='2026' AND status='rejected' AND transcript IS NULL AND user_id=10"))
  assert.ok(one("SELECT 1 FROM applications WHERE event_id='2027' AND transcript IS NOT NULL AND user_id=10"))
  assert.ok(one("SELECT 1 FROM audit_log WHERE event_id='2026' AND action='retention.purge'"))
  assert.deepEqual(privateRetention(db,365,true),[])
})

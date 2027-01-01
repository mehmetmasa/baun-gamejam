import type { DatabaseSync } from 'node:sqlite'

type Summary={event_id:string,transcripts:number,drafts:number}

// Run offline from an operator shell. The public archive and the historical
// decisions used for repeat applications remain intact. Never print identities.
export function privateRetention(db:DatabaseSync,days:number,apply=false) {
  if(!Number.isInteger(days)||days<1||days>36500) throw new Error('Saklama süresi 1–36500 gün aralığında olmalı.')
  if(apply) db.exec('PRAGMA secure_delete=ON; BEGIN IMMEDIATE')
  try {
    const cutoff=new Date(Date.now()+3*3600000-days*86400000).toISOString().slice(0,10)
    const rows=db.prepare(`SELECT e.id AS event_id,
      (SELECT count(*) FROM files WHERE event_id=e.id AND kind='transcript') AS transcripts,
      (SELECT count(*) FROM admission_drafts WHERE event_id=e.id) AS drafts
      FROM events e WHERE e.state='archived' AND e.end<? ORDER BY e.end`)
      .all(cutoff) as Summary[]
    const targets=rows.filter(row=>row.transcripts || row.drafts)
    if(apply) {
      for (const {event_id,transcripts,drafts} of targets) {
        db.prepare('DELETE FROM admission_drafts WHERE event_id=?').run(event_id)
        db.prepare('UPDATE applications SET transcript=NULL WHERE event_id=?').run(event_id)
        db.prepare("DELETE FROM files WHERE event_id=? AND kind='transcript'").run(event_id)
        db.prepare(`INSERT INTO audit_log(event_id,user_id,action,detail,created_at)
          VALUES (?,NULL,'retention.purge',?,?)`).run(event_id,JSON.stringify({transcripts,drafts,days}),Date.now())
      }
      db.exec('COMMIT')
    }
    return targets
  } catch(error) {
    if(apply) db.exec('ROLLBACK')
    throw error
  }
}

import type { Request, Router } from 'express'
import { z } from 'zod'
import { all, audit, check, db, event, one, requireRole, run, tx } from './base.ts'
import { publicGames } from './submission.ts'

const label = z.string().trim().min(2).max(64)
const criterion = z.strictObject({
  name: label, min: z.int().min(0), max: z.int().max(100), weight: z.int().min(1).max(100)
}).refine(c => c.max > c.min)
const criteria = z.array(criterion).min(1).max(12)
const policySchema = z.strictObject({
  criteria, resultsAt: z.int().positive().max(Date.parse('9999-12-31T23:59:59+03:00')), tie: z.int().nonnegative(),
  awards: z.array(z.strictObject({name: label, by: z.string().regex(/^(total|votes|[0-9]|1[01])$/)})).min(1).max(10)
})
type Policy = z.infer<typeof policySchema>
const submission = z.int().positive()
const reviewSchema = z.strictObject({
  submission, criteria, ratings: z.array(z.int().nullable()).max(12),
  note: z.string().trim().max(600), final: z.boolean()
})
const unique = (entries:{name:string}[]) => new Set(entries.map(c => c.name.toLocaleLowerCase('tr'))).size === entries.length
const fixed = (n:number) => Math.round(n * 100) / 100

export function juryPolicy(eventId:string):Policy {
  const row = one(`SELECT e.end,json_extract(e.config,'$.jamEnd') jamEnd,p.config
    FROM events e LEFT JOIN game_policies p ON e.id=p.event_id WHERE e.id=?`,eventId)
  check(row,404,'Etkinlik bulunamadı.')
  return {
    criteria: [
      {name:'Oynanış',min:0,max:10,weight:30},
      {name:'Özgünlük',min:0,max:10,weight:30},
      {name:'Temaya uyum',min:0,max:10,weight:25},
      {name:'Sunum',min:0,max:10,weight:15}
    ],
    resultsAt: Math.max(Date.parse(row.end+'T20:00:00+03:00'),(row.jamEnd || 0) + 3600000),
    tie: 0,
    awards: [{name:'Büyük ödül',by:'total'},{name:'Halkın favorisi',by:'votes'},{name:'En özgün oyun',by:'1'}],
    ...JSON.parse(row.config || '{}')
  }
}

// Normalise each criterion onto its configured share of a 100-point scale.
export function score(criteria:Policy['criteria'], ratings:(number|null)[], final:boolean) {
  check(ratings.length===criteria.length,400,'Her ölçüt için bir puan alanı gönder.')
  return fixed(criteria.reduce((total,c,i)=>{
    const value = ratings[i]
    if (value===null && !final) return total
    check(value!==null && Number.isInteger(value) && value>=c.min && value<=c.max,400,'Puan aralığını ve eksik ölçütleri kontrol et.')
    return total + (value-c.min) * c.weight / (c.max-c.min)
  },0))
}

function tally(eventId:string,policy:Policy,includePending=false) {
  const votes = new Map<number,number>(all(`SELECT submission_id,count(*) AS n FROM game_votes
    WHERE event_id=? GROUP BY submission_id`,eventId).map(v=>[v.submission_id,v.n]))
  const scores = new Map<number,{n:number,total:number,points:number[]}>()
  for (const r of all('SELECT submission_id,total,ratings FROM game_reviews WHERE event_id=? AND final=1',eventId)) {
    const row = scores.get(r.submission_id) ?? {n:0,total:0,points:policy.criteria.map(()=>0)}
    const ratings:number[] = JSON.parse(r.ratings)
    row.points.forEach((value,i)=> row.points[i] = value+ratings[i])
    row.total+=r.total
    row.n++
    scores.set(r.submission_id,row)
  }
  const entries = all<{id:number,team_id:number,team:string,title:string,created_at:number}>(
    `SELECT id,team_id,team,title,created_at FROM submissions WHERE event_id=? AND final=1 AND (published=1 OR ?=1)`,
    eventId,Number(includePending)).map(game=>{
    const row = scores.get(game.id)
    return {
      submission_id:game.id, team_id:game.team_id, team:game.team, title:game.title,
      total:row ? fixed(row.total/row.n) : null, votes:votes.get(game.id) ?? 0,
      time:game.created_at, points:row ? row.points.map(v=>v/row.n) : []
    }
  })
  // Ties use the designated criterion, then the earliest delivery, then a stable submission key.
  type Entry = typeof entries[number]
  const compare = (a:Entry,b:Entry)=>
    (b.points[policy.tie]??-1)-(a.points[policy.tie]??-1) || a.time-b.time || a.submission_id-b.submission_id
  function clean({points,time,...entry}:Entry) { return entry }
  const selected = (row:Entry,by:string)=>by==='votes'? row.votes : by==='total'? row.total : row.points[Number(by)]
  const awards = policy.awards.flatMap(({name,by})=>{
    const candidates = entries.filter(row=>by==='votes' ? row.votes>0 : row.total!==null)
    const winner = candidates.sort((a,b)=>Number(selected(b,by))-Number(selected(a,by)) || compare(a,b))[0]
    return winner ? [{name,...clean(winner)}] : []
  })
  const ranking = entries.sort((a,b)=>(b.total??-1)-(a.total??-1) || compare(a,b)).map(clean)
  return {ranking,awards}
}

export function publicResults(eventId:string) {
  const policy = juryPolicy(eventId)
  return Date.now() >= policy.resultsAt ? tally(eventId,policy) : null
}

const isLocked = (id:string) => !!one('SELECT 1 FROM game_reviews WHERE event_id=? LIMIT 1',id)
export function canRemoveJudge(eventId:string,id:number):boolean {
  return !one('SELECT 1 FROM game_reviews WHERE event_id=? AND judge_id=? AND final=1 LIMIT 1',eventId,id)
}
const closed = (req:Request,p:Policy) => Date.now() >= p.resultsAt || event(req).state==='archived'
function ensureOpen(req:Request,p:Policy) {
  check(!closed(req,p),409,'Oylama ve değerlendirme süresi sona erdi.')
}
function judge(req:Request) {
  const user=requireRole(req,'juri')
  check(user.roles.includes('juri'),403,'Bu etkinliğin jüri listesinde değilsin.')
  return user.id
}
function eligible(eventId:string) {
  return all<{id:number,name:string}>(`SELECT DISTINCT u.id,u.name FROM users u JOIN roles r ON r.user_id=u.id
    WHERE r.event_id=? AND u.active=1 AND u.verified=1 AND r.role IN ('egitmen','yardimci','organizator')
    AND NOT EXISTS(SELECT 1 FROM team_members m WHERE m.event_id=r.event_id AND m.user_id=u.id)
    AND NOT EXISTS(SELECT 1 FROM roles j WHERE j.event_id=r.event_id AND j.user_id=u.id AND j.role='juri')
    ORDER BY u.name`,eventId)
}
function ownTeam(eventId:string,userId:number):number|undefined {
  return one('SELECT team_id FROM team_members WHERE event_id=? AND user_id=?',eventId,userId)?.team_id
}

type JudgeProgress = {
  id:number, name:string, done:number[], skipped:number[], pending:string[], locked:boolean
}

// A judge can be both a current team member and a credited former participant.
// The same assignment matrix powers eligibility checks, reports and certificates.
// Unique membership and credit keys keep each judge/game pair to a single row.
export function juryProgress(eventId:string, judgeId?:number) {
  const members=new Map<number,JudgeProgress>()
  const byGame=new Map<number,{expected:number,reviewed:number}>()
  let expected=0,reviewed=0
  const rows=all<{id:number,name:string,game:number|null,title:string,skipped:number,done:number}>(`
    SELECT r.user_id id,u.name,s.id game,s.title,
      (c.user_id IS NOT NULL OR m.user_id IS NOT NULL) skipped,COALESCE(v.final,0) done
    FROM roles r JOIN users u ON u.id=r.user_id AND u.active=1
    LEFT JOIN submissions s ON s.event_id=r.event_id AND s.final=1
    LEFT JOIN submission_credits c ON c.submission_id=s.id AND c.user_id=r.user_id
    LEFT JOIN team_members m ON m.event_id=r.event_id AND m.team_id=s.team_id AND m.user_id=r.user_id
    LEFT JOIN game_reviews v ON v.event_id=r.event_id AND v.submission_id=s.id AND v.judge_id=r.user_id
    WHERE r.event_id=? AND r.role='juri' AND (? IS NULL OR r.user_id=?)
    ORDER BY u.name,r.user_id,s.id`,eventId,judgeId??null,judgeId??null)
  for(const row of rows) {
    let member=members.get(row.id)
    if(!member) {
      member={id:row.id,name:row.name,done:[],skipped:[],pending:[],locked:false}
      members.set(row.id,member)
    }
    if(row.game===null) continue
    const game=byGame.get(row.game)??{expected:0,reviewed:0}
    byGame.set(row.game,game)
    if(row.done) member.locked=true
    if(row.skipped) {
      member.skipped.push(row.game)
      continue
    }
    game.expected++
    expected++
    if(row.done) {
      member.done.push(row.game)
      game.reviewed++
      reviewed++
    } else member.pending.push(row.title)
  }
  return {judges:[...members.values()],byGame,expected,reviewed}
}

export function install(router:Router) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS game_policies (
      event_id TEXT PRIMARY KEY REFERENCES events(id), config TEXT NOT NULL CHECK(json_valid(config))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS submission_event_key ON submissions(event_id,id);
    CREATE TABLE IF NOT EXISTS game_reviews (
      event_id TEXT NOT NULL, submission_id INTEGER NOT NULL,
      judge_id INTEGER NOT NULL REFERENCES users(id), ratings TEXT NOT NULL CHECK(json_valid(ratings)), note TEXT NOT NULL,
      total REAL NOT NULL CHECK(total BETWEEN 0 AND 100), final INTEGER NOT NULL CHECK(final IN (0,1)),
      updated_at INTEGER NOT NULL, PRIMARY KEY(event_id,submission_id,judge_id),
      FOREIGN KEY(event_id,submission_id) REFERENCES submissions(event_id,id)
    );
    CREATE INDEX IF NOT EXISTS by_judge ON game_reviews(event_id,judge_id,final);
    CREATE TRIGGER IF NOT EXISTS protect_final_review BEFORE UPDATE ON game_reviews
      WHEN OLD.final=1 BEGIN SELECT RAISE(ABORT,'final_review'); END;
    CREATE TABLE IF NOT EXISTS game_votes (
      event_id TEXT NOT NULL, submission_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, PRIMARY KEY(event_id,user_id),
      FOREIGN KEY(event_id,submission_id) REFERENCES submissions(event_id,id)
    );
    CREATE INDEX IF NOT EXISTS votes_by_entry ON game_votes(event_id,submission_id);
  `)

  router.get('/games',(req,res)=>{
    const id=req.eventId, policy=juryPolicy(id)
    const vote=req.user && one('SELECT submission_id FROM game_votes WHERE event_id=? AND user_id=?',id,req.user.id)
    const results=publicResults(id)
    const team=req.user && ownTeam(id,req.user.id)
    const feedback=results && team ? all(`SELECT r.submission_id,r.note FROM game_reviews r
      JOIN submissions s ON s.id=r.submission_id AND s.event_id=r.event_id
      WHERE r.event_id=? AND s.team_id=? AND r.final=1 AND r.note<>'' AND s.published=1`,id,team) : []
    res.json({games:publicGames(id),serverNow:Date.now(),resultsAt:policy.resultsAt,closed:closed(req,policy),vote:vote?.submission_id??null,results,feedback})
  })
  router.post('/games/vote',(req,res)=>{
    const user=requireRole(req), id=req.eventId
    const input=z.strictObject({submission}).parse(req.body)
    tx(()=>{
      ensureOpen(req,juryPolicy(id))
      check(event(req).state==='published',403,'Bu etkinlik oylamaya açık değil.')
      check(one(`SELECT 1 FROM submissions WHERE event_id=? AND id=? AND published=1 AND final=1`,id,input.submission),
        404,'Oylamaya açık bir oyun seç.')
      const result=run(`INSERT INTO game_votes(event_id,submission_id,user_id,created_at)
        VALUES(?,?,?,?) ON CONFLICT(event_id,user_id) DO NOTHING`,id,input.submission,user.id,Date.now())
      check(result.changes===1,409,'Bu etkinlikte oyunu daha önce kullandın.')
      audit(req,'games.vote')
    })
    res.json({ok:true})
  })

  router.get('/jury',(req,res)=>{
    const userId=judge(req), id=req.eventId, policy=juryPolicy(id)
    const {byGame}=juryProgress(id,userId)
    const games=publicGames(id,true).filter(g=>byGame.get(g.id)?.expected)
    const reviews=all(`SELECT submission_id,ratings,total,note,final FROM game_reviews WHERE event_id=? AND judge_id=?`,id,userId)
      .filter(row=>byGame.get(row.submission_id)?.expected)
      .map(row=>({...row,ratings:JSON.parse(row.ratings),final:!!row.final}))
    res.json({games,reviews,policy,serverNow:Date.now(),closed:closed(req,policy)})
  })
  router.post('/jury/review',(req,res)=>{
    const userId=judge(req), id=req.eventId
    const input=reviewSchema.parse(req.body)
    const total=tx(()=>{
      const policy=juryPolicy(id)
      ensureOpen(req,policy)
      const assignment=juryProgress(id,userId).byGame.get(input.submission)
      check(assignment,404,'Kesinleşmiş teslim bulunamadı.')
      check(assignment.expected,403,'Kendi takımına puan veremezsin.')
      check(JSON.stringify(input.criteria)===JSON.stringify(policy.criteria),409,'Ölçütler değişti. Puan kartını yenile.')
      const total=score(policy.criteria,input.ratings,input.final)
      const result=run(`INSERT INTO game_reviews(event_id,submission_id,judge_id,ratings,note,total,final,updated_at)
        VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(event_id,submission_id,judge_id)
        DO UPDATE SET ratings=excluded.ratings,note=excluded.note,total=excluded.total,final=excluded.final,
        updated_at=excluded.updated_at WHERE game_reviews.final=0`,
        id,input.submission,userId,JSON.stringify(input.ratings),input.note,total,Number(input.final),Date.now())
      check(result.changes===1,409,'Onaylanan değerlendirme değiştirilemez.')
      audit(req,input.final?'jury.confirm':'jury.draft',String(input.submission))
      return total
    })
    res.json({total})
  })

  router.get('/jury/manage',(req,res)=>{
    requireRole(req,'organizator')
    const id=req.eventId, policy=juryPolicy(id)
    const {judges,expected,reviewed}=juryProgress(id)
    const finished=closed(req,policy)
    res.json({policy,locked:isLocked(id),closed:finished,judges,expected,reviewed,
      candidates:eligible(id),...tally(id,policy,!finished)})
  })
  router.post('/jury/manage',(req,res)=>{
    requireRole(req,'organizator')
    const id=req.eventId, p=policySchema.parse(req.body)
    check(p.criteria.reduce((sum,c)=>sum+c.weight,0)===100,400,'Ölçüt ağırlıklarının toplamı %100 olmalı.')
    check(unique(p.criteria)&&unique(p.awards),400,'Ölçüt ve ödül adları kendi içinde benzersiz olmalı.')
    check(p.tie<p.criteria.length && p.awards.every(a=>a.by==='total'||a.by==='votes'||Number(a.by)<p.criteria.length),
      400,'Eşitlik ve ödül ölçütlerini kontrol et.')
    tx(()=>{
      const previous=juryPolicy(id)
      ensureOpen(req,previous)
      check(p.resultsAt>Date.now(),400,'Sonuçların açıklanacağı tarih gelecekte olmalı.')
      check(p.resultsAt>JSON.parse(event(req).config).jamEnd,400,'Sonuçlar oyun tesliminden sonra açıklanabilir.')
      check(!isLocked(id)||JSON.stringify(p.criteria)===JSON.stringify(previous.criteria),409,'Puanlama başladığı için ölçütler kilitlendi.')
      run(`INSERT INTO game_policies(event_id,config) VALUES(?,?) ON CONFLICT(event_id) DO UPDATE SET config=excluded.config`,
        id,JSON.stringify(p))
      audit(req,'jury.settings')
    })
    res.json({ok:true})
  })
  router.post('/jury/assign',(req,res)=>{
    requireRole(req,'organizator')
    const id=req.eventId, input=z.strictObject({id:z.int().positive(),assign:z.boolean()}).parse(req.body)
    tx(()=>{
      ensureOpen(req,juryPolicy(id))
      if (input.assign) {
        check(eligible(id).some(u=>u.id===input.id),400,'Bu kişi jüri üyeliğine uygun değil.')
        run("INSERT INTO roles(event_id,user_id,role) VALUES(?,?,'juri')",id,input.id)
      } else {
        check(canRemoveJudge(id,input.id),
          409,'Puan gönderen jüri üyesinin görevi kaldırılamaz.')
        check(run("DELETE FROM roles WHERE event_id=? AND user_id=? AND role='juri'",id,input.id).changes===1,
          404,'Jüri ataması bulunamadı.')
      }
      audit(req,input.assign?'jury.assign':'jury.remove',String(input.id))
    })
    res.json({ok:true})
  })
}

export function seed() {
  const id='2026', p=juryPolicy(id)
  run('INSERT INTO game_policies(event_id,config) VALUES(?,?)',id,JSON.stringify(p))
  const games=publicGames(id)
  for(const game of games) {
    const points=game.slug==='kiyi'? [10,8,10,9] : game.slug==='fener'? [8,10,8,8] : [8,7,9,8]
    for(const userId of [7,13]) {
      const ratings=points.map((n,i)=>n-Number(i===0&&userId===13))
      run(`INSERT INTO game_reviews VALUES(?,?,?,?,?,?,1,?)`,id,game.id,userId,JSON.stringify(ratings),
        'Tema ve kontroller birbirini destekliyor.',score(p.criteria,ratings,true),p.resultsAt-600000)
    }
    const voters=game.slug==='kiyi'?[1,2]:game.slug==='fener'?[3,4,5]:[6]
    for(const userId of voters) run('INSERT INTO game_votes VALUES(?,?,?,?)',id,game.id,userId,p.resultsAt-720000)
  }
}

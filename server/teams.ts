import {randomInt,randomUUID} from 'node:crypto'
import type {Request, Router} from 'express'
import {z} from 'zod'
import {all, audit, check, db, event, notify, one, requireRole, run, settings, tx} from './base.ts'
import {assertFile} from './files.ts'
import {getTeamEquipment} from './ops.ts'
import {juryPolicy} from './games.ts'

const day = 86_400_000
const id = z.number().int().positive()
const text = (limit:number) => z.string().trim().min(1).max(limit)
const reason = text(300).min(3)
const quantity = z.number().int().min(0).max(6)
const slots = z.number().int().min(0).max(20)
const prompt = z.strictObject({
  id:z.uuid(), label:text(48), kind:z.enum(['text','sentence','color']), count:id.max(6)
})
const prompts = z.array(prompt).max(6)
const rulesSchema = z.object({
  theme:text(150), teamCount:id.max(100), programmers:slots, designers:slots,
  concepts:quantity, colors:quantity, sentences:quantity, ideaDeadline:id.max(8_640_000_000_000_000),
  prompts:z.array(prompt.partial({id:true})).max(6).optional()
}).strict()
type Rules = Omit<z.infer<typeof rulesSchema>,'prompts'> & {prompts:z.infer<typeof prompts>}
type Team = { id:number, event_id:string, name:string, logo:string, repo:string, bio:string }
type Participant = {id:number, name:string, track:'designer'|'programmer', teamId:number|null, payload:string|null}
const manager = (req:Request) => requireRole(req,'organizator')
const participant = (req:Request) => {
  const user = requireRole(req,'katilimci')
  check(user.roles.includes('katilimci'),403,'Bu işlem yalnızca katılımcılara açık.')
  return user
}

export function jamDates(req:Request) {
  const {jamStart, jamEnd} = settings(req)
  const end = Date.parse(event(req).end+'T16:00:00+03:00')
  return {
    start: Number.isSafeInteger(jamStart) ? Number(jamStart) : end-2*day,
    end: Number.isSafeInteger(jamEnd) ? Number(jamEnd) : end
  }
}

// The secret is kept out of the config sent with every session and event list.
function rules(req:Request):Rules {
  const row = one<Omit<Rules,'prompts'> & {prompts:string}>('SELECT * FROM jam_settings WHERE event_id=?',req.eventId)
  return {
    theme:row?.theme ?? '', teamCount:row?.teamCount ?? 8, programmers:row?.programmers ?? 2,
    designers:row?.designers ?? 1, concepts:row?.concepts ?? 2, colors:row?.colors ?? 2,
    sentences:row?.sentences ?? 1, ideaDeadline:row?.ideaDeadline ?? jamDates(req).start,
    prompts:row ? prompts.parse(JSON.parse(row.prompts)) : []
  }
}

export function copyJamRules(source:string,destination:string) {
  // A new event has its own theme and deadline, even when the team rules are reused.
  run(`INSERT INTO jam_settings(event_id,teamCount,programmers,designers,concepts,colors,sentences,prompts)
    SELECT ?,teamCount,programmers,designers,concepts,colors,sentences,prompts FROM jam_settings WHERE event_id=?`,
    destination,source)
}

export function myTeam(req:Request):Team|undefined {
  if(!req.user?.roles.includes('katilimci')) return
  return one<Team>(`SELECT t.id,t.event_id,t.name,t.logo,t.bio,t.repo FROM teams t
    JOIN team_members m ON m.team_id=t.id AND m.event_id=t.event_id
    WHERE t.event_id=? AND m.user_id=? AND t.active=1`,req.eventId,req.user.id)
}

function currentTeam(req:Request):Team {
  participant(req)
  const team = myTeam(req)
  // Reject a stale editor from a prior assignment instead of writing to the new team.
  check(team && team.id===req.body?.teamId,403,'Bu takımda işlem yapma yetkin yok.')
  return team
}

const answerTypes = {text:text(40), sentence:text(200), color:z.string().regex(/^#[0-9a-f]{6}$/i)}
function cardSchema(r:Rules) {
  const fields = Object.fromEntries(r.prompts.map(p=>[p.id,z.array(answerTypes[p.kind]).length(p.count)]))
  return z.strictObject({
    concepts:z.array(answerTypes.text).length(r.concepts),
    colors:z.array(answerTypes.color).length(r.colors),
    sentences:z.array(answerTypes.sentence).length(r.sentences),
    answers:r.prompts.length ? z.strictObject(fields) : z.never().optional()
  })
}

// Project only still-requested answers. A changed form must not silently
// attribute a previous answer to a new question, or discard the owner's draft.
function savedCard(payload:string|null,r:Rules,schema:ReturnType<typeof cardSchema>) {
  if(!payload) return {card:null}
  const saved=JSON.parse(payload)
  const current={
    concepts:saved.concepts.slice(0,r.concepts),
    colors:saved.colors.slice(0,r.colors),
    sentences:saved.sentences.slice(0,r.sentences),
    ...(r.prompts.length && {answers:Object.fromEntries(r.prompts.map(p=>[p.id,saved.answers?.[p.id]?.slice(0,p.count) ?? []]))})
  }
  const parsed=schema.safeParse(current)
  return parsed.success ? {card:parsed.data} : {card:null,draft:current}
}

function updatePrompts(r:z.infer<typeof rulesSchema>,previous:Rules) {
  if(!r.prompts) return previous.prompts
  const ids=new Set<string>()
  const labels=new Set(['kavram','renk','cümle'])
  return r.prompts.map(field=>{
    const label=field.label.normalize('NFC').replace(/\s+/gu,' ')
    const key=label.toLocaleLowerCase('tr-TR')
    check(!labels.has(key),400,'Fikir kartındaki her alanın adı farklı olmalı.')
    labels.add(key)
    const old=previous.prompts.find(p=>p.id===field.id)
    if(field.id) {
      check(old && !ids.has(field.id),409,'Fikir alanları değişti. Sayfayı yenile.')
      ids.add(field.id)
    }
    return {...field,label,id:old && old.kind===field.kind && old.label===label ? old.id : randomUUID()}
  })
}

function roster(eventId:string) {
  return all<Participant>(`SELECT u.id,u.name,a.track,tm.team_id AS teamId,c.payload
    FROM roles r JOIN users u ON u.id=r.user_id AND u.active=1
    JOIN applications a ON a.event_id=r.event_id AND a.user_id=u.id AND a.status='accepted'
    LEFT JOIN team_members tm ON tm.user_id=u.id AND tm.event_id=r.event_id
    LEFT JOIN idea_cards c ON c.user_id=u.id AND c.event_id=r.event_id
    WHERE r.event_id=? AND r.role='katilimci' ORDER BY u.name`,eventId)
}

function record(req:Request, action:string, note:string) {
  const rows = all(`SELECT t.id,t.name,u.name AS person FROM teams t LEFT JOIN team_members m ON m.team_id=t.id
    LEFT JOIN users u ON u.id=m.user_id WHERE t.event_id=? AND t.active=1 ORDER BY t.id,u.name`,req.eventId)
  const snapshot = new Map<number,{name:string,members:string[]}>()
  for (const row of rows) {
    if(!snapshot.has(row.id)) snapshot.set(row.id,{name:row.name,members:[]})
    if(row.person) snapshot.get(row.id)!.members.push(row.person)
  }
  run('INSERT INTO team_history(event_id,actor_id,reason,roster,created_at) VALUES (?,?,?,?,?)',
    req.eventId,req.user!.id,note,JSON.stringify([...snapshot.values()]),Date.now())
  audit(req,action)
}

function shuffled(list:number[]) {
  for(let i=list.length-1;i>0;i--) {
    const j=randomInt(i+1)
    const tmp=list[i]!
    list[i]=list[j]!
    list[j]=tmp
  }
  return list
}

function allocation(req:Request) {
  const r=rules(req)
  const people=roster(req.eventId)
  check(!one('SELECT 1 FROM submissions WHERE event_id=? LIMIT 1',req.eventId),
    409,'Teslimden sonra takımlar topluca yenilenemez. Üyeleri tek tek düzenle.')
  const designers=people.filter(p=>p.track==='designer').map(p=>p.id)
  const programmers=people.filter(p=>p.track==='programmer').map(p=>p.id)
  check(designers.length>=r.teamCount*r.designers,409,'Tasarımcı sayısı yetersiz. Takım ayarlarını kontrol et.')
  check(programmers.length>=r.teamCount*r.programmers,409,'Programcı sayısı yetersiz. Takım ayarlarını kontrol et.')
  check(people.length===r.teamCount*(r.designers+r.programmers),409,
    'Bazı katılımcılar açıkta kalacak. Takım sayısını ve dağılımını kontrol et.')
  return {r,people,designers,programmers}
}

function addMember(eventId:string,teamId:number,person:Participant) {
  run('INSERT INTO team_members(event_id,team_id,user_id,track) VALUES (?,?,?,?)',eventId,teamId,person.id,person.track)
}

function checkReviewed(eventId:string,teamId:number,userId:number) {
  check(!one(`SELECT 1 FROM submissions s JOIN game_reviews g ON g.submission_id=s.id AND g.event_id=s.event_id
    WHERE s.event_id=? AND s.team_id=? AND g.judge_id=? AND g.final=1`,eventId,teamId,userId),
    409,'Jüri üyesi, puanını onayladığı oyunun takımına katılamaz.')
}

function historyPage(eventId:string,before=Number.MAX_SAFE_INTEGER) {
  const rows=all(`SELECT h.id,u.name AS actor,h.reason,h.created_at,h.roster FROM team_history h
    JOIN users u ON u.id=h.actor_id WHERE h.event_id=? AND h.id<? ORDER BY h.id DESC LIMIT 51`,eventId,before)
  return {
    history:rows.slice(0,50).map(h=>({...h,roster:JSON.parse(h.roster)})),
    historyBefore:rows.length>50 ? rows[49].id : null
  }
}

function adminRoutes(router:Router) {
  router.get('/teams/history',(req,res)=>{
    manager(req)
    res.json(historyPage(req.eventId,z.coerce.number().int().positive().parse(req.query.before)))
  })
  router.get('/teams/admin',(req,res)=>{
    manager(req)
    const config=rules(req), schema=cardSchema(config)
    const participants=roster(req.eventId).map(({payload,...person})=>({
      ...person,complete:!!savedCard(payload,config,schema).card
    }))
    const teams=all(`SELECT t.id,t.name,
      (SELECT COUNT(*) FROM tasks WHERE team_id=t.id) AS tasks,
      (SELECT COUNT(*) FROM tasks WHERE team_id=t.id AND done=1) AS done,
      (SELECT COUNT(*) FROM devlog WHERE team_id=t.id) AS notes,
      (SELECT COUNT(*) FROM submissions WHERE team_id=t.id) AS submissions,
      (SELECT version FROM submissions WHERE team_id=t.id AND final=1) AS finalVersion,
      (SELECT COUNT(*) FROM team_support WHERE team_id=t.id AND reply IS NULL) AS open
      FROM teams t WHERE t.event_id=? AND t.active=1 ORDER BY t.id`,req.eventId)
    const historyCount=one('SELECT COUNT(*) AS n FROM team_history WHERE event_id=?',req.eventId)!.n
    const extensions=all(`SELECT u.name AS actor,x.previous,x.deadline,x.reason,x.created_at
      FROM jam_extensions x JOIN users u ON u.id=x.actor_id WHERE x.event_id=? ORDER BY x.id DESC`,req.eventId)
    res.json({...jamDates(req),now:Date.now(),settings:config,participants,teams,...historyPage(req.eventId),historyCount,extensions})
  })
  router.post('/teams/settings',(req,res)=>{
    manager(req)
    const r=rulesSchema.parse(req.body)
    check(r.programmers+r.designers>0 && r.programmers+r.designers<=20,400,'Takımlar 1 ile 20 kişiden oluşmalı.')
    tx(()=>{
      const previous=rules(req)
      const fields=updatePrompts(r,previous)
      check(r.concepts+r.colors+r.sentences+fields.length>0,400,'En az bir fikir alanı seç.')
      const changed=r.concepts!==previous.concepts || r.colors!==previous.colors ||
        r.sentences!==previous.sentences || JSON.stringify(fields)!==JSON.stringify(previous.prompts)
      if(changed && r.ideaDeadline<=Date.now()) {
        check(!one('SELECT 1 FROM idea_cards WHERE event_id=? LIMIT 1',req.eventId),
          409,'Kayıtlı kartlar var. Alanları değiştirmek için önce düzenleme süresini uzat.')
      }
      run(`INSERT INTO jam_settings(event_id,theme,teamCount,programmers,designers,concepts,colors,sentences,ideaDeadline,prompts)
        VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(event_id) DO UPDATE SET theme=excluded.theme,teamCount=excluded.teamCount,
        programmers=excluded.programmers,designers=excluded.designers,concepts=excluded.concepts,
        colors=excluded.colors,sentences=excluded.sentences,ideaDeadline=excluded.ideaDeadline,prompts=excluded.prompts`,
        req.eventId,r.theme,r.teamCount,r.programmers,r.designers,r.concepts,r.colors,r.sentences,r.ideaDeadline,JSON.stringify(fields))
      audit(req,'jam.settings')
    })
    res.json({ok:true})
  })
  router.post('/teams/extend',(req,res)=>{
    manager(req)
    const change=z.object({end:id,reason}).parse(req.body)
    tx(()=>{
      const previous=jamDates(req).end
      check(change.end>previous && change.end<=previous+30*day,400,'Süreyi en fazla 30 gün uzatabilirsin.')
      const resultsAt=juryPolicy(req.eventId).resultsAt
      check(Date.now()<resultsAt && change.end<resultsAt,409,'Teslimler sonuçlar açıklanmadan önce kapanmalı.')
      check(change.end<=Date.parse(event(req).end+'T23:59:59.999+03:00'),409,'Önce etkinlik bitiş tarihini uzat.')
      check(change.end>Date.now(),400,'Yeni teslim tarihi gelecekte olmalı.')
      run("UPDATE events SET config=json_set(config,'$.jamEnd',?) WHERE id=?",change.end,req.eventId)
      run('INSERT INTO jam_extensions(event_id,actor_id,previous,deadline,reason,created_at) VALUES (?,?,?,?,?,?)',
        req.eventId,req.user!.id,previous,change.end,change.reason,Date.now())
      audit(req,'jam.extend',String(change.end))
      const date=new Date(change.end).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})
      for(const row of all("SELECT user_id FROM roles WHERE event_id=? AND role='katilimci'",req.eventId))
        notify(req.eventId,row.user_id,'Game Jam süresi uzatıldı','Yeni teslim tarihi '+date+' (Türkiye saati).')
    })
    res.json({ok:true})
  })
  router.post('/teams/preview',(req,res)=>{
    manager(req)
    const {r,designers,programmers}=allocation(req)
    shuffled(designers);shuffled(programmers)
    const groups=Array.from({length:r.teamCount},(_,index)=>[
      ...programmers.slice(index*r.programmers,(index+1)*r.programmers),
      ...designers.slice(index*r.designers,(index+1)*r.designers)
    ])
    res.json({groups})
  })
  router.post('/teams/generate',(req,res)=>{
    manager(req)
    const {groups,reason:note}=z.object({groups:z.array(z.array(id).max(20)).max(100),reason}).parse(req.body)
    tx(()=>{
      // Recheck the entire proposal inside the write lock; the roster may have changed since preview.
      const {r,people}=allocation(req)
      const pending=new Map(people.map(person=>[person.id,person]))
      check(groups.length===r.teamCount,400,'Takım sayısı ayarlarla uyuşmuyor.')
      const verified=groups.map(group=>{
        const roster=group.map(member=>{
          const person=pending.get(member)
          check(person,400,'Aynı kişi iki kez atanamaz. Katılımcı listesini kontrol et.')
          pending.delete(member)
          return person
        })
        check(roster.length===r.programmers+r.designers && roster.filter(x=>x.track==='designer').length===r.designers,
          400,'Takım dağılımı ayarlarla uyuşmuyor.')
        return roster
      })
      check(!pending.size,400,'Atanmamış katılımcı var.')
      run('DELETE FROM team_members WHERE event_id=?',req.eventId)
      run('UPDATE teams SET active=0 WHERE event_id=?',req.eventId)
      verified.forEach((group,i)=>{
        const teamId=run('INSERT INTO teams(event_id,name) VALUES (?,?)',req.eventId,'Takım '+(i+1)).lastInsertRowid
        for(const person of group) addMember(req.eventId,teamId,person)
      })
      record(req,'teams.generate',note)
    })
    res.json({ok:true})
  })
  router.post('/teams/move',(req,res)=>{
    manager(req)
    const {userId,teamId,swapId,reason:note}=z.object({userId:id,teamId:id.nullable(),swapId:id.optional(),reason}).parse(req.body)
    tx(()=>{
      const people=roster(req.eventId)
      const member=people.find(p=>p.id===userId)
      check(member && member.teamId!==teamId,400,'Katılımcı veya hedef takım geçersiz.')
      if(teamId) {
        check(one('SELECT 1 FROM teams WHERE id=? AND event_id=? AND active=1',teamId,req.eventId),
          404,'Takım bulunamadı.')
        checkReviewed(req.eventId,teamId,member.id)
      }
      if(swapId) {
        const other=people.find(p=>p.id===swapId)
        check(other && other.teamId===teamId && other.track===member.track && teamId && member.teamId,
          400,'Farklı takımlardaki aynı alan üyelerini seç.')
        checkReviewed(req.eventId,member.teamId,other.id)
        run('DELETE FROM team_members WHERE event_id=? AND user_id=?',req.eventId,other.id)
        addMember(req.eventId,member.teamId,other)
      } else if(teamId) {
        const r=rules(req)
        const limit=member.track==='designer'?r.designers:r.programmers
        const occupied=one('SELECT COUNT(*) AS n FROM team_members WHERE event_id=? AND team_id=? AND track=?',
          req.eventId,teamId,member.track)!.n
        check(occupied<limit,409,'Takımda bu alan için boş yer yok.')
      }
      run('DELETE FROM team_members WHERE event_id=? AND user_id=?',req.eventId,member.id)
      if(teamId) addMember(req.eventId,teamId,member)
      record(req,'teams.move',note)
    })
    res.json({ok:true})
  })
}

function supportList(eventId:string,teamId?:number) {
  return all(`SELECT s.id,s.title,s.text,s.reply,s.created_at,s.replied_at,t.name AS team,
      u.name AS author,staff.name AS responder FROM team_support s
    JOIN teams t ON t.id=s.team_id AND t.active=1 JOIN users u ON u.id=s.author
    LEFT JOIN users staff ON staff.id=s.responder
    WHERE t.event_id=? AND (? IS NULL OR t.id=?) ORDER BY s.reply IS NOT NULL,s.id DESC`,
    eventId,teamId??null,teamId??null)
}

function workRoutes(router:Router) {
  router.get('/jam',(req,res)=>{
    const {start,end}=jamDates(req), now=Date.now(), r=rules(req)
    const team=myTeam(req)
    const schema=cardSchema(r)
    const people=!req.user?.roles.includes('katilimci') ? [] :
      all(`SELECT u.id,u.name,u.avatar,c.payload FROM users u
        LEFT JOIN idea_cards c ON c.user_id=u.id AND c.event_id=?
        WHERE u.id=? OR u.id IN (SELECT user_id FROM team_members WHERE event_id=? AND team_id=?)
        ORDER BY u.id<>?,u.name`,req.eventId,req.user.id,req.eventId,team?.id??null,req.user.id)
      .map(({payload,...user})=>{
        const {card,draft}=savedCard(payload,r,schema)
        return {...user,card,...(user.id===req.user!.id && draft ? {draft} : {})}
      })
    res.json({
      start,end,now,theme:now>=start && r.theme?r.theme:null,team:team?.name??null,people,
      concepts:r.concepts, colors:r.colors, sentences:r.sentences, prompts:r.prompts, ideaDeadline:r.ideaDeadline,
      programmers:r.programmers, designers:r.designers
    })
  })
  router.post('/jam/card',(req,res)=>{
    const user=participant(req)
    tx(()=>{
      const r=rules(req)
      check(Date.now()<r.ideaDeadline,409,'Fikir kartı düzenleme süresi doldu.')
      const payload=cardSchema(r).parse(req.body)
      run(`INSERT INTO idea_cards(event_id,user_id,payload) VALUES(?,?,?)
        ON CONFLICT(event_id,user_id) DO UPDATE SET payload=excluded.payload`,
        req.eventId,user.id,JSON.stringify(payload))
      audit(req,'jam.idea')
    })
    res.json({ok:true})
  })

  router.get('/teams',(req,res)=>{
    participant(req)
    const team=myTeam(req)
    if(!team) {res.json({team:null});return}
    const members=all(`SELECT u.id,u.name,u.avatar,m.track FROM team_members m JOIN users u ON m.user_id=u.id
      WHERE m.event_id=? AND m.team_id=? ORDER BY u.id<>?,u.name`,req.eventId,team.id,req.user!.id)
    const tasks=all('SELECT id,title,member,done FROM tasks WHERE team_id=? ORDER BY done,id DESC',team.id)
    const log=all(`SELECT l.id,l.text,l.created_at,u.name,u.avatar FROM devlog l JOIN users u ON l.author=u.id
      WHERE l.team_id=? ORDER BY l.id DESC`,team.id)
    const submission=one('SELECT title,version,final FROM submissions WHERE event_id=? AND team_id=? ORDER BY final DESC,version DESC LIMIT 1',
      req.eventId,team.id)
    res.json({team,members,tasks,log,requests:supportList(req.eventId,team.id),
      equipment:getTeamEquipment(req.eventId,team.id),submission:submission??null,...jamDates(req)})
  })
  router.post('/teams/profile',(req,res)=>{
    tx(()=>{
      const team=currentTeam(req)
      const {name,repo,bio,logo}=z.object({
        name:text(50),bio:z.string().trim().max(500),logo:z.union([z.literal(''),z.uuid()]),
        repo:z.string().trim().max(180).regex(/^(?:https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}\/?|)$/,
          'Geçerli bir GitHub deposu bağlantısı gir.')
      }).parse(req.body)
      check(!one('SELECT 1 FROM teams WHERE event_id=? AND active=1 AND name=? AND id<>?',req.eventId,name,team.id),
        409,'Etkinlikte bu adda bir takım var.')
      if(logo && logo!==team.logo) assertFile(req,logo,'image')
      run('UPDATE teams SET name=?,repo=?,bio=?,logo=? WHERE id=? AND event_id=?',
        name,repo,bio,logo,team.id,req.eventId)
      audit(req,'teams.profile',String(team.id))
    })
    res.json({ok:true})
  })
  router.post('/teams/task',(req,res)=>{
    tx(()=>{
      const team=currentTeam(req)
      const task=z.object({id:id.optional(),member:id.nullable(),title:text(120),done:z.boolean()}).parse(req.body)
      if(task.member) check(one('SELECT 1 FROM team_members WHERE team_id=? AND user_id=? AND event_id=?',
        team.id,task.member,req.eventId),400,'Görev yalnızca kendi takımına atanabilir.')
      if(task.id) {
        const updated=run('UPDATE tasks SET title=?,member=?,done=? WHERE team_id=? AND id=?',
          task.title,task.member,Number(task.done),team.id,task.id)
        check(updated.changes,404,'Görev bulunamadı.')
      } else {
        run('INSERT INTO tasks(team_id,member,title,done) VALUES (?,?,?,?)',team.id,task.member,task.title,Number(task.done))
      }
    })
    res.json({ok:true})
  })
  router.post('/teams/log',(req,res)=>{
    const team=currentTeam(req)
    run('INSERT INTO devlog(team_id,author,text,created_at) VALUES (?,?,?,?)',
      team.id,req.user!.id,text(1000).parse(req.body.text),Date.now())
    res.json({ok:true})
  })
  router.post('/teams/support',(req,res)=>{
    tx(()=>{
      const team=currentTeam(req)
      const data=z.object({title:text(100),text:text(1000)}).parse(req.body)
      run('INSERT INTO team_support(team_id,author,title,text,created_at) VALUES (?,?,?,?,?)',
        team.id,req.user!.id,data.title,data.text,Date.now())
      for(const row of all("SELECT DISTINCT user_id FROM roles WHERE event_id=? AND role IN ('egitmen','yardimci')",req.eventId))
        notify(req.eventId,row.user_id,'Yeni destek talebi',team.name+' takımının sorusunu takım desteği sayfasında yanıtlayabilirsin.')
    })
    res.json({ok:true})
  })
  router.get('/teams/support',(req,res)=>{
    requireRole(req,'egitmen','yardimci')
    res.json({requests:supportList(req.eventId)})
  })
  router.post('/teams/reply',(req,res)=>{
    const user=requireRole(req,'egitmen','yardimci')
    const data=z.object({id,text:text(1500)}).parse(req.body)
    tx(()=>{
      const support=one(`SELECT s.team_id FROM team_support s JOIN teams t ON t.id=s.team_id
        WHERE s.id=? AND t.event_id=? AND t.active=1`,data.id,req.eventId)
      check(support,404,'Destek talebi bulunamadı.')
      const result=run('UPDATE team_support SET reply=?,responder=?,replied_at=? WHERE id=? AND reply IS NULL',
        data.text,user.id,Date.now(),data.id)
      check(result.changes,409,'Başka bir eğitmen bu soruyu yanıtladı.')
      for(const row of all('SELECT user_id FROM team_members WHERE team_id=? AND event_id=?',support.team_id,req.eventId))
        notify(req.eventId,row.user_id,'Destek talebiniz yanıtlandı','Yanıtı görmek için takımının Destek sekmesini aç.')
    })
    res.json({ok:true})
  })
}

export function install(router:Router) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS jam_extensions(
      id INTEGER PRIMARY KEY,event_id TEXT NOT NULL REFERENCES events(id),actor_id INTEGER NOT NULL REFERENCES users(id),
      previous INTEGER NOT NULL,deadline INTEGER NOT NULL,reason TEXT NOT NULL,created_at INTEGER NOT NULL,CHECK(previous<deadline));
    CREATE TABLE IF NOT EXISTS idea_cards(
      event_id TEXT NOT NULL REFERENCES events(id),user_id INTEGER NOT NULL REFERENCES users(id),
      payload TEXT NOT NULL CHECK(json_valid(payload)),PRIMARY KEY(event_id,user_id));
    CREATE TABLE IF NOT EXISTS teams(
      id INTEGER PRIMARY KEY,event_id TEXT NOT NULL REFERENCES events(id),name TEXT NOT NULL COLLATE NOCASE,
      bio TEXT NOT NULL DEFAULT '',logo TEXT NOT NULL DEFAULT '',repo TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),UNIQUE(event_id,id));
    CREATE UNIQUE INDEX IF NOT EXISTS active_team_name ON teams(event_id,name) WHERE active=1;
    CREATE TABLE IF NOT EXISTS team_members(
      event_id TEXT NOT NULL,team_id INTEGER NOT NULL,user_id INTEGER NOT NULL REFERENCES users(id),
      track TEXT NOT NULL CHECK(track IN ('designer','programmer')),PRIMARY KEY(event_id,user_id),
      FOREIGN KEY(event_id,team_id) REFERENCES teams(event_id,id));
    CREATE INDEX IF NOT EXISTS members_by_team ON team_members(team_id,track);
    CREATE TABLE IF NOT EXISTS team_history(
      id INTEGER PRIMARY KEY,event_id TEXT NOT NULL REFERENCES events(id),actor_id INTEGER NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL,roster TEXT NOT NULL CHECK(json_valid(roster)),created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS history_by_team_event ON team_history(event_id,id);
    CREATE TABLE IF NOT EXISTS tasks(
      id INTEGER PRIMARY KEY,team_id INTEGER NOT NULL REFERENCES teams(id),member INTEGER REFERENCES users(id),
      title TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0 CHECK(done IN(0,1)));
    CREATE INDEX IF NOT EXISTS tasks_by_team ON tasks(team_id,done);
    CREATE TABLE IF NOT EXISTS devlog(
      id INTEGER PRIMARY KEY,team_id INTEGER NOT NULL REFERENCES teams(id),author INTEGER NOT NULL REFERENCES users(id),
      text TEXT NOT NULL,created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS devlog_by_team ON devlog(team_id,id);
    CREATE TABLE IF NOT EXISTS team_support(
      id INTEGER PRIMARY KEY,team_id INTEGER NOT NULL REFERENCES teams(id),author INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,text TEXT NOT NULL,created_at INTEGER NOT NULL,responder INTEGER REFERENCES users(id),
      reply TEXT,replied_at INTEGER);
    CREATE INDEX IF NOT EXISTS team_support_by_team ON team_support(team_id,id);
    CREATE TRIGGER IF NOT EXISTS unassign_departed_tasks AFTER DELETE ON team_members
      BEGIN UPDATE tasks SET member=NULL WHERE team_id=OLD.team_id AND member=OLD.user_id; END;
    CREATE TRIGGER IF NOT EXISTS revoke_membership AFTER DELETE ON roles WHEN OLD.role='katilimci'
      BEGIN DELETE FROM team_members WHERE event_id=OLD.event_id AND user_id=OLD.user_id; END;
  `)
  workRoutes(router)
  adminRoutes(router)
}

export function seed() {
  const ideas=[
    ['Köprü','Yankı','#176C84','#E67B4D','Yalnızca karşı kıyıdan bakınca görünen bir yol var.'],
    ['Akıntı','Pusula','#195078','#F2C552','Rüzgâr her estiğinde yönler yer değiştiriyor.'],
    ['Fener','Gölge','#754765','#F1A665','Gölgen, senin gidemediğin kıyılara ulaşabilir.'],
    ['Zeytin','Saat','#5C7748','#A54635','Her dalın ucunda başka bir mevsim saklı.'],
    ['Perde','Sis','#CC8866','#165555','Dünya bir sahneye sığsa ne olurdu?'],
    ['Tuz','İz','#FFCC55','#425399','Bastığım yerde deniz kabukları uzanıyor.']
  ]
  let teamId=0
  for(const [eventId,theme] of [['2027','Görünmeyen Bağ'],['kis','İki Yaka'],['2026','Yönünü Bul']] as const) {
    const groups=[[1,2,3],[4,11,12]]
    if(eventId==='2026') groups.push([15,16,17])
    run(`INSERT INTO jam_settings(event_id,theme,teamCount,programmers,designers,concepts,colors,sentences)
      VALUES (?,?,?,2,1,2,2,1)`,eventId,theme,groups.length)
    const {jamStart}=JSON.parse(one('SELECT config FROM events WHERE id=?',eventId)!.config)
    groups.forEach((group,index)=>{
      teamId++
      run('INSERT INTO teams(id,event_id,name) VALUES (?,?,?)',teamId,eventId,['Poyraz','Mavi Saat','İmbat'][index])
      group.forEach((userId,i)=>{
        run('INSERT INTO team_members(event_id,team_id,user_id,track) VALUES (?,?,?,?)',
          eventId,teamId,userId,i===2?'designer':'programmer')
        if(eventId==='2027' && userId===12) return
        const [a,b,c,d,sentence]=ideas[(index*3+i)%ideas.length]!
        run('INSERT INTO idea_cards(event_id,user_id,payload) VALUES (?,?,?)',eventId,userId,
          JSON.stringify({concepts:[a,b],colors:[c,d],sentences:[sentence]}))
      })
      if(eventId==='2027') return
      run('INSERT INTO tasks(team_id,member,title,done) VALUES(?,?,?,1),(?,?,?,0)',
        teamId,group[0],'Karakter hareketini test et',teamId,group[2],'İskele için gece paletini hazırla')
      run('INSERT INTO devlog(team_id,author,text,created_at) VALUES (?,?,?,?)',teamId,group[2],
        'İlk renk denemeleri hazır. Ay ışığını öne çıkarmak için koyu bir deniz seçtik.',jamStart+1_800_000)
    })
  }
}

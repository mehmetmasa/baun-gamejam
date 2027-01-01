import {once} from 'node:events'
import {randomBytes,createHash,randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'

// Fixed local target only. Build independent logins before timing the business requests.
assert.equal(process.env.NODE_ENV,'test')
const {app}=await import('../server/app.ts')
const {db,one,run,tx,dbPath}=await import('../server/base.ts')
assert.equal(dbPath,':memory:')
const size=48
const sample=readFileSync(new URL('../server/fixtures/sentetik-transkript.pdf',import.meta.url))
const members=tx(()=>{
  run("UPDATE events SET deadline='2099-04-25',start='2099-05-10',end='2099-05-16' WHERE id='2027'")
  return Array.from({length:size},(_,i)=>{
    const id=101+i, key=randomBytes(32).toString('base64url'), transcript=randomUUID()
    const name='Deneme Öğrencisi '+id
    run("INSERT INTO users(id,name,email,verified,created_at) VALUES (?,?,?,1,?)",id,name,id+'@example.test',Date.now())
    run("INSERT INTO auth_sessions(hash,user_id,expires_at) VALUES (?,?,?)",createHash('sha256').update(key).digest('hex'),id,Date.now()+3600_000)
    run("INSERT INTO roles VALUES ('2027',?,'aday'),('kis',?,'katilimci')",id,id)
    run("INSERT INTO files VALUES (?,'2027',?,'transcript','application/pdf',?,?,?)",transcript,id,sample.byteLength,sample,Date.now())
    run("INSERT INTO teams(id,event_id,name) VALUES (?,'kis',?)",id,'Takım '+id)
    run("INSERT INTO team_members VALUES ('kis',?,?,'programmer')",id,id)
    const application={name,transcript,student_no:String(8500000+id),phone:'05000000000',year:2,gpa:3.1,
      track:'programmer',faculty:'Mühendislik Fakültesi',department:'Bilgisayar Mühendisliği'}
    const submission={baseVersion:0,title:'Ada '+id,genre:'Bulmaca',engine:'Canvas',technologies:'JavaScript',
      description:'Deneme oyunu',controls:'Ok tuşları',cover:'kiyi',source:'https://example.test/source',
      url:'https://example.test/game',members:[{id,duty:'Programlama'}]}
    return {cookie:'ada_session='+key,application,submission}
  })
})
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const addr=server.address()
assert(addr && typeof addr!=='string')
const base='http://127.0.0.1:'+addr.port+'/api'
async function load(label:string,path:string,concurrency:number,count:number,operation?:'application'|'submission'){
  const elapsed:number[]=[], codes:Record<number,number>={}
  let next=0
  const started=performance.now()
  await Promise.all(Array.from({length:concurrency},async()=>{
    while(next<count){
      const index=next++
      const account=members[index%size]
      const start=performance.now()
      const result=await fetch(base+path,{
        method:operation?'POST':'GET',
        headers:{'X-Requested-With':'JamAdasi','X-Event':operation==='submission'?'kis':'2027',
          'Content-Type':'application/json',Cookie:account.cookie},
        body:operation?JSON.stringify(account[operation]):undefined
      })
      await result.arrayBuffer()
      elapsed.push(performance.now()-start)
      codes[result.status]=(codes[result.status]||0)+1
    }
  }))
  const duration=performance.now()-started
  elapsed.sort((a,b)=>a-b)
  const ms=(fraction:number)=>Number(elapsed[Math.ceil(count*fraction)-1].toFixed(2))
  console.log(JSON.stringify({label,count,concurrency,codes,p50:ms(.5),p95:ms(.95),max:ms(1),rps:Math.round(1000*count/duration)}))
  if(operation){
    assert.equal(codes[operation==='submission'?201:200],size)
    assert.equal(codes[409],count-size)
  } else assert.equal(codes[200],count)
}
try{
  await load('Isınma','/session',6,18)
  await load('Oturum','/session',24,240)
  await load('Takvim','/learn',24,240)
  await load('Başvuru','/admission/apply',24,size*2,'application')
  await load('Teslim','/submissions',24,size*2,'submission')
  assert.equal(one("SELECT COUNT(*) n FROM applications WHERE event_id='2027' AND user_id>=101")!.n,size)
  assert.equal(one("SELECT COUNT(*) n FROM submissions WHERE event_id='kis' AND team_id>=101")!.n,size)
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0)
} finally {server.close();server.closeAllConnections();db.close()}

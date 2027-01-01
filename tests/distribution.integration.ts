import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {createServer,request,type Server} from 'node:https'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import test from 'node:test'
import {getCACertificates,setDefaultCACertificates} from 'node:tls'
import {promisify} from 'node:util'
import express from 'express'

const run=promisify(execFile)
const host='127.0.0.1'
async function listen(server:Server) {
  server.listen(0,host)
  await once(server,'listening')
  const address=server.address()
  assert(address && typeof address!=='string')
  return 'https://'+host+':'+address.port
}

test('İki HTTPS sunucusunda istemci paketi, canlı kontrol, API yönlendirmesi ve oturum', {timeout:30000}, async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED,'0')
  const dir=mkdtempSync(join(tmpdir(),'ada-distribution-'))
  const trusted=getCACertificates()
  t.after(()=>{
    setDefaultCACertificates(trusted)
    rmSync(dir,{recursive:true,force:true})
  })
  const keyFile=join(dir,'key.pem'),certFile=join(dir,'cert.pem')
  await run('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-subj','/CN=localhost','-addext','subjectAltName=IP:'+host,'-keyout',keyFile,'-out',certFile])
  const identity={key:readFileSync(keyFile),cert:readFileSync(certFile)}
  setDefaultCACertificates([identity.cert])
  const api=createServer(identity),site=createServer(identity)
  t.after(()=>{
    for (const server of [site,api]) {server.closeAllConnections();server.close()}
  })
  const origin=await listen(site),apiOrigin=await listen(api)
  await run(process.execPath,['--import',import.meta.resolve('tsx'),resolve('scripts/evaluation.ts')],{cwd:dir})
  const setup=join(dir,'data/evaluation-setup')
  const hashes=readFileSync(join(setup,'bootstrap.env'),'utf8').split('EVALUATION_HASHES=')[1].trim()
  const candidate=readFileSync(join(setup,'hesaplar.tsv'),'utf8').split('\n').find(row=>row.includes('\tuser18@example.test\t'))
  assert(candidate)
  const [,email,password]=candidate.split('\t')
  Object.assign(process.env,{
    NODE_ENV:'production',JAM_MODE:'evaluation',EVALUATION_HASHES:hashes,EVALUATION_DAYS:'30',
    DATABASE_PATH:join(dir,'evaluation.sqlite'),PUBLIC_URL:origin,JAM_API_ORIGIN:apiOrigin,TRUST_PROXY:'1',
    STUDENT_DOMAINS:'ogr.balikesir.edu.tr',MAIL_SECRET:randomBytes(32).toString('hex'),
    ADMIN_EMAIL:'admin@example.test',ADMIN_PASSWORD:randomBytes(24).toString('base64url')
  })
  const {app}=await import('../server/app.ts')
  const {db}=await import('../server/base.ts')
  t.after(()=>db.close())
  const {bootstrapAdmin}=await import('../server/auth.ts')
  await bootstrapAdmin()
  api.on('request',app)

  // Interpret this project's document headers and external rewrite locally.
  // This exercises the deployable files and two TLS hops without contacting Vercel.
  const configModule='../vercel.mjs',builderModule='../scripts/build-client.mjs'
  const {config}=await import(configModule)
  const {buildClient}=await import(builderModule)
  const dist=join(dir,config.outputDirectory)
  buildClient(dist)
  const frontend=express()
  for(const rule of config.headers) frontend.get(rule.source,(_req,res,next)=>{
    for(const {key,value} of rule.headers) res.set(key,value)
    next()
  })
  // Simulate deployment failures without changing app data or the actual files.
  let fault=''
  frontend.get('/main.js',(_req,res,next)=>{
    if(fault==='bundle')res.sendStatus(404)
    else next()
  })
  frontend.get('/api/events/:id/public',(req,res,next)=>{
    if(fault!=='results')return next()
    res.json({event:{id:req.params.id,state:'archived',phase:'results'},
      games:[{title:'Oyun',team:'Takım',slug:'oyun'}],results:null})
  })
  const [rule]=config.rewrites
  assert.equal(rule.source,'/api/:path*')
  assert.equal(rule.destination,apiOrigin+'/api/:path*')
  frontend.use('/api',(req,res)=>{
    const target=rule.destination.replace(':path*',()=>req.originalUrl.slice('/api/'.length))
    const upstream=request(target,{
      method:req.method,headers:{...req.headers,host:new URL(target).host,'x-forwarded-proto':'https'}
    },response=>{
      res.writeHead(response.statusCode!,response.headers)
      response.pipe(res)
    })
    upstream.on('error',()=>res.sendStatus(502))
    req.pipe(upstream)
  })
  frontend.use(express.static(dist))
  site.on('request',frontend)

  const checkLive=()=>run(process.execPath,['--import','tsx','scripts/check-live.ts',origin],{
    env:{...process.env,NODE_EXTRA_CA_CERTS:certFile},timeout:15000
  })
  assert((await checkLive()).stdout.includes(origin))
  fault='bundle'
  await assert.rejects(checkLive(),/main[.]js yanıt kodu 404/)
  fault='results'
  await assert.rejects(checkLive(),/Arşivde sonuçları açıklanmış ve puanlanmış bir oyun gerekli/)
  fault=''
  const read=(path:string,init?:RequestInit)=>fetch(origin+path,{signal:AbortSignal.timeout(5000),...init})
  assert.equal(await (await read('/main.js')).text(),readFileSync(join(dist,'main.js'),'utf8'))
  assert.equal((await read('/server/base.ts')).status,404)
  assert.equal((await read('/api/auth/demo')).status,404)
  const headers={'Content-Type':'application/json','X-Requested-With':'JamAdasi','Sec-Fetch-Site':'same-origin',Origin:origin}
  const credentials={method:'POST',body:JSON.stringify({email,password})}
  const login=await read('/api/auth/login',{...credentials,headers})
  assert.equal(login.status,200)
  assert.equal((await login.json()).user.email,email)
  const cookie=login.headers.get('set-cookie')
  assert(cookie && cookie.startsWith('__Host-ada=') && !cookie.includes('Domain='))
  for(const flag of ['Secure','HttpOnly','SameSite=Lax','Path=/']) assert(cookie.includes(flag))
  const signedIn={...headers,Cookie:cookie.split(';')[0]}
  const session=async()=> (await read('/api/session?event=kis',{headers:signedIn})).json()
  const current=await session()
  assert.equal(current.event.id,'kis')
  assert.equal(current.user.email,email)
  assert.equal(current.evaluation,true)
  const logout=(extra:Record<string,string>)=>read('/api/auth/logout',{method:'POST',headers:{...signedIn,...extra}})
  assert.equal((await logout({Origin:apiOrigin})).status,403)
  assert.equal((await logout({'X-Requested-With':''})).status,403)
  assert.equal((await logout({'Sec-Fetch-Site':'cross-site'})).status,403)
  assert.equal((await session()).user.email,email)
  assert.equal((await logout({})).status,200)
  assert.equal((await session()).user,null)
})

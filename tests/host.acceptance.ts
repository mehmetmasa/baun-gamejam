import assert from 'node:assert/strict'
import {execFile,spawn,type ChildProcess} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {getCACertificates,setDefaultCACertificates} from 'node:tls'
import {promisify} from 'node:util'
import {paddedPdf,samplePdf} from './pdf.ts'

const run=promisify(execFile)
const host='127.0.0.1'
async function port(){
  const socket=createServer().listen(0,host)
  await once(socket,'listening')
  const address=socket.address()
  assert(address && typeof address!=='string')
  socket.close()
  await once(socket,'close')
  return address.port
}

async function stop(child:ChildProcess){
  if(child.exitCode!==null || child.signalCode!==null || !child.pid)return
  const exit=once(child,'exit')
  child.kill('SIGTERM')
  const timer=setTimeout(()=>child.kill('SIGKILL'),10000).unref()
  try{await exit}finally{clearTimeout(timer)}
}

// Explicit opt-in local test. Never uses the operator's database, Caddy admin
// API, trust store, SMTP service, public listeners or provisioning secrets.
test('Caddy, ClamAV ve kalıcı SQLite ile üretim ortamında dosya teslimi ve yeniden başlatma',
  {timeout:240000},async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED,'0')
  const caddy=process.env.CADDY_PATH||'caddy'
  const scanner=process.env.CLAMSCAN_PATH||'clamscan'
  const {stdout:version}=await run(scanner,['--version'])
  assert.match(version,/ClamAV [^/]+\/\d+\//,'Güncel ClamAV imzaları gerekli.')
  const dir=mkdtempSync(join(tmpdir(),'ada-host-'))
  const trusted=getCACertificates()
  const children:ChildProcess[]=[]
  t.after(async()=>{
    try{for(const child of children.reverse())await stop(child)}
    finally{setDefaultCACertificates(trusted);rmSync(dir,{recursive:true,force:true})}
  })
  const apiPort=await port()
  let webPort=await port()
  while(apiPort===webPort)webPort=await port()
  const origin='https://'+host+':'+webPort
  const key=join(dir,'key.pem'),cert=join(dir,'cert.pem')
  await run('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-subj','/CN=localhost','-addext','subjectAltName=IP:'+host,'-keyout',key,'-out',cert])
  setDefaultCACertificates([readFileSync(cert)])
  const config=join(dir,'Caddyfile')
  // Reuse the production body limit, compression and proxy. Constrain the
  // listener to loopback and supply our own key instead of requesting a cert.
  const source=readFileSync('Caddyfile','utf8')
  assert(source.includes('{$JAM_DOMAIN} {')&&source.includes('reverse_proxy app:4173'))
  writeFileSync(config,'{\n admin off\n auto_https off\n skip_install_trust\n}\n'+source
    .replace('{$JAM_DOMAIN} {',origin+' {\n bind '+host+'\n tls "'+cert+'" "'+key+'"')
    .replace('reverse_proxy app:4173','reverse_proxy '+host+':'+apiPort))
  const env={PATH:process.env.PATH,HOME:dir,XDG_DATA_HOME:dir,XDG_CONFIG_HOME:dir,TMPDIR:dir}
  const start=(cmd:string,args:string[],extra:NodeJS.ProcessEnv={})=>{
    const child=spawn(cmd,args,{env:{...env,...extra},stdio:'ignore'})
    children.push(child)
    return child
  }
  await run(caddy,['validate','--config',config],{env})
  const proxy=start(caddy,['run','--config',config])
  await run(process.execPath,['--import',import.meta.resolve('tsx'),resolve('scripts/evaluation.ts')],{cwd:dir,env})
  const setup=join(dir,'data/evaluation-setup')
  const hashes=readFileSync(join(setup,'bootstrap.env'),'utf8').split('EVALUATION_HASHES=')[1].trim()
  const accounts=readFileSync(join(setup,'hesaplar.tsv'),'utf8').trim().split('\n').map(row=>row.split('\t'))
  const database=join(dir,'assessment.sqlite')
  const secret=randomBytes(32).toString('hex')
  const read=(path:string,init:RequestInit={})=>fetch(origin+path,{signal:AbortSignal.timeout(80000),...init})
  async function boot(provision:boolean){
    const child=start(process.execPath,['--import','tsx','server/index.ts'],{
      HOST:host,PORT:String(apiPort),NODE_ENV:'production',JAM_MODE:'evaluation',DATABASE_PATH:database,
      MAIL_SECRET:secret,STUDENT_DOMAINS:'ogr.balikesir.edu.tr',CLAMSCAN_PATH:scanner,
      TRUST_PROXY:'1',PUBLIC_URL:origin,...(provision?{EVALUATION_HASHES:hashes,
        ADMIN_EMAIL:'admin@example.test',ADMIN_PASSWORD:randomBytes(24).toString('base64url')}:{})
    })
    for(let i=0;i<100;i++){
      assert.equal(proxy.exitCode,null,'Caddy başlatılamadı.')
      assert.equal(child.exitCode,null,'Uygulama başlatılamadı.')
      const result=await read('/api/health',{signal:AbortSignal.timeout(1000)}).catch(()=>null)
      if(result?.ok && (await result.json()).ok)return child
      await result?.body?.cancel()
      await delay(120)
    }
    throw new Error('Yerel HTTPS zaman aşımı')
  }
  const server=await boot(true)
  await run(process.execPath,['--import','tsx','scripts/check-live.ts',origin],{env:{...env,NODE_EXTRA_CA_CERTS:cert}})
  const headers={'X-Requested-With':'JamAdasi',Origin:origin,'X-Event':'2027'}
  async function login(id:number){
    const account=accounts.find(a=>a[1]==='user'+id+'@example.test')
    assert(account)
    const [,email,password]=account
    const response=await read('/api/auth/login',{method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({email,password})})
    assert.equal(response.status,200)
    assert.equal((await response.json()).user.id,id)
    const cookie=response.headers.get('set-cookie')
    assert(cookie && cookie.startsWith('__Host-ada=') && cookie.includes('Secure'))
    return {...headers,Cookie:cookie.split(';')[0]}
  }
  async function upload(id:number,kind:string,data:Buffer,name:string,type:string){
    const form=new FormData()
    form.set('file',new Blob([new Uint8Array(data)],{type}),name)
    const response=await read('/api/files?kind='+kind,{method:'POST',headers:await login(id),body:form})
    const file=await response.json()
    assert.equal(response.status,201,file.message)
    assert.equal(file.size,data.length)
    assert.equal(file.mime,type)
    return '/api/files/'+file.id+'?event=2027'
  }
  const transcript=paddedPdf(await samplePdf(),10*1024**2)
  const pdfPath=await upload(18,'transcript',transcript,'ornek.pdf','application/pdf')
  const clip=readFileSync('tests/fixtures/clip.mp4')
  // A standard MP4 free-space box keeps the sample decodable at the limit.
  const box=Buffer.alloc(40*1024**2-clip.length)
  box.writeUInt32BE(box.length,0)
  box.write('free',4)
  const videoPath=await upload(1,'media',Buffer.concat([clip,box]),'deneme.mp4','video/mp4')
  await stop(server)
  assert.equal(server.exitCode,0)
  assert(existsSync(database) && !existsSync(database+'-wal') && !existsSync(database+'-shm'))
  await boot(false)
  const owner=await login(18)
  assert.equal((await read(pdfPath)).status,404)
  const pdf=await read(pdfPath,{headers:owner})
  assert.equal(pdf.status,200)
  assert(Buffer.from(await pdf.arrayBuffer()).equals(transcript))
  assert.equal((await read(videoPath,{headers:owner})).status,404)
  const video=await read(videoPath,{headers:{...await login(1),Range:'bytes=0-63'}})
  assert.equal(video.status,206)
  assert.equal(video.headers.get('content-range'),'bytes 0-63/'+40*1024**2)
  assert(Buffer.from(await video.arrayBuffer()).equals(clip.subarray(0,64)))
})

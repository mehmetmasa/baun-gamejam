import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {createServer as httpsServer,request} from 'node:https'
import type {Server} from 'node:net'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import test from 'node:test'
import {createServer as smtpServer,getCACertificates,setDefaultCACertificates} from 'node:tls'

const host='127.0.0.1'
async function listen(server:Server) {
  server.listen(0,host)
  await once(server,'listening')
  const address=server.address()
  assert(address && typeof address!=='string')
  return address.port
}

// Only the text part of a single plain-text registration message is needed.
function mailText(message:string) {
  const [header,...body]=message.split('\r\n\r\n')
  const content=body.join('\r\n\r\n')
  if (/content-transfer-encoding:\s*base64/i.test(header)) return Buffer.from(content,'base64').toString()
  if (/content-transfer-encoding:\s*quoted-printable/i.test(header)) {
    const bytes=content.replace(/=\r\n/g,'').replace(/=([0-9a-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
    return Buffer.from(bytes,'latin1').toString()
  }
  return content
}

test('HTTPS kayıt, yerel SMTPS teslimi, tek kullanımlık aktivasyon ve güvenli oturum', {timeout:30000}, async t=>{
  assert.equal(process.env.NODE_ENV,'test')
  assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED,'0')
  const dir=mkdtempSync(join(tmpdir(),'ada-tls-'))
  const trusted=getCACertificates()
  const keyFile=join(dir,'key.pem'),certFile=join(dir,'cert.pem')
  t.after(()=>{
    setDefaultCACertificates(trusted)
    rmSync(dir,{recursive:true,force:true})
  })
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-subj','/CN=localhost','-addext','subjectAltName=IP:'+host,
    '-keyout',keyFile,'-out',certFile],{stdio:'pipe'})
  const identity={key:readFileSync(keyFile),cert:readFileSync(certFile)}
  // Trust only this short-lived certificate, in this isolated test process.
  setDefaultCACertificates([identity.cert])
  const student='deneme@ogr.balikesir.edu.tr'
  const from='kamp@example.test'
  const mail:string[]=[]
  const smtp=smtpServer(identity,socket=>{
    socket.setTimeout(5000,()=>socket.destroy())
    socket.on('error',()=>socket.destroy())
    socket.write('220 localhost ESMTP\r\n')
    let recipient=false, data:string[]|undefined
    const lines=createInterface({input:socket,crlfDelay:Infinity})
    lines.on('line',line=>{
      if (data) {
        if (line!=='.') return void data.push(line.replace(/^\.\./,'.'))
        mail.push(data.join('\r\n'))
        data=undefined
        socket.write('250 Accepted\r\n')
      } else if (/^(EHLO|HELO) /i.test(line)) socket.write('250 localhost\r\n')
      else if (line==='MAIL FROM:<'+from+'>') socket.write('250 OK\r\n')
      else if (line==='RCPT TO:<'+student+'>') {
        recipient=true
        socket.write('250 OK\r\n')
      } else if (recipient && line==='DATA') {
        data=[]
        socket.write('354 End with a dot\r\n')
      } else if (line==='QUIT') socket.end('221 Bye\r\n')
      else socket.end('550 Unexpected request\r\n')
    })
  })
  const web=httpsServer(identity)
  t.after(()=>{web.closeAllConnections();web.close();smtp.close()})
  const origin='https://'+host+':'+await listen(web)
  const smtpPort=await listen(smtp)
  Object.assign(process.env,{
    NODE_ENV:'production',JAM_MODE:'production',TRUST_PROXY:'0',DATABASE_PATH:join(dir,'tls.sqlite'),
    PUBLIC_URL:origin,STUDENT_DOMAINS:'ogr.balikesir.edu.tr',MAIL_SECRET:randomBytes(32).toString('hex'),
    MAIL_FROM:from,SMTP_URL:'smtps://'+host+':'+smtpPort
  })
  const {app}=await import('../server/app.ts')
  const {db}=await import('../server/base.ts')
  const {deliverMail}=await import('../server/alerts-mail.ts')
  t.after(()=>db.close())
  web.on('request',app)

  function api(path:string,body?:object,cookie='') {
    return new Promise<{status:number,body:any,cookie:string}>((resolve,reject)=>{
      const req=request(origin+'/api/'+path,{
        method:body?'POST':'GET',agent:false,timeout:5000,
        headers:{'Content-Type':'application/json','X-Requested-With':'JamAdasi',Origin:origin,Cookie:cookie}
      },res=>{
        let response=''
        res.setEncoding('utf8')
        res.on('data',chunk=>{response+=chunk})
        res.on('error',reject)
        res.on('end',()=>{
          try {
            resolve({status:res.statusCode!,body:JSON.parse(response),cookie:res.headers['set-cookie']?.[0]||''})
          } catch (error) { reject(error) }
        })
      })
      req.on('timeout',()=>req.destroy(new Error('Yerel HTTPS zaman aşımı')))
      req.on('error',reject)
      req.end(body?JSON.stringify(body):undefined)
    })
  }
  const session=await api('session')
  assert.equal(session.status,200)
  assert.equal(session.body.demo,false)
  const registration=await api('auth/register',{name:'Deneme Adayı',email:student})
  assert.equal(registration.status,200)
  assert.deepEqual(registration.body,{ok:true})
  await deliverMail()
  assert.equal(mail.length,1)
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM mail_outbox WHERE private=1 AND status='sent' AND body=''").get()?.n,1)
  const text=mailText(mail[0])
  const url=text.match(/https:\/\/[^\s]+/)?.[0]
  assert(url)
  const link=new URL(url)
  assert.equal(link.origin,origin)
  assert.equal(link.searchParams.get('event'),session.body.event.id)
  const token=link.hash.match(/^#\/giris\/sifre\/([\w-]{43})$/)?.[1]
  assert(token)
  const credentials={token,password:randomBytes(24).toString('base64url')}
  const activate=await api('auth/reset',credentials)
  assert.equal(activate.status,200)
  for(const flag of ['__Host-ada=', 'Secure','HttpOnly','SameSite=Lax','Path=/']) assert(activate.cookie.includes(flag))
  assert(!activate.cookie.includes('Domain='))
  assert.equal((await api('auth/reset',credentials)).status,410)
  const current=await api('session',undefined,activate.cookie.split(';')[0])
  assert.equal(current.body.user.email,student)
  assert.deepEqual(current.body.user.roles,['aday'])
})

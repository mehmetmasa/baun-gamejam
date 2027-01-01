import {publicOrigin} from './environment.ts'
import {app} from './app.ts'
import {db,production,demo} from './base.ts'
import {bootstrapAdmin} from './auth.ts'
import {tick} from './alerts.ts'
import {expireInvitations} from './admission.ts'
import {tickCertificates} from './docs.ts'
import {purgeOrphans} from './files.ts'

const host=process.env.HOST||'127.0.0.1'
const port=Number(process.env.PORT||4173)
const origin=publicOrigin(process.env.PUBLIC_URL)
if(production && ((process.env.MAIL_SECRET?.length||0)<32 || !process.env.STUDENT_DOMAINS?.trim())) {
  throw new Error('STUDENT_DOMAINS ve en az 32 karakterli MAIL_SECRET gerekli.')
}
if(!demo) await bootstrapAdmin()

const server=app.listen(port,host,()=>console.log('Jam Adası · '+(origin||'http://'+host+':'+port)))
function schedule(task:()=>unknown,interval:number) {
  let busy=false
  async function execute() {
    if(busy) return
    busy=true
    try {await task()} catch(err) {console.error('Zamanlanmış görev başarısız',task.name,production?'':err)}
    finally {busy=false}
  }
  setInterval(execute,interval).unref()
  void execute()
}
schedule(expireInvitations,60_000)
schedule(tickCertificates,60_000)
schedule(tick,30_000)
schedule(purgeOrphans,86_400_000)
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{
  server.close(()=>{db.close();process.exit(0)})
})

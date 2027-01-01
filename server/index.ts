import {app} from './app.ts'
import {db,production,demo} from './base.ts'
import {bootstrapAdmin} from './auth.ts'
import {tick} from './alerts.ts'
import {expireInvitations} from './admission.ts'
import {tickCertificates} from './docs.ts'
import {purgeOrphans} from './files.ts'

const host=process.env.HOST||'127.0.0.1'
const port=Number(process.env.PORT||4173)
if(production && (!process.env.PUBLIC_URL?.startsWith('https://') || (process.env.MAIL_SECRET?.length||0)<32)) {
  throw new Error('PUBLIC_URL (HTTPS) ve en az 32 karakterli MAIL_SECRET gerekli.')
}
if(!demo) await bootstrapAdmin()

const server=app.listen(port,host,()=>console.log('Jam Adası · '+(process.env.PUBLIC_URL||'http://'+host+':'+port)))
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

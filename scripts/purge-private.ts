import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {checkDatabaseMode,defaultPath} from '../server/environment.ts'
import { privateRetention } from '../server/retention.ts'

const path=process.env.DATABASE_PATH || defaultPath
if(!existsSync(path)) throw new Error('Veritabanı bulunamadı. DATABASE_PATH değerini kontrol edin.')
const args=process.argv.slice(2)
if(args.length>1 || (args.length===1 && args[0]!=='--apply')) throw new Error('Yalnızca --apply seçeneği desteklenir.')
const apply=args[0]==='--apply'
const days=Number(process.env.PRIVATE_RETENTION_DAYS||365)
const db=new DatabaseSync(path,{readOnly:!apply})
try {
  checkDatabaseMode(db)
  const result=privateRetention(db,days,apply)
  console.log(apply?'Temizleme tamamlandı.':'Ön izleme. Kayıtlar değiştirilmedi.')
  console.table(result)
} finally {db.close()}

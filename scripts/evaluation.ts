import {mkdirSync,writeFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {evaluationRoles} from '../server/evaluation.ts'
import {encode} from '../server/password.ts'

// This is an offline operator tool. It never opens the application database.
const dir='data/evaluation-setup'
const passwords=['Rol\tE-posta\tParola']
const hashes:Record<string,string>={}
for (const [id,label] of evaluationRoles) {
  const password=randomBytes(24).toString('base64url')
  hashes[id]=await encode(password)
  passwords.push(label+'\tuser'+id+'@example.test\t'+password)
}
mkdirSync('data',{recursive:true,mode:0o700})
mkdirSync(dir,{mode:0o700})
const options={mode:0o600,flag:'wx'}
const encoded=Buffer.from(JSON.stringify(hashes)).toString('base64url')
writeFileSync(join(dir,'hesaplar.tsv'),passwords.join('\n')+'\n',options)
writeFileSync(join(dir,'bootstrap.env'),'JAM_MODE=evaluation\nEVALUATION_HASHES='+encoded+'\n',options)
console.log('Özel hesap listesi ve yükleme ayarları '+dir+' içinde hazır. Parolaları yalnız değerlendiriciyle paylaşın.')

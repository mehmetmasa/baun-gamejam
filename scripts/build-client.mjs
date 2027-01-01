import {copyFileSync,existsSync,lstatSync,mkdirSync,readdirSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const entries=['index.html','styles.css','theme.css','core.js','client.js','main.js','brand.js']
export function buildClient(output=join(root,'dist')){
  const allowed=new Set(entries)
  for(const [dir,pattern] of [
    ['assets',/^(?:[\w-]+\.(?:webp|svg|woff2|ttf)|icons\.js|fonts-OFL\.txt|lucide-LICENSE\.txt)$/],
    ['pages',/^[\w-]+\.(?:js|css)$/]
  ]) {
    for(const entry of readdirSync(join(root,dir),{withFileTypes:true}))
      if(entry.isFile() && pattern.test(entry.name)) allowed.add(join(dir,entry.name))
  }
  // An old build cannot accidentally publish a removed module or a local file.
  if(existsSync(output)) {
    if(!lstatSync(output).isDirectory()) throw new Error('Çıktı yolu güvenli bir dizin olmalı.')
    for(const file of readdirSync(output,{recursive:true,encoding:'utf8'})){
      const stat=lstatSync(join(output,file))
      if(stat.isDirectory() && ['assets','pages'].includes(file))continue
      if(!stat.isFile() || !allowed.has(file)) throw new Error('Çıktı dizininde tanımsız dosya var. Boş dizin kullanın.')
    }
  }
  for(const file of allowed){
    const from=join(root,file),to=join(output,file)
    if(!lstatSync(from).isFile())throw new Error('Kaynak dosya bulunamadı: '+file)
    mkdirSync(dirname(to),{recursive:true})
    copyFileSync(from,to)
  }
  return allowed.size
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(buildClient()+' istemci dosyası dist/ içine kopyalandı.')

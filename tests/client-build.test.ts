import {strict as assert} from 'node:assert'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'

test('İstemci paketi yalnızca tarayıcı dosyalarını içerir, API yönlendirmesi ayrı HTTPS adresi ister', async t=>{
  const root=mkdtempSync(join(tmpdir(),'ada-client-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const moduleName='../scripts/build-client.mjs'
  const {buildClient}=await import(moduleName)
  const size=buildClient(root)
  const files=readdirSync(root,{recursive:true,encoding:'utf8'}).filter(f=>!['pages','assets'].includes(f))
  assert.equal(files.length,size)
  assert.equal(buildClient(root),size)
  for(const name of ['main.js','client.js','pages/events.js','pages/event-accent.js','assets/ada.webp','assets/boat.svg','styles.css','index.html'])
    assert.deepEqual(readFileSync(join(root,name)),readFileSync(name))
  assert(!files.some(s=>/^(?:server|tmp|data|docs|tests|scripts|output|\.env|package)|\.sqlite|\.ts$|\.png$/.test(s)))
  writeFileSync(join(root,'.env'),'')
  assert.throws(()=>buildClient(root),/tanımsız/)
  function config(api:string){
    return spawnSync(process.execPath,['--input-type=module','-e',"import {config} from './vercel.mjs';console.log(JSON.stringify(config))"],
      {encoding:'utf8',env:{...process.env,JAM_API_ORIGIN:api,VERCEL_URL:'site.example.test'}})
  }
  for(const invalid of ['','http://api.example.test','https://site.example.test','https://api.example.test/path','https://u:p@api.example.test'])
    assert.notEqual(config(invalid).status,0)
  const settings=JSON.parse(config('https://api.example.test').stdout)
  assert.equal(settings.outputDirectory,'dist')
  assert.deepEqual(settings.rewrites,[{source:'/api/:path*',destination:'https://api.example.test/api/:path*'}])
})

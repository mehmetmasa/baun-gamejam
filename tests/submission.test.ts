import test from 'node:test'
import assert from 'node:assert/strict'
import {one,run} from '../server/base.ts'
import {publicGames} from '../server/submission.ts'
import {as} from './helper.ts'

const body = {
  title:'Martı rotası', genre:'Bulmaca', engine:'Canvas', technologies:'JavaScript',
  description:'Martıları kıyıya ulaştır.', controls:'Yön tuşlarıyla ilerle.', cover:'fener',
  url:'https://example.test/marti', source:'https://example.test/source', baseVersion:0,
  members:[1,2,3].map(id=>({id,duty:id===3?'Tasarım':'Programlama'}))
}
const path = '/api/submissions'

test('Teslim süresi, yetki ve içerik sunucuda doğrulanır',async()=>{
  await (await as(0,'kis')).get(path).expect(401)
  await (await as(7,'kis')).post(path).send(body).expect(403)
  await (await as(1,'2027')).post(path).send(body).expect(409)
  const member = await as(1,'kis')
  await member.get(path+'/manage').expect(403)
  await member.post(path).send({...body,source:'geçersiz'}).expect(422)
  await member.post(path).send({...body,video:'https://demo:password@example.test/clip.mp4'}).expect(422)
  await member.post(path).send({...body,video:'https:example.test/clip.mp4'}).expect(422)
  await member.post(path).send({...body,video:'http://example.test/clip.mp4'}).expect(422)
  await member.post(path).send({...body,url:'javascript:alert(1)'}).expect(422)
  await member.post(path).send({...body,url:''}).expect(422)
  await member.post(path).send({...body,members:body.members.slice(1)}).expect(409)
  await member.post(path).send({...body,published:true}).expect(422)
  const config=one("SELECT config FROM events WHERE id='kis'")!.config
  try {
    run("UPDATE events SET config=json_set(config,'$.jamEnd',?) WHERE id='kis'",Date.now()-1)
    await member.post(path).send(body).expect(409)
  } finally { run("UPDATE events SET config=? WHERE id='kis'",config) }
  assert.equal((await member.get(path).expect(200)).body.versions.length,0)
})

test('Eşzamanlı teslim, sürüm geçmişi, jüri kilidi, HTML5 izolasyonu ve yayın onayı',async()=>{
  const member=await as(1,'kis'), teammate=await as(2,'kis'), other=await as(4,'kis')
  const jury=await as(7,'kis'), staff=await as(8,'kis'), guest=await as(0,'kis')
  const html=Buffer.from('<!doctype html><html lang="tr"><body><canvas></canvas><script>document.title="Martı"</script></body></html>')
  const upload = await member.post('/api/files?kind=game').attach('file',html,'marti.html').expect(201)
  const file=upload.body.id
  await teammate.post(path).send({...body,file}).expect(404)
  assert.equal((await member.get(path).expect(200)).body.versions.length,0)
  const trailer='https://example.test/fragman.mp4'
  const responses=await Promise.all([member,teammate].map(agent=>agent.post(path).send({...body,video:trailer})))
  assert.deepEqual(responses.map(r=>r.status).sort(),[201,409])
  const first=responses.find(r=>r.status===201)!.body
  const second=(await member.post(path).send({...body,file,url:'',baseVersion:1}).expect(201)).body
  const endpoint=path+'/'+second.id
  const versions=(await teammate.get(path).expect(200)).body.versions
  assert.deepEqual(versions.map((row:{version:number})=>row.version),[2,1])
  assert.equal(versions[0].file,file)
  assert.equal(versions[1].file,'')
  assert.equal(versions[1].video,trailer)
  assert.equal(versions[0].video,'')
  await other.post(endpoint+'/final').send({}).expect(403)
  await (await as(8,'2027')).post(endpoint+'/final').send({}).expect(404)
  await staff.post(endpoint+'/publish').send({}).expect(409)
  await jury.get(endpoint+'/play').set('Sec-Fetch-Dest','iframe').expect(404)
  await teammate.post(endpoint+'/final').send({}).expect(200)
  await member.post(path).send({...body,baseVersion:2}).expect(409)
  await staff.post(path+'/'+first.id+'/final').send({}).expect(409)
  await jury.get(endpoint+'/play').set('Sec-Fetch-Dest','iframe').expect(200)
  await guest.get(endpoint+'/play').set('Sec-Fetch-Dest','iframe').expect(404)
  assert(!publicGames('kis').some(g=>g.id===second.id))
  assert(publicGames('kis',true).some(g=>g.id===second.id))
  await member.post(endpoint+'/publish').send({}).expect(403)
  await staff.post(endpoint+'/publish').send({}).expect(200)
  await staff.post(endpoint+'/publish').send({}).expect(409)
  const published=publicGames('kis').find(g=>g.id===second.id)!
  assert.equal(published.slug,'oyun-'+second.id)
  assert.equal(published.demo,false)
  assert.deepEqual(published.members[0],{name:'D. K.',duty:'Programlama'})
  await guest.get(endpoint+'/play').expect(403)
  const frame=await guest.get(endpoint+'/play').set('Sec-Fetch-Dest','iframe').expect(200)
  assert.match(frame.headers['content-type'],/^text\/html/)
  assert.match(frame.headers['content-security-policy'],/sandbox allow-scripts;/)
  assert.doesNotMatch(frame.headers['content-security-policy'],/allow-same-origin|allow-popups|allow-forms|allow-top-navigation/)
  assert.match(frame.headers['content-security-policy'],/default-src 'none'/)
  assert.match(frame.headers['content-security-policy'],/connect-src 'none'/)
  assert.equal(frame.headers['x-frame-options'],'SAMEORIGIN')
  assert.equal(frame.text,html.toString())
  const raw=await guest.get('/api/files/'+file).expect(200)
  assert.doesNotMatch(raw.headers['content-type'],/^text\/html/)
})

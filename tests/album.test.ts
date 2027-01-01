import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { app } from '../server/app.ts'
import { as } from './helper.ts'

type Agent = Awaited<ReturnType<typeof as>>
type Card = { id: string, status: string, reports: { reason: string }[] }
const album = '/api/album'
const card = {
  title: 'İskelede buluştuk',
  story: 'Takımımızın ilk kamp sabahı.',
  category: 'Ada hayatı', day: '2027-05-10', visibility: 'public', art: 'iskele'
}
const includes = (posts: Card[], id: string) => posts.some(p => p.id === id)

async function submit(author: Agent, data = card) {
  const { body } = await author.post(album).send(data).expect(201)
  assert.ok(body.id)
  return body.id as string
}

async function review(manager: Agent, id: string, status = 'approved') {
  await manager.post(`${album}/${id}/review`).send({ status }).expect(200)
}

test('Albümde paylaşım, etiket ve onay yetkileri etkinlikle sınırlı', async () => {
  const participant = await as(1)
  const manager = await as(8)
  const winter = await as(8, 'kis')
  for (const id of [5, 10]) {
    await (await as(id)).post(album).send(card).expect(403)
  }
  for (const bad of [{ art: 'other' }, { personId: 999999 }, { teamId: 999999 }]) {
    const { status } = await participant.post(album).send({ ...card, ...bad })
    assert.ok([400, 404, 422].includes(status), `Geçersiz veri reddedilmeli, HTTP ${status}`)
  }
  const id = await submit(participant)
  const path = `${album}/${id}`
  await participant.get(album + '/review').expect(403)
  await participant.post(path + '/review').send({ status: 'approved' }).expect(403)
  await winter.post(path + '/review').send({ status: 'approved' }).expect(404)
  const queue: Card[] = (await manager.get(album + '/review').expect(200)).body.posts
  assert.equal(queue.find(p => p.id === id)?.status, 'pending')
  await request(app).get(path).expect(404)
  await (await as(2)).get(path).expect(404)
  assert.ok(!includes((await request(app).get(album).expect(200)).body.posts, id))

  await review(manager, id)
  await winter.get(path).expect(404)
  const { body } = await request(app).get(path).expect(200)
  assert.equal(body.post.title, card.title)
  const results = await request(app).get(album).query({ category: card.category, day: card.day }).expect(200)
  assert.ok(includes(results.body.posts, id))
  for (const filter of [{ category: 'Atölye' }, { day: '2027-05-11' }, { archive: '2026' }]) {
    const filtered = await request(app).get(album).query(filter).expect(200)
    assert.ok(!includes(filtered.body.posts, id))
  }
  await review(manager, id, 'rejected')
  await request(app).get(path).expect(404)
})

test('Etkinliğe özel görselin dosyası da paylaşımı ile aynı görünürlük kurallarına tabi', async () => {
  const author = await as(1)
  const other = await as(2)
  const manager = await as(8)
  const uploaded = await author.post('/api/files?kind=media').attach('file', 'assets/kare-1.webp').expect(201)
  const fileId = uploaded.body.id
  assert.ok(fileId)
  const file = `/api/files/${fileId}?event=2027`
  const data = { ...card, visibility: 'event', art: undefined, fileId }
  await other.post(album).send(data).expect(404)
  const { body: { id } } = await author.post(album).send(data).expect(201)
  await other.get(file).expect(404)
  await review(manager, id)
  await other.get(file).expect(200)
  await other.get(`${album}/${id}`).expect(200)
  await request(app).get(file).expect(404)
  await request(app).get(`${album}/${id}`).expect(404)
  assert.ok(!includes((await request(app).get(album).expect(200)).body.posts, id))
  await review(manager, id, 'rejected')
  await other.get(file).expect(404)
})

test('Tekrarlı beğeniler sayıyı şişirmez, yorumlar bildirilip denetlenebilir', async () => {
  const author = await as(1)
  const reader = await as(2)
  const manager = await as(8)
  const id = await submit(author)
  await review(manager, id)
  const path = `${album}/${id}`
  for (const liked of [true, true, false, false]) {
    const { body } = await reader.post(path + '/like').send({ liked }).expect(200)
    assert.equal(body.likes, Number(liked))
    assert.equal(body.liked, liked)
  }
  const text = 'Bu anı hatırladım!'
  const { body } = await reader.post(path + '/comments').send({ text }).expect(201)
  const remove = `${path}/comments/${body.id}/remove`
  await (await as(3)).post(remove).send({}).expect(403)
  const detail = await author.get(path).expect(200)
  assert.equal(detail.body.comments[0].text, text)
  const reason = 'İlgisiz yorum'
  await author.post(path + '/report').send({ reason, commentId: body.id }).expect(200)
  const queue: Card[] = (await manager.get(album + '/review').expect(200)).body.posts
  assert.ok(queue.find(p => p.id === id)?.reports.some(r => r.reason === reason))
  const flagged = (await manager.get(album+'/review?status=reported&page=7').expect(200)).body
  assert.equal(flagged.page,1)
  assert.equal(flagged.counts.reported,1)
  assert.deepEqual(flagged.posts.map((p:Card)=>p.id),[id])
  await manager.get(album+'/review?status=other').expect(422)
  assert.ok(!(await request(app).get(path).expect(200)).text.includes(reason))
  await manager.post(remove).send({}).expect(200)
  const after = await reader.get(path).expect(200)
  assert.deepEqual(after.body.comments, [])
  assert.equal(after.body.post.commentCount, 0)
  assert.equal((await manager.get(album+'/review?status=reported').expect(200)).body.total,0)
})

test('Beğenilenler ve moderasyon filtresi son geçerli sayfayı açar',async()=>{
  const author=await as(1), viewer=await as(3), manager=await as(8)
  const id=await submit(author)
  assert.ok(includes((await manager.get(album+'/review?status=pending').expect(200)).body.posts,id))
  await review(manager,id)
  assert.ok(!includes((await manager.get(album+'/review?status=pending').expect(200)).body.posts,id))
  await viewer.post(album+'/'+id+'/like').send({liked:true}).expect(200)
  const liked=(await viewer.get(album+'?liked=1&page=2').expect(200)).body
  assert.equal(liked.page,1)
  assert.ok(includes(liked.posts,id))
  await viewer.post(album+'/'+id+'/like').send({liked:false}).expect(200)
  const empty=(await viewer.get(album+'?liked=1&page=2').expect(200)).body
  assert.equal(empty.page,1)
  assert.equal(empty.total,0)
})

test('Canlı duvarda özel içerik ve kişi etiketi yoktur, arşiv seçimi başka etkinliğe yazma yetkisi vermez', async () => {
  const author = await as(1)
  const manager = await as(8)
  const privateId = await submit(author, {...card,visibility:'event'})
  const {body:{id}} = await author.post(album).send({...card,personId:2}).expect(201)
  await review(manager,privateId)
  await review(manager,id)
  assert.equal((await author.get(album+'/'+id).expect(200)).body.post.person,'Ege Akın')
  const {body} = await manager.get(album+'?wall=1').expect(200)
  assert.ok(!includes(body.posts,privateId))
  assert.equal(body.posts.find((p:Card)=>p.id===id).person,null)
  await request(app).get(album+'/'+privateId+'?archive=2027').expect(404)
  const archived = await author.get(album+'/kare-1?archive=2026').expect(200)
  assert.equal(archived.body.post.art,'kare-1')
  await author.post(album+'/kare-1/like?archive=2026').send({liked:true}).expect(400)
  const old = await as(8,'2026')
  await old.post(album+'/kare-1/review').send({status:'rejected'}).expect(409)
})

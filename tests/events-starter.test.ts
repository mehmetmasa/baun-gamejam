import { randomUUID } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'

test('İlk kurulumda son görünür kamp taslağa alınamaz ve örnek kullanıcılar bulunmaz.',async()=>{
  assert.equal(process.env.NODE_ENV,'test')
  process.env.DEMO='false'
  process.env.ADMIN_EMAIL='test-admin@example.test'
  process.env.ADMIN_PASSWORD=randomUUID()
  const {app}=await import('../server/app.ts')
  const {bootstrapAdmin}=await import('../server/auth.ts')
  const {one}=await import('../server/base.ts')
  await bootstrapAdmin()
  assert.equal(one('SELECT count(*) n FROM users')!.n,1)
  const agent=request.agent(app).set('X-Requested-With','JamAdasi')
  await agent.post('/api/auth/demo').send({id:9}).expect(404)
  await agent.post('/api/auth/login').send({email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}).expect(200)
  const {body}=await agent.get('/api/events/manage').expect(200)
  const {id,...settings}=body
  await agent.post('/api/events/settings').send({...settings,state:'draft'}).expect(409)
  const {body:publicView}=await request(app).get('/api/session').expect(200)
  assert.equal(publicView.event.id,id)
  assert.equal(publicView.event.state,'published')
  assert.equal(publicView.demo,false)
})

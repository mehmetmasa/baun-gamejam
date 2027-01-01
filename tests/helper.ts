import request from 'supertest'
import { app } from '../server/app.ts'

export async function as(id:number,eventId='2027') {
  const agent = request.agent(app).set('X-Event',eventId).set('X-Requested-With','JamAdasi')
  if(id) await agent.post('/api/auth/demo').send({id}).expect(200)
  return agent
}

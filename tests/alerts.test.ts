import test from 'node:test'
import assert from 'node:assert/strict'
import {as} from './helper.ts'
import {all,one,run} from '../server/base.ts'
import {notify,queueSecret,tick,unread} from '../server/alerts.ts'
import {cancelActivationMail,deliverMail} from '../server/alerts-mail.ts'
import {reminders} from '../server/alerts-reminders.ts'
import {juryPolicy} from '../server/games.ts'

const article={title:'Yeni buluşma',text:'Akşam yemeğinden sonra amfide buluşuyoruz.',label:'Kamptan',
  role:'katilimci',email:false,publish_at:0}

test('Başvuru, atölye, oyun teslimi ve jüri hatırlatmaları yalnız ilgili kişilerin son 24 saatinde oluşur',()=>{
  const candidate=reminders(Date.parse('2027-04-25T10:00:00+03:00')).find(n=>n.category==='application'&&n.event_id==='2027')
  assert.equal(candidate?.user_id,10)
  const lesson=reminders(Date.parse('2027-05-10T09:00:00+03:00')).filter(n=>n.category==='lesson'&&n.event_id==='2027')
  for(const id of [1,5,6]) assert.ok(lesson.some(n=>n.user_id===id))
  assert.equal(lesson.some(n=>n.user_id===10),false)
  const start=one("SELECT json_extract(config,'$.jamEnd') due FROM events WHERE id='kis'")!.due
  const jam=reminders(start-60_000).filter(n=>n.category==='submission'&&n.event_id==='kis')
  assert.deepEqual(jam.map(n=>n.user_id).sort(),[1,2,3])
  const jury=reminders(juryPolicy('kis').resultsAt-60_000).filter(n=>n.category==='jury'&&n.event_id==='kis')
  assert.deepEqual(jury.map(n=>n.user_id).sort((a,b)=>a-b),[7,13])
  assert.equal(reminders(Date.parse('2026-05-11T09:00:00+03:00')).some(n=>n.event_id==='2026'),false)
})

test('04 · SMTP kesintisinde davet korunur, yeniden deneme daveti çoğaltmadan iletir',async()=>{
  const organizer=await as(8), other=await as(8,'kis'), applicant=await as(10)
  const id=one("SELECT id FROM applications WHERE event_id='2027' AND user_id=10")!.id
  await organizer.post('/api/admission/'+id+'/verify').send({verified:true}).expect(200)
  await organizer.post('/api/admission/'+id+'/decision').send({status:'invited',reason:'Yaratıcı örnekler'}).expect(200)
  await deliverMail()
  const invitation=one('SELECT status,expires_at FROM applications WHERE id=?',id)!
  assert.equal(invitation.status,'invited')
  assert.ok(reminders(invitation.expires_at-60_000).some(n=>n.category==='invitation'&&n.user_id===10))
  const state=(await organizer.get('/api/alerts/manage').expect(200)).body
  const job=state.mail.find((m:{subject:string})=>m.subject.includes('Kampa kabul'))
  assert.equal(job.status,'failed')
  assert.equal(one('SELECT private FROM mail_outbox WHERE id=?',job.id)?.private,1)
  assert.ok(!JSON.stringify(state).includes('#/durum/davet/'))
  assert.ok(!(await applicant.get('/api/alerts')).text.includes('#/durum/davet/'))
  assert.ok(!job.recipient.includes('user10@'))
  const retry={id:job.id}
  await applicant.post('/api/alerts/retry').send(retry).expect(403)
  await other.post('/api/alerts/retry').send(retry).expect(409)
  const requests=await Promise.all([0,1].map(()=>organizer.post('/api/alerts/retry').send(retry)))
  assert.deepEqual(requests.map(r=>r.status).sort(),[200,409])
  const captured:string[]=[]
  await Promise.all([0,1].map(()=>deliverMail(async letter=>{captured.push(letter.text)})))
  assert.equal(captured.filter(text=>text.includes('etkinliğine davetlisin')).length,1)
  assert.equal(captured.filter(text=>text.includes('#/durum/davet/')).length,1)
  assert.equal(one('SELECT status FROM applications WHERE id=?',id)?.status,'invited')
  assert.equal(one('SELECT status FROM mail_outbox WHERE id=?',job.id)?.status,'sent')
  assert.equal(one('SELECT body FROM mail_outbox WHERE id=?',job.id)?.body,'')
  await organizer.post('/api/alerts/retry').send(retry).expect(409)
})

test('Davet ve parola bağlantıları bağımsızdır. İptal edilen davet tekrar gönderilmez.',async()=>{
  const org=await as(8), user=5
  const expiresAt=Date.now()+60_000
  const activationLink='https://example.test/onetimelink-2027'
  const options={category:'invitation' as const,activationLink,expiresAt}
  const template={category:'invitation',subject:'Kamp · {{konu}}',body:'Merhaba {{ad}}. {{mesaj}}'}
  await org.post('/api/alerts/templates').send(template).expect(200)
  notify('2027',user,'Yeni davet','Katılabilirsin.',options)
  const job=one("SELECT * FROM mail_outbox WHERE subject='Kamp · Yeni davet'")!
  assert.equal(job.private,1)
  assert.ok(!job.body.includes(activationLink))
  notify('kis',user,'Kış daveti','Katılabilirsin.',{...options,activationLink:activationLink+'-kis'})
  queueSecret('2027',user,'Şifre','Özel parola iletisi')
  assert.equal(one('SELECT count(*) n FROM mail_outbox WHERE user_id=? AND private=1 AND body<>?',user,'')!.n,3)
  cancelActivationMail('2027',user)
  await deliverMail()
  const {body}=await org.get('/api/alerts/manage?status=expired').expect(200)
  assert.ok(body.mail.some((m:{id:number})=>m.id===job.id))
  await org.post('/api/alerts/retry').send({id:job.id}).expect(409)
  assert.equal(one('SELECT body FROM mail_outbox WHERE id=?',job.id)?.body,'')
  run("UPDATE mail_outbox SET status='queued',next_at=0 WHERE user_id=? AND private=1 AND status='failed'",user)
  const letters:string[]=[]
  await deliverMail(async message=>{letters.push(message.text)})
  assert.ok(letters.some(letter=>letter.endsWith(activationLink+'-kis')))
  assert.ok(letters.includes('Özel parola iletisi'))
  assert.ok(!letters.some(letter=>letter.endsWith(activationLink)))
})

test('Üretimde örnek alıcıya SMTP işi açılmaz, uygulama içi bildirim korunur',()=>{
  const initial=process.env.NODE_ENV
  assert.equal(initial,'test')
  const before=one('SELECT count(*) n FROM mail_outbox')!.n
  try {
    process.env.NODE_ENV='production'
    notify('2027',8,'Örnek bildirim','Sadece uygulama içinde.')
    queueSecret('2027',8,'Örnek','Özel metin')
    assert.equal(one('SELECT count(*) n FROM mail_outbox')!.n,before)
    assert.ok(one("SELECT 1 FROM notifications WHERE user_id=8 AND subject='Örnek bildirim'"))
  } finally {process.env.NODE_ENV=initial}
})

test('Zamanlı duyurular, rol sınırı, iptal ve tekrar çalışan görevde tek gönderim',async()=>{
  const admin=await as(8), member=await as(1), judge=await as(7), other=await as(1,'kis'), guest=await as(0)
  await guest.get('/api/alerts').expect(401)
  await member.get('/api/alerts/manage').expect(403)
  await member.post('/api/news').send(article).expect(403)
  await admin.post('/api/news').send({...article,role:'yonetici'}).expect(422)
  const future={...article,publish_at:Date.now()+3600_000}
  const create=async()=> (await admin.post('/api/news').send(future).expect(200)).body.id as string
  const id=await create()
  const cancelled=await create()
  await admin.post('/api/news/cancel').send({id:cancelled}).expect(200)
  assert.ok(!one('SELECT 1 FROM announcements WHERE id=?',cancelled))
  await member.post('/api/news/read').send({id}).expect(404)
  assert.ok(!(await member.get('/api/news')).text.includes(id))
  run('UPDATE announcements SET publish_at=? WHERE id=?',Date.now()-1,id)
  await tick()
  await tick()
  await admin.post('/api/news/cancel').send({id}).expect(409)
  for(const client of [other,judge,guest]) assert.ok(!(await client.get('/api/news').expect(200)).text.includes(id))
  assert.ok((await member.get('/api/news').expect(200)).text.includes(id))
  const notes=all("SELECT id FROM notifications WHERE event_id='2027' AND user_id=1 AND dedupe=?",'post:'+id)
  assert.equal(notes.length,1)
  await judge.post('/api/alerts/read').send({id:notes[0].id}).expect(404)
  await other.post('/api/alerts/read').send({id:notes[0].id}).expect(404)
  const count=unread('2027',1)
  assert.ok(count>=1)
  await member.post('/api/news/read').send({id}).expect(200)
  assert.equal(unread('2027',1),count-1)
  await member.post('/api/news/read').send({}).expect(200)
  assert.ok((await member.get('/api/news')).body.items.every((n:{read:boolean})=>n.read))
  await member.post('/api/alerts/read').send({}).expect(200)
})

test('Şablonlar etkinliğe özeldir. Özel bağlantılar giden kutusunda ve bildirimlerde gösterilmez',async()=>{
  const admin=await as(8),member=await as(1)
  const template={category:'notice',subject:'Adadan · {{konu}}',body:'Sevgili {{ad}}\n{{mesaj}}'}
  await member.post('/api/alerts/templates').send(template).expect(403)
  await admin.post('/api/alerts/templates').send({...template,body:'Mesaj yok'}).expect(422)
  await admin.post('/api/alerts/templates').send(template).expect(200)
  notify('2027',1,'Kayıt alındı','Mesaj içeriği')
  notify('kis',1,'Kayıt alındı','Mesaj içeriği')
  const secret='özel-bağlantı-'+Date.now()
  queueSecret('2027',1,'Gizli mektup',secret)
  const job=one('SELECT * FROM mail_outbox WHERE private=1 ORDER BY id DESC LIMIT 1')!
  assert.ok(!JSON.stringify(job).includes(secret))
  assert.ok(!(await admin.get('/api/alerts/manage')).text.includes('Gizli mektup'))
  assert.ok(!(await member.get('/api/alerts')).text.includes(secret))
  await admin.post('/api/alerts/retry').send({id:job.id}).expect(409)
  const received:{subject:string,text:string}[]=[]
  await deliverMail(async letter=>{received.push(letter)})
  assert.equal(received.filter(letter=>letter.subject==='Adadan · Kayıt alındı').length,1)
  assert.ok(received.find(m=>m.text==='Sevgili Deniz Kaya\nMesaj içeriği'))
  assert.ok(received.find(m=>m.text===secret))
  assert.equal(one('SELECT body FROM mail_outbox WHERE id=?',job.id)?.body,'')
})

test('Bülten ve giden kutusu filtreleri sayfalama öncesi uygulanır',async()=>{
  const admin=await as(8), guest=await as(0), member=await as(1)
  for(let i=0;i<22;i++) {
    await admin.post('/api/news').send({...article,title:'Oyun buluşması '+i,role:'all',label:'Game Jam'}).expect(200)
    notify('2027',1,'Kayıt güncellendi','İşlem tamamlandı.')
  }
  const last=(await guest.get('/api/news').query({label:'Game Jam',page:2}).expect(200)).body
  assert.equal(last.total,22)
  assert.equal(last.pages,2)
  assert.equal(last.items.length,2)
  assert.ok(last.items.every((n:{label:string})=>n.label==='Game Jam'))
  const detail=(await guest.get('/api/news').query({id:last.items[0].id}).expect(200)).body
  assert.equal(detail.items.length,1)
  assert.equal(detail.items[0].title,last.items[0].title)
  const inbox=(await member.get('/api/alerts?page=2').expect(200)).body
  assert.equal(inbox.page,2)
  assert.ok(inbox.unread>20)
  const outbox=(await admin.get('/api/alerts/manage?status=queued&mailPage=2').expect(200)).body
  assert.equal(outbox.mailPage,2)
  assert.ok(outbox.mail.length>0 && outbox.mail.every((m:{status:string})=>m.status==='queued'))
  assert.ok(outbox.counts.queued>=22)
})

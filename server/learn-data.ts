import { all, db, one, run } from './base.ts'

export const initials=(name:string)=>name.trim().split(/\s+/).slice(0,3)
  .map(part=>[...part][0]?.toLocaleUpperCase('tr-TR')+'.').join(' ')

// Keep only the public initials in the archive, independent of later role or name changes.
export function snapshotLessonStaff(eventId:string) {
  for(const l of all('SELECT id FROM lessons WHERE event_id=?',eventId)){
    const staff=all(`SELECT u.name,s.role FROM lesson_staff s JOIN users u ON u.id=s.user_id
      WHERE s.lesson_id=? ORDER BY s.role,u.name`,l.id)
    const summary=staff.map(s=>({name:initials(s.name),role:s.role}))
    run('INSERT OR IGNORE INTO lesson_credits(lesson_id,summary) VALUES(?,?)',l.id,JSON.stringify(summary))
  }
}

export function migrateLessons() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id),
      title TEXT NOT NULL, description TEXT NOT NULL, room TEXT NOT NULL,
      day TEXT NOT NULL, time TEXT NOT NULL, minutes INTEGER NOT NULL CHECK(minutes BETWEEN 1 AND 720),
      finalized INTEGER NOT NULL DEFAULT 0 CHECK(finalized IN (0,1)),
      UNIQUE(event_id, day, time, room)
    );
    CREATE TABLE IF NOT EXISTS lesson_staff (
      lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      role TEXT NOT NULL CHECK(role IN ('egitmen','yardimci')),
      PRIMARY KEY(lesson_id,user_id)
    );
    CREATE INDEX IF NOT EXISTS teacher_lessons ON lesson_staff(user_id,lesson_id);
    CREATE TABLE IF NOT EXISTS lesson_credits (
      lesson_id INTEGER PRIMARY KEY REFERENCES lessons(id),
      summary TEXT NOT NULL CHECK(json_valid(summary))
    );
    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id),
      title TEXT NOT NULL, room TEXT NOT NULL, day TEXT NOT NULL, time TEXT NOT NULL,
      UNIQUE(event_id,day,time,room)
    );
    CREATE TABLE IF NOT EXISTS learning_settings (
      event_id TEXT PRIMARY KEY REFERENCES events(id),
      threshold INTEGER NOT NULL CHECK(threshold BETWEEN 0 AND 100),
      late_credit INTEGER NOT NULL CHECK(late_credit BETWEEN 0 AND 100),
      qr_seconds INTEGER NOT NULL CHECK(qr_seconds BETWEEN 15 AND 900)
    );
    CREATE TABLE IF NOT EXISTS lesson_materials (
      id INTEGER PRIMARY KEY, lesson_id INTEGER NOT NULL REFERENCES lessons(id),
      user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, body TEXT NOT NULL,
      url TEXT, file_id TEXT UNIQUE,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS materials_by_lesson ON lesson_materials(lesson_id);
    CREATE TABLE IF NOT EXISTS lesson_material_types (
      material_id INTEGER PRIMARY KEY REFERENCES lesson_materials(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('note','source','slides','pdf','video','link'))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS lesson_questions (
      id INTEGER PRIMARY KEY, lesson_id INTEGER NOT NULL REFERENCES lessons(id),
      user_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL, created_at INTEGER NOT NULL,
      answer TEXT, answered_by INTEGER REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS questions_by_lesson ON lesson_questions(lesson_id);
    CREATE TABLE IF NOT EXISTS lesson_feedback (
      lesson_id INTEGER NOT NULL REFERENCES lessons(id), user_id INTEGER NOT NULL REFERENCES users(id),
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), body TEXT NOT NULL, PRIMARY KEY(lesson_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS lesson_qr (
      lesson_id INTEGER PRIMARY KEY REFERENCES lessons(id) ON DELETE CASCADE,
      code TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attendance (
      lesson_id INTEGER NOT NULL REFERENCES lessons(id), user_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL CHECK(status IN ('present','late','excused','absent')),
      PRIMARY KEY(lesson_id,user_id)
    );
    CREATE INDEX IF NOT EXISTS attendance_by_student ON attendance(user_id,lesson_id);
    CREATE TABLE IF NOT EXISTS attendance_history (
      id INTEGER PRIMARY KEY, lesson_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
      actor_id INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL,
      previous_status TEXT, status TEXT NOT NULL, reason TEXT NOT NULL,
      FOREIGN KEY (lesson_id,user_id) REFERENCES attendance(lesson_id,user_id)
    );
    CREATE INDEX IF NOT EXISTS history_by_lesson ON attendance_history(lesson_id,id);
  `)
  for(const {event_id} of all(`SELECT DISTINCT l.event_id FROM lessons l JOIN events e ON e.id=l.event_id
      WHERE e.state='archived' AND NOT EXISTS (SELECT 1 FROM lesson_credits c WHERE c.lesson_id=l.id)`)){
    snapshotLessonStaff(event_id)
  }
}
const classes = [
  {id:'ilk-sahne',title:'İlk sahneni kur',art:'iskele',room:'Tasarım stüdyosu',symbol:'layers',
    intro:'İskeleyi, tekneleri ve kıyıdaki evleri ayrı katmanlara yerleştir. Kamerayı hareket ettirdiğinde adanın nasıl derinlik kazandığını gözlemle.',
    exercise:'Üç katmanlı bir kıyı çiz. Kamerayı sağa kaydırırken uzaktaki adaları daha yavaş hareket ettir. Sonra ön plandaki tekneyi tek bir renkle değiştirip siluetin okunaklılığını kontrol et.',
    question:'Ön plan ile arka planın hızı aynı mı olmalı?',answer:'Ufka yakın katmanları daha yavaş hareket ettir. Üç katmanda 1, 0,6 ve 0,25 katsayılarını deneyebilirsin.'},
  {id:'hareket',title:'Karakter ve hareket',art:'yelken',room:'Oyun laboratuvarı',symbol:'move',
    intro:'Bir karaktere ağırlık hissi ver. Basit bir koşu ve zıplama döngüsünde hızlanmayı, fren mesafesini ve yere inişi ayarla.',
    exercise:'Aynı mesafeyi iki kez koş. İlkinde tek adımda en yüksek hıza ulaş, ikincisinde hızını yarım saniyede artır. Bıraktığında karakterin kaç adım kaydığını ölç.',
    question:'Zıplama neden bazen gecikiyor?',answer:'Girdi ile yerde olma kontrolünü aynı karede değerlendir. Kısa bir girdi tamponu da geçişleri daha akıcı hale getirir.'},
  {id:'ses',title:'Adanın sesleri',art:'atolye',room:'Ses stüdyosu',symbol:'audio-lines',
    intro:'Martı sesleri, iskeledeki adımlar ve dalgalarla bir kıyı sahnesi oluştur. Ortam seslerini oyuncunun eylemlerine göre değiştir.',
    exercise:'Bir dalga sesi, bir kapı gıcırtısı ve ayak sesleri kaydet. Ortamı döngüye al. Kapıya yaklaştıkça dalgaları kıs, kapıyı açtığında kısa bir geçiş sesi çal.',
    question:'Kendi ses kayıtlarımızı kullanabilir miyiz?',answer:'Evet. Kayıttaki kişilerin iznini al ve dosyanın kaynağını ekip günlüğüne yaz.'},
  {id:'bolum',title:'Bölüm tasarımı',art:'degirmen',room:'Tasarım stüdyosu',symbol:'route',
    intro:'Değirmene çıkan iki patika tasarla. Işık, renk ve küçük ipuçlarıyla oyuncunun yolu kendi başına bulmasını sağla.',
    exercise:'Bir başlangıç ve bitiş seç. Bir kısa ve zor, bir uzun ve güvenli rota kur. Bir arkadaşından açıklama yapmadan oynamasını iste ve ilk tereddüt ettiği noktayı not et.',
    question:'İki rota da aynı ödülle mi bitmeli?',answer:'İkisini de aynı noktada bitirebilirsin. Daha uzun rotayı keşfi teşvik eden küçük ayrıntılarla farklılaştır.'},
  {id:'prototip',title:'İlk oynanabilir sürüm',art:'amfi',room:'Oyun laboratuvarı',symbol:'gamepad-2',
    intro:'Sahneni, karakterini ve seslerini bir araya getir. Kısa bir oynanış testiyle takımına sunabileceğin ilk prototipi hazırla.',
    exercise:'Başlangıcı, tek bir ana eylemi ve yeniden deneme seçeneğini çalışır hale getir. Oyunu farklı bir bilgisayarda aç. İlk dakikada anlaşılmayan bir noktayı düzelt.',
    question:'Test sırasında oyuncuya yardım etmeli miyiz?',answer:'İlk denemeyi sessizce izle. Nerede takıldığını not al, sonra oyuncuya ne olmasını beklediğini sor.'}
]
const extras = [
  [['09.00','Tanışma ve kayıt','Kamp masası'],['14.00','Ada eskizleri','Tasarım stüdyosu']],
  [['14.00','Kontrolcü denemeleri','Oyun laboratuvarı'],['16.00','Animasyon kliniği','Tasarım stüdyosu']],
  [['14.00','Ses yürüyüşü','Kampüs avlusu'],['16.00','Kayıtları dinliyoruz','Ses stüdyosu']],
  [['14.00','Açık oyun testi','Atölye salonu'],['16.00','Bölüm eskizleri sergisi','Kampüs avlusu']],
  [['13.30','Takımların buluşması','Atölye salonu']],
  [['10.00','İlk prototip turu','Atölye salonu'],['14.00','Mentor buluşması','Oyun laboratuvarı'],['19.00','Ara oyun testi','Takım masaları']],
  [['16.30','Jüri sunumları','Konferans salonu'],['19.00','Ödül töreni','Konferans salonu']]
];

export function seed() {
  for (const eventId of ['2027','kis','2026']) {
    const event=one('SELECT start,end FROM events WHERE id=?',eventId)
    if (!event) continue
    const participants=all("SELECT user_id FROM roles WHERE event_id=? AND role='katilimci'",eventId)
    run('INSERT INTO learning_settings VALUES(?,?,?,?)',eventId,80,50,120)
    // The rolling winter jam opens at the installation time on day six.
    // Keep prototype meetings on the next day and leave the variable closing date to the timetable.
    const schedule=eventId==='kis' ? [...extras.slice(0,5),[],extras[5]] : extras
    for (const [index,activities] of schedule.entries()) {
      const date=new Date(event.start+'T12:00Z')
      date.setUTCDate(date.getUTCDate()+index)
      const day=date.toISOString().slice(0,10)
      if (day>event.end) break
      for (const [time,title,room] of activities) {
        run('INSERT INTO activities(event_id,title,room,day,time) VALUES(?,?,?,?,?)',eventId,title,room,day,time.replace('.',':'))
      }
      const lesson=classes[index]
      if (!lesson) continue
      const done=eventId==='2026'||eventId==='kis'
      const id=run('INSERT INTO lessons(event_id,title,description,room,day,time,minutes,finalized) VALUES(?,?,?,?,?,?,?,?)',
        eventId,lesson.title,lesson.intro,lesson.room,day,'10:00',120,Number(done)).lastInsertRowid
      run("INSERT INTO lesson_staff VALUES(?,5,'egitmen'),(?,6,'yardimci')",id,id)
      run('INSERT INTO lesson_materials (lesson_id,user_id,title,body,created_at) VALUES(?,?,?,?,?)',id,5,'Atölye alıştırması',lesson.exercise,Date.now())
      if (!done) continue
      run('INSERT INTO lesson_questions(lesson_id,user_id,body,created_at,answer,answered_by) VALUES(?,?,?,?,?,?)',
        id,3,lesson.question,Date.now(),lesson.answer,5)
      for (const {user_id} of participants) {
        const status=user_id===4 && index<2?'absent':user_id===11 && !index?'late':'present'
        run('INSERT INTO attendance VALUES(?,?,?)',id,user_id,status)
        run('INSERT INTO attendance_history(lesson_id,user_id,actor_id,created_at,status,reason) VALUES(?,?,?,?,?,?)',
          id,user_id,5,Date.parse(day+'T10:00:00+03:00'),status,'Kamp yoklaması')
      }
    }
  }
}

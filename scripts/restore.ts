import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, renameSync, linkSync } from 'node:fs'
import { offline, paths, save, snapshot } from './backup.ts'

const {live,archive}=paths('restore')
offline(archive)
offline(live)
const {stage,cleanup}=await snapshot(archive,live,true)
try {
  if (existsSync(live)) {
    const current=lstatSync(live)
    if (!current.isFile() || current.ino===lstatSync(archive).ino && current.dev===lstatSync(archive).dev) {
      throw new Error('Hedef ayrı, normal bir veritabanı dosyası olmalı.')
    }
    const safety=live+'.before-'+randomUUID()+'.sqlite'
    offline(live)
    await save(live,safety)
    console.log('Önceki veritabanının doğrulanmış kopyası',safety)
    offline(live)
    const last=lstatSync(live)
    if (current.ino!==last.ino || current.mtimeMs!==last.mtimeMs) {
      throw new Error('Hedef geri yükleme sırasında değişti. Uygulamayı kapatıp tekrar deneyin.')
    }
    renameSync(stage,live)
  } else {
    offline(live)
    linkSync(stage,live)
  }
  console.log('Geri yükleme tamamlandı. Oturumları yeniden açın ve posta kuyruğunu inceleyin.')
} finally {cleanup()}

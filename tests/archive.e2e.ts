import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright-core'

test('Ziyaretçi kampı filtreler, arşivi açar ve doğru etkinliğin özetini indirir', async t => {
  assert.equal(process.env.NODE_ENV, 'test')
  const {app} = await import('../server/app.ts')
  const server = app.listen(0, '127.0.0.1')
  t.after(() => { server.close() })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const browser = await chromium.launch(process.env.CHROME_PATH
    ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'})
  t.after(async () => { await browser.close() })
  const page = await browser.newPage({viewport:{width:390,height:844}, locale:'tr-TR'})
  page.setDefaultTimeout(10000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto('http://127.0.0.1:' + address.port + '/?event=2027#/etkinlikler')
  const search = page.locator('[data-ar-search]')
  const visible = page.locator('.ar-event:visible')
  await search.fill('kis')
  assert.equal(await visible.count(), 1)
  assert.match(await visible.innerText(), /Kış Jam/)
  await search.fill('eşleşme yok')
  await page.locator('[data-ar-reset]').click()
  await page.locator('[data-ar-state=archived]').click()
  await page.locator('[data-ar-year]').selectOption('2026')
  assert.equal(await visible.count(), 1)
  await visible.locator('.btn').click()
  await page.locator('.ar-archive').waitFor()
  assert.equal(new URL(page.url()).searchParams.get('event'), '2026')
  assert.equal(await page.locator('.ar-cover').count(), 3)
  assert.equal(await page.locator('.ar-strip a').count(), 6)
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.locator('[data-ar-report]').click()
  ])
  const report = await readFile(await download.path(), 'utf8')
  assert.match(report, /Yönünü Bul/)
  assert.match(report, /Kıyı Çizgisi/)
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({width,height:844})
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  }
  await page.locator('.ar-strip').scrollIntoViewIfNeeded()
  await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>('.ar-strip img'))
    .every(img => img.complete && img.naturalWidth > 0))
  // An unscored game is listed but must not be assigned a jury place in the archive or export.
  await page.route('**/api/events/2026/public',async route=>{
    const response=await route.fetch()
    const json=await response.json()
    json.results.ranking.push({title:'Puan bekleyen oyun',team:'Kıyı',total:null,votes:0})
    await route.fulfill({response,json})
  })
  await page.reload()
  const pending=page.locator('.ar-results li').filter({hasText:'Puan bekleyen oyun'})
  assert.equal(await pending.locator('strong').innerText(),'Puan bekleyen oyun')
  assert.equal(await pending.locator('span').innerText(),'Puan yok')
  const [unscored] = await Promise.all([page.waitForEvent('download'),page.locator('[data-ar-report]').click()])
  assert.match(await readFile(await unscored.path(),'utf8'),/^Puan bekleyen oyun · Kıyı · Puan yok$/m)
  assert.deepEqual(errors, [])
})

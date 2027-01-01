// NODE_ENV=test node --import tsx tests/auth.e2e.mjs
import {chromium} from 'playwright-core'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {test} from 'node:test'

assert.equal(process.env.NODE_ENV,'test','Tarayıcı testleri için NODE_ENV=test gereklidir.')
const {app}=await import('../server/app.ts')

test('Tarayıcı • Çoklu rol, mobil profil, kayıt, etkinleştirme ve parola ile giriş',async t=>{
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  const host='http://127.0.0.1:'+server.address().port+'/?event=2027#/'
  const chrome=process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'}
  const browser=await chromium.launch({...chrome,headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1366,height:840}})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{ if(e.type()==='error')errors.push(e.text()) })
  async function visit(path,selector) {
    await page.goto(host+path)
    await page.locator(selector).first().waitFor()
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),page.viewportSize().width)
  }

  await visit('giris','[data-demo="9"]')
  await page.locator('[data-demo="9"]').click()
  await page.locator('.ac-board').waitFor()
  await page.locator('.ac-jump[href="#/sistem/kullanicilar"]').click()
  await page.locator('[data-edit="1"]').click()
  await page.locator('dialog input[value="yardimci"]').check()
  await page.locator('dialog button.btn.sun').click()
  await page.locator('dialog').waitFor({state:'detached'})

  await page.setViewportSize({width:375,height:844})
  await visit('giris','[data-demo="1"]')
  await page.locator('[data-demo="1"]').click()
  await page.locator('.ac-jump[href="#/yoklama"]').waitFor()
  await visit('giris','[data-switch="yardimci"]')
  await page.locator('[data-switch="yardimci"]').click()
  await page.locator('.ac-jump[href="#/egitmen"]').waitFor()
  await visit('hesap','[data-action="profile"]')
  await page.locator('[data-action="profile"] [name="name"]').fill('Sınama Kişisi')
  await page.locator('[data-action="profile"] button').click()
  await page.locator('.ac-pass-id h2').getByText('Sınama Kişisi').waitFor()
  await page.locator('[data-signout]').click()
  await page.waitForURL(host)

  const email='yeni@example.test'
  const password='Kayıt parola örneği'
  await visit('giris/kayit','[data-action="register"]')
  await page.fill('input[name=name]','Yeni Aday')
  await page.fill('input[name=email]',email)
  await page.locator('form[data-action] button').click()
  await page.locator('a[href^="#/giris/sifre/"]').click()
  await page.locator('input[name=password]').fill(password)
  await page.locator('input[name=confirm]').fill(password)
  await page.locator('form[data-action=reset] button').click()
  await page.waitForURL(host+'durum')
  await visit('panel','.ac-board')
  await visit('hesap','[data-signout]')
  await page.locator('[data-signout]').click()
  await page.waitForURL(host)
  await visit('giris','form[data-action=login]')
  await page.fill('input[name=email]',email)
  await page.fill('input[name=password]',password)
  await page.locator('form[data-action=login] button').click()
  await page.waitForURL(host+'durum')
  await visit('panel','.ac-board')
  assert.match(await page.locator('.pano-over').textContent(),/Yeni Aday/)
  assert.deepEqual(errors,[])
})

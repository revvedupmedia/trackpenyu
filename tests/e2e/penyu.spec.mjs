import { test, expect } from '@playwright/test'
import { boot, profiles, adminSession } from '../fixtures/helpers.mjs'

test('Penyu: setiap skrin dimuat tanpa ralat JavaScript', async ({ page }) => {
  await boot(page, adminSession())
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#entry')
  for (const r of ['entry', 'entries', 'dashboard', 'admin', 'island']) {
    await page.evaluate((r) => { location.hash = r }, r)
    await page.waitForTimeout(1200)
    await expect(page.locator('#app')).not.toBeEmpty()
  }
  await page.evaluate(() => { location.hash = 'admin' })
  await expect(page.locator('#app')).toContainText('Penyu Tracker · versi')
  expect(page.errors).toEqual([])
})

test('Penyu: library dari vendor/ dimuat dan berfungsi', async ({ page }) => {
  await boot(page, adminSession())
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#entry')
  await page.waitForLoadState('load')
  const r = await page.evaluate(async () => {
    const tpl = await (await fetch('../assets/template-PTB.xlsx')).arrayBuffer()
    const pptx = new PptxGenJS(); pptx.addSlide().addText('Ujian', { x: 1, y: 1 })
    return { chart: Chart.version, xlsx: XLSX.version, sheets: XLSX.read(tpl, { type: 'array' }).SheetNames.length, pptx: (await pptx.write({ outputType: 'uint8array' })).length > 1000 }
  })
  expect(r).toEqual({ chart: '4.4.4', xlsx: '0.20.3', sheets: 13, pptx: true })
})

test('Penyu: staf terus ke pulau sendiri, tiada butang Portal (satu app sahaja)', async ({ page }) => {
  await boot(page, { session: true, user: { id: 'u-staf', email: 'staf@contoh.my' }, tables: { staff_profiles: profiles } })
  await page.goto('portal.html')
  await page.waitForURL(/\/penyu\//)
  await expect(page.locator('#app')).toContainText('PTK')
  await expect(page.locator('.island-switch')).toHaveCount(0)   // staf tidak boleh tukar pulau
  await expect(page.locator('#navPortal')).toBeHidden()
})

test('Penyu: CSS statik mengandungi setiap kelas Tailwind yang digunakan di skrin', async ({ page }) => {
  await boot(page, adminSession())
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#dashboard')
  await page.waitForTimeout(1500)
  const missing = await page.evaluate(() => {
    const rules = new Set()
    for (const sh of document.styleSheets) { try { for (const r of sh.cssRules) if (r.selectorText) r.selectorText.split(',').forEach((s) => rules.add(s.trim())) } catch {} }
    const tw = /^(-?[a-z]+(-[a-z0-9.\/\[\]%]+)*|[a-z]+:[\w-]+)$/
    const used = new Set([...document.querySelectorAll('[class]')].flatMap((e) => [...e.classList]))
    return [...used].filter((c) => /^(p|m|px|py|pt|pb|mt|mb|mx|my|text|bg|flex|grid|gap|w|h|max-w|min-h|rounded|border|opacity|items|justify|font|tabular|space|hidden|fixed|inset|z|overflow|col|row|sticky|top|left|right|bottom)/.test(c) && tw.test(c))
      .filter((c) => ![...rules].some((s) => s === '.' + CSS.escape(c) || s.startsWith('.' + CSS.escape(c) + ':') || s.startsWith('.' + CSS.escape(c) + ' ')))
  })
  // Cangkuk JavaScript tanpa gaya CSS (gaya ditulis terus pada elemen).
  const JS_HOOKS = ['month-hp-ghost', 'mhp-count']
  expect(missing.filter((c) => !JS_HOOKS.includes(c))).toEqual([])
})

test('Penyu: admin tukar pulau dari tajuk skrin dan kembali ke skrin yang sama', async ({ page }) => {
  // Kad pulau terapung tanpa henti; Playwright hanya klik sasaran yang tidak
  // bergerak. Ujian ini tentang logik tukar pulau, jadi matikan animasi.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await boot(page, adminSession())
  await page.addInitScript(() => { if (!sessionStorage.getItem('penyu-island')) sessionStorage.setItem('penyu-island', 'PTB') })
  await page.goto('penyu/#entries')
  await expect(page.locator('.island-switch')).toContainText('PTB')
  await page.click('.island-switch')
  await page.waitForURL(/#island$/)
  await page.click('[data-code=PSB]')
  await page.waitForURL(/#entries$/)
  await expect(page.locator('.island-switch')).toContainText('PSB')
})

test('Mod Pembentangan kekal gelap & boleh dibaca dalam mod cerah', async ({ page }) => {
  await boot(page, adminSession())
  await page.addInitScript(() => { sessionStorage.setItem('penyu-island', 'PTB'); localStorage.setItem('penyu-theme', 'light') })
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  const h = page.locator('.pres h1, .pres h2').first()
  // Skrin memuat menunggu semua 3D siap, paling lama 30 saat (penyu/index.html).
  await expect(h).toBeVisible({ timeout: 35_000 })
  // Teks cerah atas latar gelap: warna teks mesti terang (bukan warna teks mod cerah #0A1F2B).
  const rgb = await h.evaluate((e) => getComputedStyle(e).color)
  const [r, g, b] = rgb.match(/\d+/g).map(Number)
  expect(r + g + b).toBeGreaterThan(600)
})

test('Pilih pulau: kad bergambar, pulau semasa ditanda, jumlah telur dipaparkan', async ({ page }) => {
  await boot(page, adminSession())
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTK'))
  await page.goto('penyu/#island')
  const cards = page.locator('.isl-card')
  await expect(cards).toHaveCount(3)
  await expect(page.locator('.isl-card.current')).toHaveAttribute('data-code', 'PTK')
  for (const i of [0, 1, 2]) await expect.poll(() => cards.nth(i).locator('img').evaluate((im) => im.complete && im.naturalWidth)).toBeGreaterThan(0)
  await expect(page.locator('.isl-eggs').first()).toContainText('telur sejak 1990')
  expect(page.errors).toEqual([])
})

test('Mod Pembentangan: skrin penutup memaparkan tandatangan pemilik', async ({ page }) => {
  await boot(page, adminSession())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  await expect(page.locator('.pres h1').first()).toBeVisible({ timeout: 35_000 })
  await page.keyboard.press('ArrowRight')
  await page.locator('.pres-isl[data-c="PTB"]').click({ timeout: 15_000 })
  // Gelembung tahun sentiasa terapung: hantar klik terus (Playwright menunggu ia diam).
  await page.locator('.pres-ychip').first().dispatchEvent('click')
  // Slaid laporan satu demi satu sampai penutup.
  await expect(async () => {
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('.pres-tutup-ttd')).toBeVisible({ timeout: 700 })
  }).toPass({ timeout: 30_000 })
  await expect(page.locator('.pres-tutup-ttd')).toHaveText('© 2026 GMRSHK')
  await expect(page.locator('.pres-tutup-ttd')).toBeInViewport()
  expect(page.errors).toEqual([])
})

test('Mod Pembentangan: latar laut 3D hidup, kekunci 3 menukar ke 2D dan kembali', async ({ page }) => {
  await boot(page, adminSession())
  // Pelayar ujian (tanpa GPU) perlahan: jangan biar pengawal prestasi mematikan 3D.
  await page.addInitScript(() => { sessionStorage.setItem('penyu-island', 'PTB'); window.__laut3dPaksa = true })
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  await expect(page.locator('.pres.p3d')).toHaveCount(1, { timeout: 15000 })
  await page.waitForTimeout(800)
  // Kanvas 3D benar-benar dilukis (bukan hitam kosong): tangkap skrin kanvas sahaja.
  await page.evaluate(() => document.querySelectorAll('.pres-stage, .pres-bg, .pres-amb, .pres-fx').forEach((e) => { e.style.visibility = 'hidden' }))
  const png = (await page.locator('#pres3d').screenshot()).toString('base64')
  const dilukis = await page.evaluate(async (b64) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode()
    const t = document.createElement('canvas'); t.width = 32; t.height = 32
    const x = t.getContext('2d'); x.drawImage(im, 0, 0, 32, 32)
    const d = x.getImageData(0, 0, 32, 32).data; let s = 0
    for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]
    return s / (32 * 32)
  }, png)
  await page.evaluate(() => document.querySelectorAll('.pres-stage, .pres-bg, .pres-amb, .pres-fx').forEach((e) => { e.style.visibility = '' }))
  expect(dilukis).toBeGreaterThan(20)
  await page.keyboard.press('3')
  await expect(page.locator('.pres.p3d')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('pres-3d'))).toBe('mati')
  await page.keyboard.press('3')
  await expect(page.locator('.pres.p3d')).toHaveCount(1, { timeout: 15000 })
  await page.click('#pClose')
  await expect(page.locator('.pres')).toHaveCount(0)
  expect(page.errors).toEqual([])
})

test('Mod Pembentangan: jika 3D gagal dimuat, latar 2D kekal tanpa ralat', async ({ page }) => {
  await boot(page, adminSession())
  await page.route('**/vendor/three-0.187.0/**', (r) => r.abort())
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  await expect(page.locator('.pres h1, .pres h2').first()).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page.locator('.pres.p3d')).toHaveCount(0)
  expect(page.errors).toEqual([])
})

test('Mod Pembentangan: peta 3D pulau sebenar, tekan pulau => zum => pilih tahun', async ({ page }) => {
  test.setTimeout(90000)
  await boot(page, adminSession())
  const aktif = (sel) => page.locator('.pres-screen:not(.leave) ' + sel) // skrin lama masih pudar keluar seketika
  await page.addInitScript(() => { sessionStorage.setItem('penyu-island', 'PTB'); window.__laut3dPaksa = true })
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  await expect(page.locator('.pres.p3d')).toHaveCount(1, { timeout: 15000 })
  await page.click('#introGo')
  // Peta dimuat: menu 4 butang + penanda 3 pulau, dengan kredit sumber data
  await expect(aktif('.pisl-peta')).toBeVisible({ timeout: 20000 })
  await expect(aktif('.pisl-menu .pres-isl')).toHaveCount(4)
  await expect(page.locator('.pres-pin')).toHaveCount(3)
  await expect(page.locator('.pisl-kredit')).toContainText('Copernicus')
  await expect.poll(() => page.locator('.pres-pin[data-c="PSB"]').evaluate((e) => getComputedStyle(e).opacity), { timeout: 15000 }).toBe('1')
  await aktif('.pres-isl[data-c="PTB"]').click()
  await expect(aktif('.pres-ychip').first()).toBeVisible({ timeout: 20000 })
  await expect(page.locator('.pres-pin')).toHaveCount(0)
  // Kembali ke peta (Esc), kemudian Ketiga-tiga Pulau: penyu berenang ke tiga pulau
  await page.keyboard.press('Escape')
  await expect(aktif('.pisl-peta')).toBeVisible({ timeout: 15000 })
  // Tunggu skrin tahun lama hilang dan menu peta siap (penanda dibina bersama pengendali klik)
  await expect(page.locator('.pres-ychip')).toHaveCount(0, { timeout: 10000 })
  await expect(page.locator('.pres-pin')).toHaveCount(3, { timeout: 10000 })
  await aktif('.pres-isl[data-c="ALL"]').click()
  await expect(aktif('.pres-ychip').first()).toBeVisible({ timeout: 30000 })
  // Pilih tahun: gelembung pecah, kemudian laporan tahun itu dibuka
  // (data ujian: kebanyakan tahun kosong, jadi klik dihantar terus ke gelembung pertama)
  const chip = aktif('.pres-ychip').first()
  const tahun = await chip.getAttribute('data-y')
  await expect.poll(() => chip.evaluate((e) => typeof e.onclick === 'function'), { timeout: 10000 }).toBe(true) // pengendali klik sudah dipasang
  expect(await chip.evaluate((e) => { e.click(); return e.classList.contains('pecah') })).toBe(true)
  await expect(page.locator('#presCrumb')).toContainText(tahun, { timeout: 10000 })
  expect(page.errors).toEqual([])
})

test('Mod Pembentangan: jika peta 3D gagal dimuat, kad pulau bergambar kekal', async ({ page }) => {
  await boot(page, adminSession())
  await page.route('**/assets/peta/**', (r) => r.abort())
  await page.addInitScript(() => { sessionStorage.setItem('penyu-island', 'PTB'); window.__laut3dPaksa = true })
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  await expect(page.locator('.pres.p3d')).toHaveCount(1, { timeout: 15000 })
  await page.click('#introGo')
  await expect(page.locator('.pres-isl')).toHaveCount(4)
  await page.waitForTimeout(1500)
  await expect(page.locator('.pisl-peta')).toHaveCount(0)
  await expect(page.locator('.pres-isl img').first()).toBeVisible()
  expect(page.errors).toEqual([])
})

test('Mod Pembentangan: morph antara bahagian laporan, semua kad muncul tanpa ralat', async ({ page }) => {
  test.setTimeout(90000)
  await boot(page, adminSession())
  await page.route('**/assets/peta/**', (r) => r.abort()) // kad pulau biasa: terus ke laporan; laut 3D tetap hidup
  await page.route('**/assets/pantai/**', (r) => r.abort()) // tanpa babak pantai: morph kad (bukan babak 4 s)
  await page.addInitScript(() => { sessionStorage.setItem('penyu-island', 'PTB'); window.__laut3dPaksa = true })
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  await expect(page.locator('.pres.p3d')).toHaveCount(1, { timeout: 15000 })
  await page.click('#introGo')
  const aktif = (sel) => page.locator('.pres-screen:not(.leave) ' + sel)
  await expect(aktif('.pres-isl[data-c="PTB"]')).toBeVisible({ timeout: 15000 })
  await page.waitForTimeout(600)
  await aktif('.pres-isl[data-c="PTB"]').click({ force: true }) // kad terapung (animasi) tidak pernah 'stabil'
  const chip = aktif('.pres-ychip').first()
  await expect(chip).toBeVisible({ timeout: 20000 })
  await expect.poll(() => chip.evaluate((e) => typeof e.onclick === 'function'), { timeout: 10000 }).toBe(true)
  await chip.evaluate((e) => e.click())
  await expect(page.locator('#presCrumb')).toContainText('Ringkasan', { timeout: 10000 })
  for (const nama of ['Perjalanan 12 Bulan', 'Bulan Terbaik & Terendah', 'Penetasan', 'Perbandingan', 'Dalam Sejarah', 'Rumusan']) {
    await page.waitForTimeout(400)
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('#presCrumb')).toContainText(nama)
    // selepas morph: tiada kad tersembunyi, tiada kad "hantu" tertinggal
    await expect(aktif('.pres-card.tunggu')).toHaveCount(0, { timeout: 5000 })
    await expect(page.locator('#presHantu .pres-hantu')).toHaveCount(0, { timeout: 5000 })
  }
  // undur pantas (morph bertindih) tidak meninggalkan kad tersembunyi
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft')
  await expect(page.locator('#presCrumb')).toContainText('Bulan Terbaik & Terendah')
  await expect(aktif('.pres-card.tunggu')).toHaveCount(0, { timeout: 5000 })
  await expect(page.locator('#presHantu .pres-hantu')).toHaveCount(0, { timeout: 5000 })
  expect(page.errors).toEqual([])
})

test('Mod Pembentangan: jika babak pantai 3D gagal dimuat, pilih tahun & laporan kekal di bawah laut', async ({ page }) => {
  test.setTimeout(90000)
  await boot(page, adminSession())
  await page.route('**/assets/pantai/**', (r) => r.abort())
  await page.route('**/assets/peta/**', (r) => r.abort()) // kad pulau biasa: lebih pantas
  await page.addInitScript(() => { sessionStorage.setItem('penyu-island', 'PTB'); window.__laut3dPaksa = true })
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  await expect(page.locator('.pres.p3d')).toHaveCount(1, { timeout: 15000 })
  await page.click('#introGo')
  const aktif = (sel) => page.locator('.pres-screen:not(.leave) ' + sel)
  await expect(aktif('.pres-isl[data-c="PTB"]')).toBeVisible({ timeout: 15000 })
  await page.waitForTimeout(1500) // percubaan muat pantai selesai (gagal)
  await aktif('.pres-isl[data-c="PTB"]').click({ force: true })
  const chip = aktif('.pres-ychip').first()
  await expect(chip).toBeVisible({ timeout: 20000 })
  await expect.poll(() => chip.evaluate((e) => typeof e.onclick === 'function'), { timeout: 10000 }).toBe(true)
  await chip.evaluate((e) => e.click())
  await expect(page.locator('#presCrumb')).toContainText('Ringkasan', { timeout: 10000 })
  await expect(page.locator('.pres.p3d')).toHaveCount(1) // latar 3D (laut) masih hidup
  expect(page.errors).toEqual([])
})

test('Mod Pembentangan: babak 3D 4 saat sebelum data (kecuali slaid graf/senarai); → terus ke data', async ({ page }) => {
  test.setTimeout(90000)
  await boot(page, adminSession())
  await page.route('**/assets/peta/**', (r) => r.abort()) // kad pulau biasa: lebih pantas; pantai tetap dimuat
  await page.addInitScript(() => { sessionStorage.setItem('penyu-island', 'PTB'); window.__laut3dPaksa = true })
  await page.goto('penyu/#dashboard')
  await page.click('#presModeBtn')
  await expect(page.locator('.pres.p3d')).toHaveCount(1, { timeout: 15000 })
  await page.click('#introGo')
  const aktif = (sel) => page.locator('.pres-screen:not(.leave) ' + sel)
  await expect(aktif('.pres-isl[data-c="PTB"]')).toBeVisible({ timeout: 15000 })
  await page.waitForTimeout(3000) // babak pantai siap dimuat
  await aktif('.pres-isl[data-c="PTB"]').click({ force: true })
  const chip = aktif('.pres-ychip').first()
  await expect(chip).toBeVisible({ timeout: 20000 })
  await expect.poll(() => chip.evaluate((e) => typeof e.onclick === 'function'), { timeout: 10000 }).toBe(true)
  await chip.evaluate((e) => e.click())
  // Slaid 1: babak dahulu (tiada kad), kemudian data muncul sendiri
  await expect(page.locator('#presCrumb')).toContainText('Ringkasan', { timeout: 10000 })
  await expect(page.locator('#presTahan')).toHaveClass(/on/, { timeout: 5000 })
  await expect(aktif('.pres-card')).toHaveCount(0)
  await expect(aktif('.pres-card').first()).toBeVisible({ timeout: 8000 })
  await expect(page.locator('#presTahan')).not.toHaveClass(/on/)
  // Slaid 2 & 3 (graf/senarai): data terus, tanpa babak
  for (const nama of ['Perjalanan 12 Bulan', 'Bulan Terbaik & Terendah']) {
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('#presCrumb')).toContainText(nama)
    await expect(aktif('.pres-card').first()).toBeVisible({ timeout: 3000 })
    await expect(page.locator('#presTahan')).not.toHaveClass(/on/)
  }
  // Slaid 4 (Penetasan): babak dahulu; → semasa babak = terus ke data slaid itu (tidak melangkau slaid)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#presCrumb')).toContainText('Penetasan')
  await expect(page.locator('#presTahan')).toHaveClass(/on/)
  await page.keyboard.press('ArrowRight')
  await expect(aktif('.pres-card').first()).toBeVisible({ timeout: 3000 })
  await expect(page.locator('#presCrumb')).toContainText('Penetasan')
  // Rumusan: babak anak penyu dalam laut, kemudian data
  await page.keyboard.press('ArrowRight') // Perbandingan: babak...
  await expect(page.locator('#presCrumb')).toContainText('Perbandingan')
  await page.keyboard.press('ArrowRight') // ...langkau terus ke data
  await page.keyboard.press('ArrowRight') // Dalam Sejarah: data terus
  await expect(page.locator('#presCrumb')).toContainText('Dalam Sejarah')
  await expect(page.locator('#presTahan')).not.toHaveClass(/on/)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#presCrumb')).toContainText('Rumusan')
  await expect(page.locator('#presTahan')).toHaveClass(/on/)
  await expect(page.locator('.pres-screen:not(.leave)')).toHaveCount(0)
  await expect(page.locator('.pres-screen:not(.leave)')).toHaveCount(1, { timeout: 8000 }) // data Rumusan muncul sendiri
  await expect(page.locator('#presTahan')).not.toHaveClass(/on/)
  expect(page.errors).toEqual([])
})

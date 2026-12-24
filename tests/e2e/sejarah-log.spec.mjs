import { test, expect } from '@playwright/test'
import { boot, profiles, adminSession, calls, KERANI } from '../fixtures/helpers.mjs'

const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
const baris = (id, o) => ({ id, masa: `2026-12-20T0${id % 9}:10:00Z`, user_id: 'u-staf', nama: 'Staf Ujian', peranan: 'staff', app: 'penyu', pulau: 'PTK', bil: 1, butiran: null, penuh: null, ip: '203.0.113.7', peranti: UA, ringkas: null, cari: [o.ringkas, ...(o.penuh || o.butiran || []).map((b) => b.rekod)].join(' '), ...o })
const harian = (n) => ({ rekod: `${String(n).padStart(2, '0')}/01/2026 · PTB · LPP`, selepas: { tarikh: `2026-01-${String(n).padStart(2, '0')}`, jumlah_telur_diram_bertag: n * 10 } })
const LOG = [
  baris(1, { tindakan: 'masuk', app: 'portal', sasaran: 'Log masuk', pulau: null }),
  baris(2, { tindakan: 'tab', sasaran: 'Dashboard' }),
  baris(3, { tindakan: 'tambah', sasaran: 'daily_entries', ringkas: '02/10/2026 · PTK · LPP', butiran: [{ rekod: '02/10/2026 · PTK · LPP', milik: 'u-staf', selepas: { tarikh: '2026-10-02', jumlah_telur_diram_bertag: 100 } }] }),
  baris(4, { tindakan: 'ubah', sasaran: 'daily_entries', ringkas: '02/10/2026 · PTK · LPP', butiran: [{ rekod: '02/10/2026 · PTK · LPP', milik: 'u-staf', sebelum: { jumlah_telur_diram_bertag: 100 }, selepas: { jumlah_telur_diram_bertag: 120 } }] }),
  baris(5, { tindakan: 'padam', sasaran: 'daily_entries', ringkas: '02/10/2026 · PTK · LPP', user_id: 'u-admin', nama: 'Admin Ujian', peranan: 'admin', butiran: [{ rekod: '02/10/2026 · PTK · LPP', milik: 'u-staf', sebelum: { jumlah_telur_diram_bertag: 120, catatan: '<img src=x onerror="window.__xss=1">' } }] }),
  baris(6, { tindakan: 'tambah', sasaran: 'daily_entries', bil: 5, user_id: 'u-admin', nama: 'Admin Ujian', peranan: 'admin', pulau: 'PTB', ringkas: '5 rekod: 01/01/2026 · PTB · LPP … 05/01/2026 · PTB · LPP', butiran: [1, 2, 3].map(harian), penuh: [1, 2, 3, 4, 5].map(harian) }),
  baris(7, { tindakan: 'padam', sasaran: 'targets', user_id: null, nama: 'Sistem (terus di Supabase)', peranan: null, ip: null, peranti: '<script>window.__xss=1</script>', ringkas: '<b onmouseover=x>jahat</b>' }),
]
const buka = async (page, log = LOG, extra = {}) => {
  await boot(page, { ...adminSession({ activity_log: log }), ...extra })
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#admin')
  await page.locator('#adminTabs [data-t=log]').click()
}
const rows = (page) => page.locator('.slog-utama > tbody > tr:not(.slog-butiran)')
const acara = async (page) => (await calls(page)).filter((c) => c[0] === 'rpc' && c[1] === 'catat_aktiviti').flatMap((c) => c[2].p_acara.map((e) => `${c[2].p_app}/${e.t}/${e.s}`))

test('Sejarah Log: jadual, butiran sebelum/selepas dan tapisan', async ({ page }) => {
  await buka(page)
  await expect(rows(page)).toHaveCount(7)
  await expect(rows(page).first()).toContainText('Sistem (terus di Supabase)')   // terbaru dahulu
  await expect(page.locator('#adminBody')).toBeHidden()

  await page.locator('.slog-jenis [data-k=ubah]').click()
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('Telur diram (bertag): 100 → 120')
  await expect(rows(page)).toContainText('Chrome · Android')
  await expect(rows(page)).toContainText('203.0.113.7')

  await page.locator('.slog-jenis [data-k=padam]').click()
  await expect(rows(page)).toHaveCount(2)
  await rows(page).nth(1).locator('.slog-togol').click()
  await expect(page.locator('.slog-butiran')).toContainText('Data yang dipadam')
  await expect(page.locator('.slog-butiran')).toContainText('rekod milik Staf Ujian')
  await expect(page.locator('.slog-butiran')).toContainText('<img src=x')   // dipaparkan sebagai teks
  await rows(page).nth(1).locator('.slog-togol').click()
  await expect(page.locator('.slog-butiran')).toHaveCount(0)

  await page.locator('.slog-jenis [data-k=tambah]').click()
  await rows(page).first().locator('.slog-togol').click()
  await expect(page.locator('.slog-butiran tbody tr')).toHaveCount(5)   // semua, bukan 3 pertama

  await page.locator('.slog-jenis [data-k=semua]').click()
  await page.locator('[data-f=staf]').selectOption('sistem')
  await expect(rows(page)).toHaveCount(1)
  await page.locator('[data-f=staf]').selectOption('')
  await page.locator('[data-f=cari]').fill('02/10/2026')
  await expect(rows(page)).toHaveCount(3)
  await page.locator('[data-f=cari]').fill('04/01/2026')   // di tengah rekod berkumpulan
  await expect(rows(page)).toHaveCount(1)
  await page.locator('[data-f=cari]').fill('100%')
  await expect(page.locator('.slog-kosong')).toContainText('Tiada log yang sepadan')
  await page.locator('[data-f=cari]').fill('')
  await page.locator('[data-f=dari]').fill('2026-12-20'); await page.locator('[data-f=hingga]').fill('2026-12-20')
  await expect(rows(page)).toHaveCount(7)
  await page.locator('[data-f=dari]').fill('2026-12-22'); await page.locator('[data-f=hingga]').fill('')
  await expect(rows(page)).toHaveCount(0)
  expect(await page.evaluate(() => window.__xss)).toBeUndefined()
  expect(page.errors).toEqual([])
})

test('Sejarah Log: 50 baris setiap kali, "Lihat 50 lagi" tanpa ulangan', async ({ page }) => {
  await buka(page, Array.from({ length: 120 }, (_, i) => baris(i + 1, { masa: '2026-12-20T01:00:00Z', tindakan: 'tab', sasaran: 'Tab ' + (i + 1) })))
  await expect(rows(page)).toHaveCount(50)
  await page.locator('[data-lagi]').click(); await expect(rows(page)).toHaveCount(100)
  await page.locator('[data-lagi]').click(); await expect(rows(page)).toHaveCount(120)
  await expect(page.locator('[data-lagi]')).toBeHidden()
  expect(new Set(await rows(page).evaluateAll((r) => r.map((x) => x.children[3].textContent))).size).toBe(120)
})

test('Sejarah Log: migration belum dijalankan => pesanan jelas, app tetap berfungsi', async ({ page }) => {
  await buka(page, [], { missing: ['activity_log'] })
  await expect(page.locator('.slog-kosong')).toContainText('migration-sejarah-log.sql')
  await page.locator('#adminTabs [data-t=data]').click()
  await expect(page.locator('#adminBody')).toBeVisible()
  expect(page.errors).toEqual([])
})

test('Sejarah Log: kerani tiada tab ini', async ({ page }) => {
  await boot(page, { session: true, user: KERANI, tables: { staff_profiles: profiles, activity_log: LOG } })
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#admin')
  await expect(page.locator('#app')).toContainText('Tetapan Admin')
  await expect(page.locator('[data-t=log]')).toHaveCount(0)
})

test('App melapor: buka app, tab dilihat (sekali setiap tab) dan log keluar', async ({ page }) => {
  await boot(page, adminSession())
  await page.addInitScript(() => { if (!sessionStorage.getItem('penyu-island')) sessionStorage.setItem('penyu-island', 'PTB') })
  await page.goto('penyu/#dashboard')
  await expect(page.locator('#presentBtn')).toBeVisible()
  await page.evaluate(() => { location.hash = 'admin' })
  await page.locator('#adminTabs [data-t=log]').click()
  await expect.poll(() => acara(page)).toEqual(['penyu/buka/Penyu Tracker', 'penyu/tab/Dashboard', 'penyu/tab/Admin', 'penyu/tab/Admin: Sejarah Log'])
  // Log keluar dilapor SEBELUM sesi ditamatkan.
  await page.evaluate(() => { const s = window.__calls; addEventListener('pagehide', () => { localStorage.__urutan = JSON.stringify(s.slice(-2).map((c) => [c[0], c[2]?.p_acara?.[0].t])) }); window.logout() })
  await page.waitForURL(/login\.html/)
  expect(JSON.parse(await page.evaluate(() => localStorage.__urutan))).toEqual([['rpc', 'keluar'], ['signOut', null]])
})

test('App melapor pulau yang sebenarnya dilihat di Dashboard', async ({ page }) => {
  await boot(page, adminSession())
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#dashboard')
  await page.locator('[data-isl=PSB]').click()
  await expect.poll(async () => (await calls(page)).filter((c) => c[1] === 'catat_aktiviti').flatMap((c) => c[2].p_acara).filter((e) => e.s === 'Dashboard').map((e) => e.p)).toEqual(['PTB', 'PSB'])
})

test('Nota padam dari staf dipaparkan sebagai teks dalam Sejarah Import (tiada skrip berjalan)', async ({ page }) => {
  // Nota dihantar melalui fungsi database, jadi staf boleh menulis apa-apa.
  await boot(page, adminSession({ import_log: [{ batch: 'b1', island: 'PTK', year: 2026, file_name: '<img src=x onerror="window.__xss=1">', inserted: 0, updated: 0, deleted: 1, created_at: '2026-12-20T01:00:00Z', undone_at: null }] }))
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto('penyu/#admin')
  await expect(page.locator('#importHist')).toContainText('<img src=x')
  expect(await page.evaluate(() => window.__xss)).toBeUndefined()
})

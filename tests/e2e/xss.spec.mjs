// Teks yang ditulis staf/kerani mesti kekal TEKS pada skrin admin. Jika ia
// dimasukkan mentah ke HTML, kod penyerang berjalan dengan sesi MFA admin.
import { test, expect } from '@playwright/test'
import { createRequire } from 'node:module'
import { boot, adminSession, KERANI } from '../fixtures/helpers.mjs'

const XLSX = createRequire(import.meta.url)('../../vendor/sheetjs-0.20.3/xlsx.full.min.js')
const JAHAT = '</textarea><img src=x onerror="window.__xss=1">'
const bulanIni = new Date().toISOString().slice(0, 7)

const tiadaSkrip = async (page) => {
  await page.waitForTimeout(300)   // beri masa onerror berjalan, jika ada
  expect(await page.evaluate(() => window.__xss)).toBeUndefined()
}
const bukaPenyu = async (page, tables, hash) => {
  await boot(page, adminSession(tables))
  await page.addInitScript(() => sessionStorage.setItem('penyu-island', 'PTB'))
  await page.goto(`penyu/#${hash}`)
}

for (const [jenis, tables] of [
  ['Harian', { daily_entries: [{ id: 'd1', island: 'PTB', tarikh: `${bulanIni}-01`, ram: 'LPP', bilangan_penyu_bertag: 1, bilangan_penyu_takbertag: 0, jumlah_telur_diram_bertag: 90, jumlah_telur_diram_takbertag: 0, catatan: JAHAT, created_by: 'u-staf', created_at: `${bulanIni}-01T01:00:00Z` }] }],
  ['Individu', { nest_records: [{ id: 'n1', island: 'PTB', tarikh_dijumpai: `${bulanIni}-01`, ram: 'LPP', bertag: true, jumlah_telur_diram: 90, status: 'diram', catatan: JAHAT, created_by: 'u-staf', created_at: `${bulanIni}-01T01:00:00Z` }] }],
]) test(`Catatan staf (${jenis}) kekal teks bila admin buka Edit`, async ({ page }) => {
  await bukaPenyu(page, tables, 'entries')
  await page.click('#tabSemua')
  await page.locator('.list-row').first().click()
  await expect(page.locator('#e_cat')).toHaveValue(JAHAT)
  await tiadaSkrip(page)
})

test('Draf catatan yang ditinggalkan pada peranti kongsi kekal teks', async ({ page }) => {
  await page.addInitScript((c) => localStorage.setItem('draft-harian', JSON.stringify({ catatan: c })), JAHAT)
  await bukaPenyu(page, {}, 'entry')
  await expect(page.locator('#h_catatan')).toHaveValue(JAHAT)
  await tiadaSkrip(page)
})

test('Nama fail / nota dalam Sejarah Import kekal teks', async ({ page }) => {
  await bukaPenyu(page, { import_log: [{ batch: 'b1', island: 'PTK', year: 2026, file_name: JAHAT, inserted: 0, updated: 0, deleted: 1, created_at: `${bulanIni}-01T01:00:00Z`, undone_at: null }] }, 'admin')
  await expect(page.locator('#importHist')).toContainText(JAHAT)
  await tiadaSkrip(page)
})

test('Import Data Lama: isi sel Excel yang salah dipaparkan sebagai teks', async ({ page }) => {
  await bukaPenyu(page, {}, 'admin')
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Pulau', 'Tahun', 'Bulan', 'Penyu / Sarang', 'Telur Dikutip', 'Telur Ditanam', 'Telur Menetas', 'Telur Buruk'], [JAHAT, 2010, 1, 1, 1, 1, 1, 1]]), 'Data Lama')
  await page.setInputFiles('#lgi_file', { name: 'lama.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })) })
  await page.click('#lgi_go')
  await expect(page.getByText('Fail ada ralat')).toBeVisible()
  await expect(page.locator('body')).toContainText(JAHAT)
  await tiadaSkrip(page)
})

test('Minyak: emel, nota, stesen dan pautan resit kerani kekal teks', async ({ page }) => {
  await boot(page, adminSession({ minyak_entries: [{ id: 'm1', entry_date: `${bulanIni}-01`, fuel_type: 'diesel', amount: 50, user_id: KERANI.id,
    user_email: JAHAT, notes: JAHAT, station: JAHAT, receipt_url: 'x" onerror="window.__xss=1', needs_claim: false, claim_status: 'not_applicable', created_at: `${bulanIni}-01T01:00:00Z`, deleted_at: null }] }))
  await page.goto('minyak/')
  await expect(page.locator('.h-owner')).toHaveText(JAHAT)
  await tiadaSkrip(page)
  await page.locator('.history-item').click()
  await expect(page.locator('.detail-value', { hasText: 'onerror' })).toHaveCount(3)
  await expect(page.getByText('Tidak dapat dibuka')).toBeVisible()
  await tiadaSkrip(page)
})
